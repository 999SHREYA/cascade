import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcryptjs";
import type { Response } from "express";
import type { LoginInput, RegisterInput } from "@cascade/shared";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService } from "../../common/audit/audit.service";
import {
  generateRefreshToken,
  hashToken,
  parseTtlToMs,
  slugify,
} from "./token.util";
import { REFRESH_COOKIE, type AccessTokenPayload, type RequestUser } from "./auth.types";

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
  ) {}

  async register(input: RegisterInput, meta: { ip?: string; userAgent?: string }) {
    const existing = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (existing) throw new ConflictException("Email already registered");

    const passwordHash = await bcrypt.hash(input.password, 10);

    const result = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email.toLowerCase(),
          name: input.name,
          passwordHash,
        },
      });

      let organization = null;
      if (input.organizationName) {
        const base = slugify(input.organizationName) || "org";
        let slug = base;
        let i = 1;
        while (await tx.organization.findUnique({ where: { slug } })) {
          slug = `${base}-${i++}`;
        }
        organization = await tx.organization.create({
          data: {
            name: input.organizationName,
            slug,
            memberships: {
              create: { userId: user.id, role: "ORG_ADMIN" },
            },
          },
        });
      }

      return { user, organization };
    });

    await this.audit.record({
      action: "CREATE",
      entityType: "user",
      entityId: result.user.id,
      actorId: result.user.id,
      organizationId: result.organization?.id,
      ip: meta.ip,
      metadata: { email: result.user.email },
    });

    return {
      user: this.toPublicUser(result.user),
      organization: result.organization
        ? { id: result.organization.id, name: result.organization.name, slug: result.organization.slug }
        : null,
    };
  }

  async login(
    input: LoginInput,
    res: Response,
    meta: { ip?: string; userAgent?: string },
  ) {
    const user = await this.prisma.user.findFirst({
      where: { email: input.email.toLowerCase(), deletedAt: null },
    });
    if (!user || !user.isActive) throw new UnauthorizedException("Invalid credentials");

    const ok = await bcrypt.compare(input.password, user.passwordHash);
    if (!ok) throw new UnauthorizedException("Invalid credentials");

    const tokens = await this.issueTokens(user.id, user.email, user.name, meta);
    this.setRefreshCookie(res, tokens.refreshToken);

    await this.audit.record({
      action: "LOGIN",
      entityType: "user",
      entityId: user.id,
      actorId: user.id,
      ip: meta.ip,
    });

    return {
      accessToken: tokens.accessToken,
      expiresIn: this.config.get<string>("JWT_ACCESS_TTL") ?? "15m",
      user: this.toPublicUser(user),
    };
  }

  async refresh(
    rawRefresh: string | undefined,
    res: Response,
    meta: { ip?: string; userAgent?: string },
  ) {
    if (!rawRefresh) throw new UnauthorizedException("Missing refresh token");

    const tokenHash = hashToken(rawRefresh);
    const stored = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new UnauthorizedException("Invalid refresh token");
    }

    const user = await this.prisma.user.findFirst({
      where: { id: stored.userId, deletedAt: null, isActive: true },
    });
    if (!user) throw new UnauthorizedException("User inactive");

    // Rotate: revoke old, issue new
    const nextRaw = generateRefreshToken();
    const nextHash = hashToken(nextRaw);
    const refreshTtl = this.config.get<string>("JWT_REFRESH_TTL") ?? "7d";
    const expiresAt = new Date(Date.now() + parseTtlToMs(refreshTtl));

    await this.prisma.$transaction(async (tx) => {
      const created = await tx.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash: nextHash,
          expiresAt,
          userAgent: meta.userAgent,
          ip: meta.ip,
        },
      });
      await tx.refreshToken.update({
        where: { id: stored.id },
        data: { revokedAt: new Date(), replacedById: created.id },
      });
    });

    this.setRefreshCookie(res, nextRaw);
    const accessToken = await this.signAccessToken({
      sub: user.id,
      email: user.email,
      name: user.name,
    });

    return {
      accessToken,
      expiresIn: this.config.get<string>("JWT_ACCESS_TTL") ?? "15m",
      user: this.toPublicUser(user),
    };
  }

  async logout(rawRefresh: string | undefined, res: Response, user?: RequestUser) {
    if (rawRefresh) {
      const tokenHash = hashToken(rawRefresh);
      await this.prisma.refreshToken.updateMany({
        where: { tokenHash, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    this.clearRefreshCookie(res);
    if (user) {
      await this.audit.record({
        action: "LOGOUT",
        entityType: "user",
        entityId: user.userId,
        actorId: user.userId,
      });
    }
    return { ok: true };
  }

  async me(user: RequestUser) {
    const full = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.userId },
      select: {
        id: true,
        email: true,
        name: true,
        avatarUrl: true,
        createdAt: true,
        memberships: {
          where: { deletedAt: null, organization: { deletedAt: null } },
          select: {
            id: true,
            role: true,
            organization: { select: { id: true, name: true, slug: true } },
          },
        },
      },
    });
    return full;
  }

  private async issueTokens(
    userId: string,
    email: string,
    name: string,
    meta: { ip?: string; userAgent?: string },
  ) {
    const accessToken = await this.signAccessToken({ sub: userId, email, name });
    const refreshToken = generateRefreshToken();
    const refreshTtl = this.config.get<string>("JWT_REFRESH_TTL") ?? "7d";
    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(Date.now() + parseTtlToMs(refreshTtl)),
        userAgent: meta.userAgent,
        ip: meta.ip,
      },
    });
    return { accessToken, refreshToken };
  }

  private signAccessToken(payload: AccessTokenPayload) {
    const expiresIn = this.config.get<string>("JWT_ACCESS_TTL") ?? "15m";
    return this.jwt.signAsync(payload, {
      secret: this.config.getOrThrow<string>("JWT_ACCESS_SECRET"),
      expiresIn: expiresIn as `${number}${"s" | "m" | "h" | "d"}`,
    });
  }

  private setRefreshCookie(res: Response, token: string) {
    const refreshTtl = this.config.get<string>("JWT_REFRESH_TTL") ?? "7d";
    const maxAge = parseTtlToMs(refreshTtl);
    // Path `/` so the cookie works through the Next.js `/api/*` rewrite in local/dev.
    res.cookie(REFRESH_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge,
    });
  }

  private clearRefreshCookie(res: Response) {
    res.clearCookie(REFRESH_COOKIE, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    });
  }

  private toPublicUser(user: { id: string; email: string; name: string; avatarUrl?: string | null }) {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      avatarUrl: user.avatarUrl ?? null,
    };
  }
}

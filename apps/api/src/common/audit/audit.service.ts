import { Injectable } from "@nestjs/common";
import type { AuditAction, Prisma } from "@cascade/database";
import { PrismaService } from "../../prisma/prisma.service";

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(input: {
    action: AuditAction;
    entityType: string;
    entityId: string;
    actorId?: string | null;
    organizationId?: string | null;
    metadata?: Prisma.InputJsonValue;
    ip?: string | null;
  }) {
    return this.prisma.auditEvent.create({
      data: {
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        actorId: input.actorId ?? null,
        organizationId: input.organizationId ?? null,
        metadata: input.metadata,
        ip: input.ip ?? null,
      },
    });
  }
}

import { Injectable } from "@nestjs/common";
import type { HealthResponse } from "@cascade/shared";
import { PrismaService } from "../prisma/prisma.service";
import { RedisService } from "../platform/redis.service";

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async check(): Promise<HealthResponse & { database: "up" | "down"; redis: "up" | "down" }> {
    let database: "up" | "down" = "down";
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      database = "up";
    } catch {
      database = "down";
    }

    let redis: "up" | "down" = "down";
    try {
      const pong = await this.redis.raw.ping();
      redis = pong === "PONG" ? "up" : "down";
    } catch {
      redis = "down";
    }

    return {
      status: "ok",
      service: "cascade-api",
      timestamp: new Date().toISOString(),
      database,
      redis,
    };
  }
}

import { Global, Injectable, Module, OnModuleDestroy } from "@nestjs/common";
import Redis from "ioredis";

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly client: Redis;

  constructor() {
    const url = process.env.REDIS_URL ?? "redis://localhost:6379";
    const isTest = process.env.NODE_ENV === "test";
    this.client = new Redis(url, {
      maxRetriesPerRequest: isTest ? 1 : null,
      retryStrategy: isTest ? (attempt) => (attempt > 3 ? null : 50) : undefined,
    });
  }

  get raw() {
    return this.client;
  }

  async onModuleDestroy() {
    await this.client.quit().catch(() => undefined);
  }
}

@Global()
@Module({
  providers: [RedisService],
  exports: [RedisService],
})
export class RedisModule {}

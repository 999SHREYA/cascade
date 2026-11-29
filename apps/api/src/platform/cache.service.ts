import { Injectable } from "@nestjs/common";
import { RedisService } from "./redis.service";

@Injectable()
export class CacheService {
  constructor(private readonly redis: RedisService) {}

  async getJson<T>(key: string): Promise<T | null> {
    const raw = await this.redis.raw.get(key);
    return raw ? (JSON.parse(raw) as T) : null;
  }

  async setJson(key: string, value: unknown, ttlSeconds = 60) {
    await this.redis.raw.set(key, JSON.stringify(value), "EX", ttlSeconds);
  }

  async del(...keys: string[]) {
    const filtered = keys.filter(Boolean);
    if (filtered.length) await this.redis.raw.del(filtered);
  }
}

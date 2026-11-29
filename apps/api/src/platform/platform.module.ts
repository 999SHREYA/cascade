import { Global, Module } from "@nestjs/common";
import { CacheService } from "./cache.service";
import { JobsService } from "./jobs.service";
import { RedisModule } from "./redis.service";
import { RealtimeGateway } from "./realtime.gateway";

@Global()
@Module({
  imports: [RedisModule],
  providers: [CacheService, JobsService, RealtimeGateway],
  exports: [CacheService, JobsService, RealtimeGateway, RedisModule],
})
export class PlatformModule {}

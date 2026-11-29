import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { Queue } from "bullmq";
import type { ActivityJob } from "@cascade/shared";
import { QUEUES } from "@cascade/shared";
import { RedisService } from "./redis.service";

@Injectable()
export class JobsService implements OnModuleDestroy {
  private readonly activityQueue: Queue<ActivityJob>;

  constructor(redis: RedisService) {
    this.activityQueue = new Queue<ActivityJob>(QUEUES.activity, {
      connection: redis.raw,
      defaultJobOptions: {
        removeOnComplete: 100,
        removeOnFail: 100,
        attempts: 3,
      },
    });
  }

  async enqueueActivity(job: ActivityJob) {
    await this.activityQueue.add(job.kind, job);
  }

  async onModuleDestroy() {
    await this.activityQueue.close().catch(() => undefined);
  }
}

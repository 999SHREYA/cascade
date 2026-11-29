import type { Job } from "bullmq";
import type { ActivityJob } from "@cascade/shared";

export async function processActivityJob(job: Job<ActivityJob>) {
  return {
    kind: job.name,
    payload: job.data,
    processedAt: new Date().toISOString(),
  };
}

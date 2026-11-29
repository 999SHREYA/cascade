import { Worker } from "bullmq";
import Redis from "ioredis";
import { prisma } from "@cascade/database";
import { QUEUES, type ActivityJob } from "@cascade/shared";
import { processActivityJob } from "./activity.processor";

async function boot() {
  const redisUrl = process.env.REDIS_URL ?? "redis://localhost:6379";
  const redis = new Redis(redisUrl, { maxRetriesPerRequest: null, lazyConnect: true });

  let redisStatus: "up" | "down" = "down";
  try {
    await redis.connect();
    const pong = await redis.ping();
    redisStatus = pong === "PONG" ? "up" : "down";
  } catch {
    redisStatus = "down";
  }

  let database: "up" | "down" = "down";
  try {
    await prisma.$queryRaw`SELECT 1`;
    database = "up";
  } catch {
    database = "down";
  }

  console.log(
    JSON.stringify({
      status: "ok",
      service: "cascade-worker",
      timestamp: new Date().toISOString(),
      database,
      redis: redisStatus,
      note: "BullMQ worker active for activity events",
    }),
  );

  const worker = new Worker<ActivityJob>(
    QUEUES.activity,
    async (job) => {
      const result = await processActivityJob(job);
      console.log(JSON.stringify(result));
      return result;
    },
    { connection: redis },
  );

  worker.on("failed", (job, err) => {
    console.error("activity-worker-failed", { id: job?.id, name: job?.name, err });
  });

  // Keep process alive in dev so `pnpm dev:worker` stays up.
  if (process.env.WORKER_STAY_ALIVE !== "0") {
    setInterval(() => {
      // heartbeat placeholder
    }, 60_000);
  } else {
    await worker.close().catch(() => undefined);
    await redis.quit().catch(() => undefined);
    await prisma.$disconnect();
  }
}

boot().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect().catch(() => undefined);
  process.exit(1);
});

import { Queue, Worker } from "bullmq";

import { redisClient } from "../db/redis.ts";
import { jobsProcessedTotal } from "../observability/metrics.ts";
import { logger } from "../utils/logger.ts";
import { processJob } from "./processors.ts";
import { markOutboxCompleted, markOutboxFailed } from "./store.ts";
import type { JobPayloads, JobType } from "./types.ts";

export const JOB_QUEUE_NAME = "anyblog-jobs";
const MAX_JOB_ATTEMPTS = 5;

let queue: Queue | null = null;
let worker: Worker | null = null;
let started = false;

/**
 * BullMQ can use the existing node-redis client directly (v6+). Worker
 * duplicates it internally for its blocking connection, so no extra Redis
 * driver is needed.
 */
function getBullConnection() {
    if (!redisClient?.isOpen) return null;
    return redisClient;
}

export function getJobQueue(): Queue | null {
    if (queue) return queue;
    const connection = getBullConnection();
    if (!connection) return null;
    queue = new Queue(JOB_QUEUE_NAME, {
        connection: connection as any,
        defaultJobOptions: {
            attempts: MAX_JOB_ATTEMPTS,
            backoff: { type: "exponential", delay: 5_000 },
            removeOnComplete: { age: 3600, count: 2000 },
            removeOnFail: { age: 7 * 24 * 3600, count: 5000 },
        },
    });
    queue.on("error", (error) => {
        logger.error({ err: error }, "BullMQ queue error");
    });
    return queue;
}

export function startJobQueue(): void {
    if (started) return;
    const connection = getBullConnection();
    if (!connection) {
        logger.warn(
            "REDIS_URL not set or Redis unavailable; BullMQ worker disabled (inline dev fallback)",
        );
        return;
    }
    started = true;

    getJobQueue();

    worker = new Worker(
        JOB_QUEUE_NAME,
        async (job) => {
            const type = job.name as JobType;
            await processJob(type, job.data as JobPayloads[JobType]);
        },
        {
            connection: connection as any,
            concurrency: 5,
        },
    );

    worker.on("completed", (job) => {
        jobsProcessedTotal.inc({ type: job.name, status: "completed" }, 1);
        if (job.id) {
            void markOutboxCompleted(job.id).catch((error) => {
                logger.error(
                    { err: error, jobId: job.id },
                    "Failed to mark outbox job completed",
                );
            });
        }
    });

    worker.on("failed", (job, error) => {
        if (!job) return;
        jobsProcessedTotal.inc({ type: job.name, status: "failed" }, 1);
        const attempts = job.opts.attempts ?? MAX_JOB_ATTEMPTS;
        const exhausted = job.attemptsMade >= attempts;
        logger.error(
            {
                err: error,
                jobId: job.id,
                type: job.name,
                attemptsMade: job.attemptsMade,
            },
            "BullMQ job failed",
        );
        if (exhausted && job.id) {
            void markOutboxFailed(job.id, error).catch((markError) => {
                logger.error(
                    { err: markError, jobId: job.id },
                    "Failed to mark outbox job failed",
                );
            });
        }
    });

    worker.on("error", (error) => {
        logger.error({ err: error }, "BullMQ worker error");
    });

    logger.info("BullMQ job worker started");
}

export async function addJobToQueue(
    outboxId: string,
    type: JobType,
    payload: JobPayloads[JobType],
): Promise<void> {
    const jobQueue = getJobQueue();
    if (!jobQueue) throw new Error("Job queue is not configured.");
    await jobQueue.add(type, payload, { jobId: outboxId });
}

export async function stopJobQueue(): Promise<void> {
    if (worker) {
        await worker.close();
        worker = null;
    }
    if (queue) {
        await queue.close();
        queue = null;
    }
    started = false;
}

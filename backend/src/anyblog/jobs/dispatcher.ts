import { isProduction } from "../config/env.ts";
import { getJobQueue, addJobToQueue, startJobQueue } from "./queue.ts";
import { processJob } from "./processors.ts";
import {
    claimPendingOutbox,
    markOutboxCompleted,
    releaseOutboxJob,
    requeueStaleDispatched,
    type OutboxRow,
} from "./store.ts";
import type { JobPayloads, JobType } from "./types.ts";
import { MAX_OUTBOX_ATTEMPTS } from "./types.ts";
import { logger } from "../utils/logger.ts";

const POLL_INTERVAL_MS = 2_000;
let timer: NodeJS.Timeout | null = null;
let running = false;

async function dispatchRow(row: OutboxRow): Promise<void> {
    const type = row.type as JobType;
    const payload = row.payload as JobPayloads[JobType];
    const queue = getJobQueue();

    // Inline fallback keeps local development usable without Redis. Production
    // requires Redis, so jobs always flow through BullMQ there.
    if (!queue) {
        if (isProduction()) {
            throw new Error("Job queue is unavailable in production.");
        }
        try {
            await processJob(type, payload);
            await markOutboxCompleted(row.id);
        } catch (error) {
            logger.error(
                { err: error, outboxId: row.id, type },
                "Inline outbox job failed",
            );
            await releaseOutboxJob(row, error);
        }
        return;
    }

    try {
        await addJobToQueue(row.id, type, payload);
    } catch (error) {
        logger.error(
            { err: error, outboxId: row.id, type },
            "Failed to dispatch outbox job to BullMQ",
        );
        await releaseOutboxJob(row, error);
    }
}

export async function dispatchOutboxOnce(): Promise<void> {
    if (running) return;
    running = true;
    try {
        await requeueStaleDispatched();
        const rows = await claimPendingOutbox();
        for (const row of rows) {
            await dispatchRow(row);
        }
    } catch (error) {
        logger.error({ err: error }, "Outbox dispatcher loop error");
    } finally {
        running = false;
    }
}

export function startOutboxDispatcher(): void {
    startJobQueue();
    if (timer) return;
    void dispatchOutboxOnce();
    timer = setInterval(() => {
        void dispatchOutboxOnce();
    }, POLL_INTERVAL_MS);
    timer.unref?.();
    logger.info("Outbox dispatcher started");
}

export async function stopOutboxDispatcher(): Promise<void> {
    if (timer) {
        clearInterval(timer);
        timer = null;
    }
    // Let an in-flight tick finish briefly before the caller closes BullMQ.
    const deadline = Date.now() + 2_000;
    while (running && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 50));
    }
}

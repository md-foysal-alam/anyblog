import { and, asc, eq, inArray, lte, sql } from "drizzle-orm";

import { db } from "../db/db.ts";
import { outboxJobs } from "../models/schema.ts";
import type { JobPayloads, JobType } from "./types.ts";
import { MAX_OUTBOX_ATTEMPTS } from "./types.ts";

type Executor =
    | typeof db
    | Parameters<Parameters<typeof db.transaction>[0]>[0];

export type OutboxRow = typeof outboxJobs.$inferSelect;

export async function enqueueOutbox<T extends JobType>(
    executor: Executor,
    type: T,
    payload: JobPayloads[T],
): Promise<string> {
    const [row] = await executor
        .insert(outboxJobs)
        .values({
            type,
            payload: payload as Record<string, unknown>,
        })
        .returning({ id: outboxJobs.id });
    if (!row) throw new Error("Failed to enqueue outbox job.");
    return row.id;
}

/**
 * Atomically claims due pending jobs. `FOR UPDATE SKIP LOCKED` makes this safe
 * for multiple API/worker instances polling the same table.
 */
export async function claimPendingOutbox(
    limit = 20,
): Promise<OutboxRow[]> {
    return db.transaction(async (tx) => {
        const pending = await tx
            .select()
            .from(outboxJobs)
            .where(
                and(
                    eq(outboxJobs.status, "pending"),
                    lte(outboxJobs.availableAt, new Date()),
                ),
            )
            .orderBy(asc(outboxJobs.createdAt))
            .limit(limit)
            .for("update", { skipLocked: true });

        if (pending.length === 0) return [];

        const ids = pending.map((row) => row.id);
        const now = new Date();
        const claimed = await tx
            .update(outboxJobs)
            .set({
                status: "dispatched",
                attempts: sql`${outboxJobs.attempts} + 1`,
                updatedAt: now,
            })
            .where(inArray(outboxJobs.id, ids))
            .returning();

        return claimed;
    });
}

export async function requeueStaleDispatched(): Promise<void> {
    const cutoff = new Date(Date.now() - 5 * 60 * 1000);
    await db
        .update(outboxJobs)
        .set({
            status: "pending",
            availableAt: new Date(),
            updatedAt: new Date(),
        })
        .where(
            and(
                eq(outboxJobs.status, "dispatched"),
                lte(outboxJobs.updatedAt, cutoff),
                sql`${outboxJobs.attempts} < ${MAX_OUTBOX_ATTEMPTS}`,
            ),
        );
}

export async function markOutboxCompleted(id: string): Promise<void> {
    await db
        .update(outboxJobs)
        .set({
            status: "completed",
            completedAt: new Date(),
            lastError: null,
            updatedAt: new Date(),
        })
        .where(eq(outboxJobs.id, id));
}

export async function releaseOutboxJob(
    row: Pick<OutboxRow, "id" | "attempts">,
    error: unknown,
): Promise<void> {
    const message = error instanceof Error ? error.message : String(error);
    const exhausted = row.attempts >= MAX_OUTBOX_ATTEMPTS;
    const delayMs = Math.min(60_000, 2_000 * 2 ** Math.max(row.attempts - 1, 0));

    await db
        .update(outboxJobs)
        .set({
            status: exhausted ? "failed" : "pending",
            availableAt: new Date(Date.now() + delayMs),
            lastError: message.slice(0, 1000),
            updatedAt: new Date(),
        })
        .where(eq(outboxJobs.id, row.id));
}

export async function markOutboxFailed(
    id: string,
    error: unknown,
): Promise<void> {
    const message = error instanceof Error ? error.message : String(error);
    await db
        .update(outboxJobs)
        .set({
            status: "failed",
            lastError: message.slice(0, 1000),
            updatedAt: new Date(),
        })
        .where(eq(outboxJobs.id, id));
}

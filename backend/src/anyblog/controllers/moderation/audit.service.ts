import { db } from "../../db/db.ts";
import { auditLogs } from "../../models/schema.ts";

type Executor =
    | typeof db
    | Parameters<Parameters<typeof db.transaction>[0]>[0];

export type AuditEntry = {
    actorId?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    metadata?: Record<string, unknown>;
};

export async function writeAuditLog(
    executor: Executor,
    entry: AuditEntry,
): Promise<void> {
    await executor.insert(auditLogs).values({
        actorId: entry.actorId ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        metadata: entry.metadata ?? {},
    });
}

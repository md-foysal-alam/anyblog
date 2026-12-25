import { and, desc, eq, gt, ne } from "drizzle-orm";

import AppError from "../../../utils/appError.ts";
import { db } from "../../../db/db.ts";
import { sessions } from "../../../models/schema.ts";

class SessionsService {
    public async listSessions(accountId: string, currentSessionId: string) {
        const now = new Date();
        const rows = await db
            .select({
                id: sessions.id,
                userAgent: sessions.userAgent,
                ipAddress: sessions.ipAddress,
                expiresAt: sessions.expiresAt,
                createdAt: sessions.createdAt,
            })
            .from(sessions)
            .where(
                and(
                    eq(sessions.accountId, accountId),
                    gt(sessions.expiresAt, now),
                ),
            )
            .orderBy(desc(sessions.createdAt));

        return rows.map((row) => ({
            ...row,
            current: row.id === currentSessionId,
        }));
    }

    public async revokeSession(accountId: string, sessionId: string) {
        const [deleted] = await db
            .delete(sessions)
            .where(
                and(
                    eq(sessions.id, sessionId),
                    eq(sessions.accountId, accountId),
                ),
            )
            .returning({ id: sessions.id });
        if (!deleted) throw new AppError("Session not found.", 404);
        return { id: deleted.id };
    }

    public async revokeAllSessions(
        accountId: string,
        keepCurrentSessionId?: string,
    ) {
        const conditions = [eq(sessions.accountId, accountId)];
        if (keepCurrentSessionId) {
            conditions.push(ne(sessions.id, keepCurrentSessionId));
        }
        const deleted = await db
            .delete(sessions)
            .where(and(...conditions))
            .returning({ id: sessions.id });
        return { revokedCount: deleted.length };
    }
}

export default new SessionsService();

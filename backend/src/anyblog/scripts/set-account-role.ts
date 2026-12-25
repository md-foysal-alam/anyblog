import "dotenv/config";
import { eq } from "drizzle-orm";

import { db, disconnectDb } from "../db/db.ts";
import { accounts } from "../models/schema.ts";

const [emailArg, roleArg] = process.argv.slice(2);
const email = String(emailArg ?? "").trim().toLowerCase();
const role = String(roleArg ?? "").trim().toLowerCase();

if (!email || !["user", "moderator", "admin"].includes(role)) {
    console.error(
        "Usage: npm run role:set -- <account-email> <user|moderator|admin>",
    );
    process.exit(1);
}

try {
    const [updated] = await db
        .update(accounts)
        .set({
            role: role as "user" | "moderator" | "admin",
            updatedAt: new Date(),
        })
        .where(eq(accounts.email, email))
        .returning({ id: accounts.id, email: accounts.email, role: accounts.role });

    if (!updated) {
        console.error(`No account found for ${email}`);
        process.exitCode = 1;
    } else {
        console.log(`Updated ${updated.email} (${updated.id}) role -> ${updated.role}`);
    }
} catch (error) {
    console.error("Failed to update role:", error);
    process.exitCode = 1;
} finally {
    await disconnectDb();
}

// Copyright 2026 Foysal Alam Rohan
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//     http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import "dotenv/config";
import mailer from "../utils/mailer.ts";

const proc = (globalThis as any).process;
const env: Record<string, string | undefined> = proc.env;

console.log("--- .env check (values hidden) ---");
for (const key of [
    "BREVO_API_KEY",
    "MAIL_SENDER_EMAIL",
    "APP_URL",
    "APP_NAME",
    "OTP_SECRET",
]) {
    console.log(`${key.padEnd(18)}: ${env[key] ? "set" : "MISSING"}`);
}

const to = proc.argv[2] || env.MAIL_SENDER_EMAIL;
if (!to) {
    console.error(
        "No recipient. Pass one: npm run test:mail -- you@example.com",
    );
    proc.exit(1);
}

console.log(`\n--- sending a real test email to ${to} ---`);
try {
    await mailer.sendSigninOtp(to, {
        name: "Test",
        otp: "123456",
        expiresAt: new Date(Date.now() + 10 * 60000),
    });
    console.log("OK: test email sent. Check the inbox (and spam).");
} catch (e: any) {
    console.error("FAILED to send:", { message: e?.message });
    proc.exit(1);
}

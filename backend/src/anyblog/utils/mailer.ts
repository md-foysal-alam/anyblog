// Copyright 2026 Foysal Alam Rohan

// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at

//     http://www.apache.org/licenses/LICENSE-2.0

// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import "dotenv/config";

import { logger } from "./logger.ts";

const appName = () => process.env.APP_NAME || "anyBlog";
const appUrl = () =>
    (process.env.APP_URL || process.env.CLIENT_URL || "").replace(/\/+$/, "");
const BREVO_URL = "https://api.brevo.com/v3/smtp/email";

/* Helpers */
const escapeHtml = (s: string) =>
    String(s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

export const maskEmail = (email: string) => {
    const [local = "", domain = ""] = email.split("@");
    return `${local.slice(0, 1)}***@${domain}`;
};

// accepts "me@gmail.com" or "anyBlog <me@gmail.com>" and returns just the address
const senderEmail = (raw: string) =>
    (raw.match(/<(.+)>/)?.[1] ?? raw).replace(/"/g, "").trim();

// minutes until expiry, rounded up, with a safe fallback
const minutesLeft = (expiresAt: Date | undefined, fallback = 10) => {
    const ms = expiresAt ? new Date(expiresAt).getTime() - Date.now() : NaN;
    return Number.isFinite(ms) && ms > 0
        ? Math.max(1, Math.ceil(ms / 60000))
        : fallback;
};

/* Design tokens (match the site: warm terracotta on soft neutrals) */
const C = {
    bg: "#f6f1ec",
    card: "#ffffff",
    ink: "#2a211c",
    text: "#4a3f38",
    muted: "#8a7d74",
    border: "#e8dfd7",
    primary: "#af6a51",
    soft: "#f8ede8",
};
const SERIF = "Georgia, 'Times New Roman', serif";
const SANS =
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

/* Layout (table-based and inline-styled for email client compatibility) */
type LayoutArgs = {
    preheader: string;
    heading: string;
    bodyHtml: string;
    note?: string;
};

function layout({ preheader, heading, bodyHtml, note }: LayoutArgs): string {
    const name = escapeHtml(appName());
    const home = appUrl();
    const brand = home
        ? `<a href="${escapeHtml(home)}" style="color:${C.ink};text-decoration:none;">${name}</a>`
        : name;

    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(heading)}</title>
</head>
<body style="margin:0;padding:0;background:${C.bg};">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg};">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
          <tr>
            <td style="padding:0 4px 18px;font-family:${SERIF};font-size:24px;font-weight:700;letter-spacing:-0.5px;color:${C.ink};">
              ${brand}<span style="color:${C.primary};">&#8226;</span>
            </td>
          </tr>
          <tr>
            <td style="background:${C.card};border:1px solid ${C.border};padding:32px 28px;font-family:${SANS};color:${C.text};font-size:15px;line-height:1.65;">
              <h1 style="margin:0 0 14px;font-family:${SERIF};font-size:24px;line-height:1.3;color:${C.ink};">${escapeHtml(heading)}</h1>
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 8px 0;font-family:${SANS};font-size:12px;line-height:1.6;color:${C.muted};text-align:center;">
              ${note ? `${escapeHtml(note)}<br>` : ""}
              Sent by ${name}. You received this email because of activity on your account.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

const paragraph = (html: string) => `<p style="margin:0 0 16px;">${html}</p>`;

const codeBox = (code: string) =>
    `<div style="margin:22px 0;padding:18px 12px;background:${C.soft};border:1px solid ${C.border};text-align:center;font-family:'SFMono-Regular',Menlo,Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:${C.ink};">${escapeHtml(code)}</div>`;

const button = (href: string, label: string) =>
    `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0;">
     <tr>
       <td style="background:${C.primary};">
         <a href="${escapeHtml(href)}" style="display:inline-block;padding:13px 28px;font-family:${SANS};font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;">${escapeHtml(label)}</a>
       </td>
     </tr>
   </table>`;

/* Mailer */
class Mailer {
    private async send(
        to: string,
        subject: string,
        html: string,
        text: string,
    ) {
        const apiKey = process.env.BREVO_API_KEY;
        const sender = process.env.MAIL_SENDER_EMAIL;
        if (!apiKey || !sender)
            throw new Error("BREVO_API_KEY and MAIL_SENDER_EMAIL must be set.");

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10_000);
        let res: Awaited<ReturnType<typeof fetch>>;
        try {
            res = await fetch(BREVO_URL, {
                method: "POST",
                headers: {
                    "api-key": apiKey,
                    "Content-Type": "application/json",
                    accept: "application/json",
                },
                body: JSON.stringify({
                    sender: { name: appName(), email: senderEmail(sender) },
                    to: [{ email: to }],
                    subject,
                    htmlContent: html,
                    textContent: text, // plain-text alternative improves deliverability
                }),
                signal: controller.signal,
            });
        } finally {
            clearTimeout(timeout);
        }

        if (!res.ok) {
            const body = await res.text().catch(() => "");
            logger.error({ status: res.status, body }, "Brevo email error");
            throw new Error(`Brevo error ${res.status}`);
        }
    }

    /* ---------- sign-in code ---------- */
    public async sendSigninOtp(
        to: string,
        data: { name: string; otp: string; expiresAt: Date },
    ) {
        const mins = minutesLeft(data.expiresAt);

        const html = layout({
            preheader: `Your ${appName()} sign-in code is ${data.otp}. It expires in ${mins} minutes.`,
            heading: "Your sign-in code",
            bodyHtml:
                paragraph(
                    `Hi ${escapeHtml(data.name)}, use this code to finish signing in to ${escapeHtml(appName())}:`,
                ) +
                codeBox(data.otp) +
                paragraph(
                    `This code expires in <strong>${mins} minutes</strong> and can only be used once.`,
                ) +
                paragraph(
                    `Never share this code with anyone. ${escapeHtml(appName())} will never ask you for it.`,
                ),
            note: "If you didn't try to sign in, you can ignore this email. Your account is safe.",
        });

        const text = `Hi ${data.name},

Your ${appName()} sign-in code is: ${data.otp}

It expires in ${mins} minutes and can only be used once.
Never share this code with anyone.

If you didn't try to sign in, you can ignore this email.`;

        await this.send(
            to,
            `${data.otp} is your ${appName()} sign-in code`,
            html,
            text,
        );
    }

    /* ---------- password reset code ---------- */
    public async sendPasswordReset(
        to: string,
        data: { name: string; otp: string; expiresAt: Date },
    ) {
        const mins = minutesLeft(data.expiresAt);

        const html = layout({
            preheader: `Your ${appName()} password reset code is ${data.otp}. It expires in ${mins} minutes.`,
            heading: "Reset your password",
            bodyHtml:
                paragraph(
                    `Hi ${escapeHtml(data.name)}, we received a request to reset your password. Enter this code to continue:`,
                ) +
                codeBox(data.otp) +
                paragraph(
                    `This code expires in <strong>${mins} minutes</strong> and can only be used once.`,
                ) +
                paragraph(
                    `Never share this code with anyone. ${escapeHtml(appName())} will never ask you for it.`,
                ),
            note: "If you didn't request a password reset, you can ignore this email. Your password will not change.",
        });

        const text = `Hi ${data.name},

We received a request to reset your ${appName()} password.
Your reset code is: ${data.otp}

It expires in ${mins} minutes and can only be used once.
Never share this code with anyone.

If you didn't request this, you can ignore this email. Your password will not change.`;

        await this.send(
            to,
            `${data.otp} is your ${appName()} password reset code`,
            html,
            text,
        );
    }

    /* ---------- verify email ---------- */
    public async sendVerifyEmail(
        to: string,
        data: { name: string; token: string },
    ) {
        const baseUrl = appUrl();
        if (!baseUrl) {
            throw new Error(
                "APP_URL or CLIENT_URL must be set to send verification emails.",
            );
        }
        const url = `${baseUrl}/verify-email?token=${encodeURIComponent(data.token)}`;

        const html = layout({
            preheader: `Confirm your email to finish setting up your ${appName()} account.`,
            heading: "Verify your email",
            bodyHtml:
                paragraph(
                    `Hi ${escapeHtml(data.name)}, welcome to ${escapeHtml(appName())}! Confirm your email address to finish setting up your account.`,
                ) +
                button(url, "Verify email") +
                paragraph(`This link expires in <strong>24 hours</strong>.`) +
                `<p style="margin:0;font-size:13px;color:${C.muted};">If the button doesn't work, copy and paste this link into your browser:<br>` +
                `<a href="${escapeHtml(url)}" style="color:${C.primary};word-break:break-all;">${escapeHtml(url)}</a></p>`,
            note: "If you didn't create an account, you can ignore this email.",
        });

        const text = `Hi ${data.name},

Welcome to ${appName()}! Confirm your email address to finish setting up your account:

${url}

This link expires in 24 hours.

If you didn't create an account, you can ignore this email.`;

        await this.send(to, `Verify your ${appName()} email`, html, text);
    }
}

export default new Mailer();
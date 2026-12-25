import { deleteCloudinaryAsset } from "../utils/cloudinary.ts";
import mailer from "../utils/mailer.ts";
import type { JobPayloads, JobType } from "./types.ts";

const processors: {
    [T in JobType]: (payload: JobPayloads[T]) => Promise<void>;
} = {
    "mail.verifyEmail": async ({ to, name, token }) => {
        await mailer.sendVerifyEmail(to, { name, token });
    },
    "mail.signinOtp": async ({ to, name, otp, expiresAt }) => {
        await mailer.sendSigninOtp(to, {
            name,
            otp,
            expiresAt: new Date(expiresAt),
        });
    },
    "mail.passwordReset": async ({ to, name, otp, expiresAt }) => {
        await mailer.sendPasswordReset(to, {
            name,
            otp,
            expiresAt: new Date(expiresAt),
        });
    },
    "media.deleteCloudinary": async ({ urls, ownerId }) => {
        await Promise.all(
            urls.map((url) => deleteCloudinaryAsset(url, ownerId)),
        );
    },
};

export async function processJob(
    name: JobType,
    data: JobPayloads[JobType],
): Promise<void> {
    const processor = processors[name] as
        | ((payload: JobPayloads[JobType]) => Promise<void>)
        | undefined;
    if (!processor) throw new Error(`Unknown job type: ${name}`);
    await processor(data);
}

export type JobPayloads = {
    "mail.verifyEmail": {
        to: string;
        name: string;
        token: string;
    };
    "mail.signinOtp": {
        to: string;
        name: string;
        otp: string;
        expiresAt: string;
    };
    "mail.passwordReset": {
        to: string;
        name: string;
        otp: string;
        expiresAt: string;
    };
    "media.deleteCloudinary": {
        urls: string[];
        ownerId: string;
    };
};

export type JobType = keyof JobPayloads;

export const JOB_TYPES = [
    "mail.verifyEmail",
    "mail.signinOtp",
    "mail.passwordReset",
    "media.deleteCloudinary",
] as const;

export const MAX_OUTBOX_ATTEMPTS = 5;

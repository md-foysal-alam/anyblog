import bcrypt from "bcrypt";
import { eq } from "drizzle-orm";

import AppError from "../../../utils/appError.ts";
import { db } from "../../../db/db.ts";
import {
    accounts,
    credentials,
    media,
    posts,
    reels,
    videos,
} from "../../../models/schema.ts";
import { enqueueOutbox } from "../../../jobs/store.ts";
import { disconnectAccount } from "../../discuss/discuss.ws.ts";

class AccountService {
    public async deleteAccount(accountId: string, password: string) {
        const [row] = await db
            .select({
                id: accounts.id,
                avatarUrl: accounts.avatarUrl,
                passwordHash: credentials.passwordHash,
            })
            .from(accounts)
            .leftJoin(credentials, eq(credentials.accountId, accounts.id))
            .where(eq(accounts.id, accountId))
            .limit(1);

        if (!row) throw new AppError("Account not found.", 404);
        const valid =
            row.passwordHash &&
            (await bcrypt.compare(password, row.passwordHash));
        if (!valid) throw new AppError("Invalid password.", 401);

        const [ownedPosts, ownedPostMedia, ownedPostVideos, ownedReels] =
            await Promise.all([
                db
                    .select({ id: posts.id })
                    .from(posts)
                    .where(eq(posts.authorId, accountId)),
                db
                    .select({ url: media.url })
                    .from(media)
                    .innerJoin(posts, eq(posts.id, media.postId))
                    .where(eq(posts.authorId, accountId)),
                db
                    .select({ url: videos.url })
                    .from(videos)
                    .innerJoin(posts, eq(posts.id, videos.postId))
                    .where(eq(posts.authorId, accountId)),
                db
                    .select({
                        videoUrl: reels.videoUrl,
                        thumbnailUrl: reels.thumbnailUrl,
                        reuseVideo: reels.reuseVideo,
                    })
                    .from(reels)
                    .where(eq(reels.authorId, accountId)),
            ]);

        const urls = [
            ...new Set(
                [
                    row.avatarUrl,
                    ...ownedPostMedia.map((item) => item.url),
                    ...ownedPostVideos.map((item) => item.url),
                    ...ownedReels.flatMap((reel) => [
                        ...(reel.reuseVideo ? [] : [reel.videoUrl]),
                        ...(reel.thumbnailUrl ? [reel.thumbnailUrl] : []),
                    ]),
                ].filter((url): url is string => Boolean(url)),
            ),
        ];

        await db.transaction(async (tx) => {
            await tx.delete(accounts).where(eq(accounts.id, accountId));
            if (urls.length > 0) {
                await enqueueOutbox(tx, "media.deleteCloudinary", {
                    urls,
                    ownerId: accountId,
                });
            }
        });

        disconnectAccount(accountId);
        return { deleted: true, postsRemoved: ownedPosts.length };
    }
}

export default new AccountService();

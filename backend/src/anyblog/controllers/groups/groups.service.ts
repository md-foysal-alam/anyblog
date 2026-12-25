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

import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import AppError from "../../utils/appError.ts";
import { db } from "../../db/db.ts";
import {
    accounts,
    communityGroupCommentReactions,
    communityGroupInvites,
    communityGroupMembers,
    communityGroupPostComments,
    communityGroupPostMedia,
    communityGroupPostReactions,
    communityGroupPostVotes,
    communityGroupPosts,
    communityGroups,
} from "../../models/schema.ts";
import { slugify } from "../../utils/postSlug.ts";
import { notBlockedWith } from "../../utils/blocking.ts";
import { notificationService } from "../notification/notification.service.ts";
import { POST_THEME_IDS } from "../../schemas/api.schemas.ts";

type GroupRow = typeof communityGroups.$inferSelect;
type MembershipRow = typeof communityGroupMembers.$inferSelect;
type MemberRole = "owner" | "admin" | "moderator" | "member";
type MemberStatus = "active" | "pending" | "banned";
type GroupCategory =
    | "general"
    | "tech"
    | "education"
    | "sports"
    | "health"
    | "business"
    | "arts"
    | "travel"
    | "food"
    | "music"
    | "gaming"
    | "local"
    | "other";

export const GROUP_CATEGORIES: GroupCategory[] = [
    "general",
    "tech",
    "education",
    "sports",
    "health",
    "business",
    "arts",
    "travel",
    "food",
    "music",
    "gaming",
    "local",
    "other",
];

const normalizeCategory = (value: unknown): GroupCategory =>
    GROUP_CATEGORIES.includes(value as GroupCategory)
        ? (value as GroupCategory)
        : "general";

const MANAGER_ROLES: MemberRole[] = ["owner", "admin", "moderator"];
const ROLE_ORDER: Record<MemberRole, number> = {
    owner: 0,
    admin: 1,
    moderator: 2,
    member: 3,
};

const publicUserColumns = {
    id: accounts.id,
    username: accounts.username,
    displayName: accounts.displayName,
    avatarUrl: accounts.avatarUrl,
    bio: accounts.bio,
};

const isManager = (membership: MembershipRow | null | undefined): boolean =>
    Boolean(
        membership &&
            membership.status === "active" &&
            MANAGER_ROLES.includes(membership.role as MemberRole),
    );

const isAdmin = (membership: MembershipRow | null | undefined): boolean =>
    Boolean(
        membership &&
            membership.status === "active" &&
            (membership.role === "owner" || membership.role === "admin"),
    );

const canDeleteContent = (
    membership: MembershipRow | null | undefined,
    authorId: string,
    viewerId?: string,
): boolean => {
    if (!viewerId) return false;
    if (viewerId === authorId) return true;
    return isManager(membership);
};

const normalizeNullableText = (value: string | null | undefined): string | null | undefined => {
    if (value === undefined) return undefined;
    if (value === null) return null;
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
};

const MAX_GROUP_POST_TAGS = 10;
const MAX_GROUP_POST_TAGGED_USERS = 10;
const MAX_GROUP_TAG_LENGTH = 30;
const MAX_GROUP_TITLE_LENGTH = 200;
const MAX_GROUP_CONTENT_LENGTH = 100_000;
const MAX_GROUP_POST_IMAGES = 20;
const MAX_GROUP_POST_VIDEOS = 10;
const MAX_GROUP_ASSET_URL_LENGTH = 2048;
const GROUP_POST_THEME_SET = new Set<string>(POST_THEME_IDS);
const UUID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const resolveGroupPostTheme = (value: unknown): string =>
    typeof value === "string" && GROUP_POST_THEME_SET.has(value)
        ? value
        : "default";

const normalizeGroupTag = (value: string): string =>
    value
        .normalize("NFKC")
        .toLowerCase()
        .trim()
        .replace(/^#+/, "")
        .replace(/[\s#]+/g, "-")
        .replace(/[^\p{L}\p{N}_-]+/gu, "-")
        .replace(/-+/g, "-")
        .replace(/^-+|-+$/g, "");

const resolveGroupTags = (tags: unknown): string[] => {
    if (tags === undefined) return [];
    if (!Array.isArray(tags) || !tags.every((tag) => typeof tag === "string")) {
        throw new AppError("Tags must be a list of strings.", 400);
    }
    const normalized: string[] = [];
    for (const raw of tags) {
        if (!raw.trim()) continue;
        const tag = normalizeGroupTag(raw);
        if (!tag) continue;
        if (tag.length > MAX_GROUP_TAG_LENGTH) {
            throw new AppError(
                `Each tag can be at most ${MAX_GROUP_TAG_LENGTH} characters.`,
                400,
            );
        }
        if (!normalized.includes(tag)) normalized.push(tag);
    }
    if (normalized.length > MAX_GROUP_POST_TAGS) {
        throw new AppError(
            `A post can have at most ${MAX_GROUP_POST_TAGS} tags.`,
            400,
        );
    }
    return normalized;
};

const isAllowedGroupAssetUrl = (value: unknown): value is string => {
    if (typeof value !== "string") return false;
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > MAX_GROUP_ASSET_URL_LENGTH) return false;
    try {
        const url = new URL(trimmed);
        return url.protocol === "http:" || url.protocol === "https:";
    } catch {
        return false;
    }
};

const resolveGroupUrlList = (
    primary: unknown,
    legacy: unknown,
    max: number,
    label: string,
): string[] => {
    let value: unknown;
    if (primary !== undefined) {
        value = primary;
    } else if (
        legacy === undefined ||
        legacy === null ||
        (typeof legacy === "string" && legacy.trim() === "")
    ) {
        value = [];
    } else if (typeof legacy !== "string") {
        throw new AppError(`${label} URL must be a string.`, 400);
    } else {
        value = [legacy];
    }

    if (
        !Array.isArray(value) ||
        value.length > max ||
        !value.every(isAllowedGroupAssetUrl)
    ) {
        throw new AppError(
            `${label} URLs must be a list of up to ${max} valid http(s) URLs.`,
            400,
        );
    }
    return [...new Set(value.map((url) => url.trim()))];
};

const resolveGroupTaggedUserIds = async (
    value: unknown,
    authorId: string,
): Promise<string[]> => {
    if (value === undefined) return [];
    if (
        !Array.isArray(value) ||
        !value.every((item) => typeof item === "string")
    ) {
        throw new AppError("Tagged users must be a list of user IDs.", 400);
    }
    const ids = [
        ...new Set(
            value
                .map((id) => id.trim())
                .filter((id) => UUID_PATTERN.test(id) && id !== authorId),
        ),
    ];
    if (ids.length > MAX_GROUP_POST_TAGGED_USERS) {
        throw new AppError(
            `A post can tag at most ${MAX_GROUP_POST_TAGGED_USERS} people.`,
            400,
        );
    }
    if (ids.length === 0) return [];
    const existing = await db
        .select({ id: accounts.id })
        .from(accounts)
        .where(
            and(
                inArray(accounts.id, ids),
                notBlockedWith(authorId, accounts.id),
            ),
        );
    const existingIds = new Set(existing.map((row) => row.id));
    return ids.filter((id) => existingIds.has(id));
};

const loadGroupPostMediaMap = async (
    posts: Array<{
        id: string;
        imageUrl?: string | null;
        videoUrl?: string | null;
    }>,
): Promise<Map<string, Array<{ type: "image" | "video"; url: string }>>> => {
    const map = new Map<string, Array<{ type: "image" | "video"; url: string }>>();
    if (posts.length === 0) return map;
    const postIds = posts.map((post) => post.id);
    const rows = await db
        .select({
            postId: communityGroupPostMedia.postId,
            type: communityGroupPostMedia.type,
            url: communityGroupPostMedia.url,
        })
        .from(communityGroupPostMedia)
        .where(inArray(communityGroupPostMedia.postId, postIds))
        .orderBy(
            asc(communityGroupPostMedia.position),
            asc(communityGroupPostMedia.createdAt),
            asc(communityGroupPostMedia.id),
        );
    for (const row of rows) {
        if (row.type !== "image" && row.type !== "video") continue;
        const list = map.get(row.postId) ?? [];
        list.push({ type: row.type, url: row.url });
        map.set(row.postId, list);
    }
    for (const post of posts) {
        if (map.has(post.id)) continue;
        const legacy: Array<{ type: "image" | "video"; url: string }> = [];
        if (post.imageUrl) legacy.push({ type: "image", url: post.imageUrl });
        if (post.videoUrl) legacy.push({ type: "video", url: post.videoUrl });
        if (legacy.length > 0) map.set(post.id, legacy);
    }
    return map;
};

type GroupPublicUser = {
    id: string;
    username: string;
    displayName: string | null;
    avatarUrl: string | null;
    bio: string | null;
};

const loadGroupTaggedUserMap = async (
    posts: Array<{ taggedUserIds?: string[] | null }>,
): Promise<Map<string, GroupPublicUser>> => {
    const ids = [
        ...new Set(
            posts.flatMap((post) =>
                Array.isArray(post.taggedUserIds) ? post.taggedUserIds : [],
            ),
        ),
    ];
    if (ids.length === 0) return new Map();
    const rows = await db
        .select(publicUserColumns)
        .from(accounts)
        .where(inArray(accounts.id, ids));
    return new Map(rows.map((row) => [row.id, row as GroupPublicUser]));
};

const groupPostRichFields = (
    post: typeof communityGroupPosts.$inferSelect,
    mediaMap: Map<string, Array<{ type: "image" | "video"; url: string }>>,
    taggedUserMap: Map<string, GroupPublicUser>,
) => {
    const media = mediaMap.get(post.id) ?? [];
    const firstImage = media.find((item) => item.type === "image")?.url ?? null;
    const firstVideo = media.find((item) => item.type === "video")?.url ?? null;
    const taggedUsers = (Array.isArray(post.taggedUserIds)
        ? post.taggedUserIds
        : []
    )
        .map((id) => taggedUserMap.get(id))
        .filter(Boolean);
    return {
        title: post.title ?? "",
        content: post.content,
        theme: post.theme ?? "default",
        tags: Array.isArray(post.tags) ? post.tags : [],
        taggedUsers,
        media,
        imageUrl: post.imageUrl ?? firstImage,
        videoUrl: post.videoUrl ?? firstVideo,
    };
};

class GroupsService {
    private async getGroupBySlug(slug: string): Promise<GroupRow> {
        const [group] = await db
            .select()
            .from(communityGroups)
            .where(eq(communityGroups.slug, slug))
            .limit(1);
        if (!group) throw new AppError("Group not found.", 404);
        return group;
    }

    private async getMembership(
        groupId: string,
        accountId?: string,
    ): Promise<MembershipRow | null> {
        if (!accountId) return null;
        const [row] = await db
            .select()
            .from(communityGroupMembers)
            .where(
                and(
                    eq(communityGroupMembers.groupId, groupId),
                    eq(communityGroupMembers.accountId, accountId),
                ),
            )
            .limit(1);
        return row ?? null;
    }

    private async getOwner(ownerId: string) {
        const [owner] = await db
            .select(publicUserColumns)
            .from(accounts)
            .where(eq(accounts.id, ownerId))
            .limit(1);
        return owner ?? null;
    }

    private async getGroupCounts(groupId: string) {
        const [[memberRow], [postRow]] = await Promise.all([
            db
                .select({ value: sql<number>`count(*)::int` })
                .from(communityGroupMembers)
                .where(
                    and(
                        eq(communityGroupMembers.groupId, groupId),
                        eq(communityGroupMembers.status, "active"),
                    ),
                ),
            db
                .select({ value: sql<number>`count(*)::int` })
                .from(communityGroupPosts)
                .where(
                    and(
                        eq(communityGroupPosts.groupId, groupId),
                        eq(communityGroupPosts.status, "published"),
                    ),
                ),
        ]);
        return {
            memberCount: Number(memberRow?.value) || 0,
            postCount: Number(postRow?.value) || 0,
        };
    }

    private async buildDetails(group: GroupRow, viewerId?: string) {
        const membership = await this.getMembership(group.id, viewerId);
        const [owner, counts] = await Promise.all([
            this.getOwner(group.ownerId),
            this.getGroupCounts(group.id),
        ]);

        let pendingRequestCount = 0;
        let pendingPostCount = 0;
        const manager = isManager(membership);
        if (manager) {
            const [[pendingRow], [pendingPostRow]] = await Promise.all([
                db
                    .select({ value: sql<number>`count(*)::int` })
                    .from(communityGroupMembers)
                    .where(
                        and(
                            eq(communityGroupMembers.groupId, group.id),
                            eq(communityGroupMembers.status, "pending"),
                        ),
                    ),
                db
                    .select({ value: sql<number>`count(*)::int` })
                    .from(communityGroupPosts)
                    .where(
                        and(
                            eq(communityGroupPosts.groupId, group.id),
                            eq(communityGroupPosts.status, "pending"),
                        ),
                    ),
            ]);
            pendingRequestCount = Number(pendingRow?.value) || 0;
            pendingPostCount = Number(pendingPostRow?.value) || 0;
        }

        const activeMember = membership?.status === "active";

        return {
            id: group.id,
            name: group.name,
            slug: group.slug,
            description: group.description,
            coverUrl: group.coverUrl,
            privacy: group.privacy,
            category: group.category,
            rules: group.rules,
            requirePostApproval: group.requirePostApproval,
            allowMemberPosts: group.allowMemberPosts,
            owner,
            memberCount: counts.memberCount,
            postCount: counts.postCount,
            myRole: membership?.role ?? null,
            membershipStatus: membership?.status ?? null,
            canViewContent:
                group.privacy === "public" ||
                membership?.status === "active",
            canPost:
                activeMember &&
                (group.allowMemberPosts || isManager(membership)),
            pendingRequestCount,
            pendingPostCount,
            createdAt: group.createdAt,
            updatedAt: group.updatedAt,
        };
    }

    private async createUniqueSlug(name: string): Promise<string> {
        const base = (slugify(name) || "group").slice(0, 120);
        let candidate = base.length >= 2 ? base : `group-${base}`;

        for (let attempt = 0; attempt < 6; attempt += 1) {
            const [existing] = await db
                .select({ id: communityGroups.id })
                .from(communityGroups)
                .where(eq(communityGroups.slug, candidate))
                .limit(1);
            if (!existing) return candidate;
            candidate = `${base.slice(0, 110)}-${randomBytes(3).toString("hex")}`;
        }

        return `${base.slice(0, 100)}-${randomBytes(8).toString("hex")}`;
    }

    public async listGroups(
        viewerId: string | undefined,
        options: {
            q?: string;
            scope?: "all" | "mine";
            category?: string;
            sort?: "recent" | "popular" | "name";
            limit?: number;
            offset?: number;
        },
    ) {
        const scope = options.scope === "mine" ? "mine" : "all";
        if (scope === "mine" && !viewerId) {
            return { groups: [], hasMore: false, nextOffset: 0 };
        }

        const limit = Math.min(50, Math.max(1, Number(options.limit) || 12));
        const offset = Math.max(0, Number(options.offset) || 0);
        const query = String(options.q ?? "").trim().slice(0, 100);
        const category = normalizeCategory(options.category);
        const sort = options.sort === "popular" || options.sort === "name"
            ? options.sort
            : "recent";

        const conditions = [];
        if (query) {
            const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
            conditions.push(
                or(
                    ilike(communityGroups.name, pattern),
                    ilike(communityGroups.slug, pattern),
                    ilike(communityGroups.description, pattern),
                )!,
            );
        }
        if (options.category && options.category !== "all") {
            conditions.push(eq(communityGroups.category, category));
        }

        const membershipExists = viewerId
            ? sql<boolean>`exists (
                  select 1 from "community_group_members" cgm
                  where cgm."group_id" = ${communityGroups.id}
                    and cgm."account_id" = ${viewerId}
                    and cgm."status" in ('active', 'pending')
              )`
            : sql<boolean>`false`;

        if (scope === "mine") {
            conditions.push(membershipExists);
        } else if (viewerId) {
            conditions.push(
                or(
                    eq(communityGroups.privacy, "public"),
                    membershipExists,
                    sql<boolean>`exists (
                        select 1 from "community_group_invites" cgi
                        where cgi."group_id" = ${communityGroups.id}
                          and cgi."invitee_id" = ${viewerId}
                          and cgi."status" = 'pending'
                    )`,
                )!,
            );
        } else {
            conditions.push(eq(communityGroups.privacy, "public"));
        }

        const activeMemberCount = sql<number>`(
            select count(*)::int from "community_group_members" cgm
            where cgm."group_id" = ${communityGroups.id}
              and cgm."status" = 'active'
        )`;

        const orderBy =
            sort === "popular"
                ? [desc(activeMemberCount), desc(communityGroups.createdAt)]
                : sort === "name"
                  ? [asc(communityGroups.name), asc(communityGroups.id)]
                  : [desc(communityGroups.createdAt), desc(communityGroups.id)];

        const rows = await db
            .select({ group: communityGroups })
            .from(communityGroups)
            .where(and(...conditions))
            .orderBy(...orderBy)
            .limit(limit + 1)
            .offset(offset);

        const hasMore = rows.length > limit;
        const pageGroups = rows.slice(0, limit).map((row) => row.group);
        const groupIds = pageGroups.map((group) => group.id);

        const memberCounts = new Map<string, number>();
        const postCounts = new Map<string, number>();
        const membershipByGroup = new Map<string, MembershipRow>();
        const ownerById = new Map<
            string,
            {
                id: string;
                username: string;
                displayName: string | null;
                avatarUrl: string | null;
                bio: string | null;
            }
        >();

        if (groupIds.length > 0) {
            const ownerIds = [...new Set(pageGroups.map((group) => group.ownerId))];
            const [memberRows, postRows, membershipRows, owners] =
                await Promise.all([
                    db
                        .select({
                            groupId: communityGroupMembers.groupId,
                            value: sql<number>`count(*)::int`,
                        })
                        .from(communityGroupMembers)
                        .where(
                            and(
                                inArray(communityGroupMembers.groupId, groupIds),
                                eq(communityGroupMembers.status, "active"),
                            ),
                        )
                        .groupBy(communityGroupMembers.groupId),
                    db
                        .select({
                            groupId: communityGroupPosts.groupId,
                            value: sql<number>`count(*)::int`,
                        })
                        .from(communityGroupPosts)
                        .where(
                            and(
                                inArray(communityGroupPosts.groupId, groupIds),
                                eq(communityGroupPosts.status, "published"),
                            ),
                        )
                        .groupBy(communityGroupPosts.groupId),
                    viewerId
                        ? db
                              .select()
                              .from(communityGroupMembers)
                              .where(
                                  and(
                                      inArray(
                                          communityGroupMembers.groupId,
                                          groupIds,
                                      ),
                                      eq(
                                          communityGroupMembers.accountId,
                                          viewerId,
                                      ),
                                  ),
                              )
                        : Promise.resolve([]),
                    db
                        .select(publicUserColumns)
                        .from(accounts)
                        .where(inArray(accounts.id, ownerIds)),
                ]);

            for (const row of memberRows) {
                memberCounts.set(row.groupId, Number(row.value) || 0);
            }
            for (const row of postRows) {
                postCounts.set(row.groupId, Number(row.value) || 0);
            }
            for (const row of membershipRows) {
                membershipByGroup.set(row.groupId, row);
            }
            for (const owner of owners) ownerById.set(owner.id, owner);
        }

        const groups = pageGroups.map((group) => {
            const membership = membershipByGroup.get(group.id);
            return {
                id: group.id,
                name: group.name,
                slug: group.slug,
                description: group.description,
                coverUrl: group.coverUrl,
                privacy: group.privacy,
                category: group.category,
                owner: ownerById.get(group.ownerId) ?? null,
                memberCount: memberCounts.get(group.id) ?? 0,
                postCount: postCounts.get(group.id) ?? 0,
                myRole: membership?.role ?? null,
                membershipStatus: membership?.status ?? null,
                createdAt: group.createdAt,
            };
        });

        return {
            groups,
            hasMore,
            nextOffset: hasMore ? offset + limit : offset + pageGroups.length,
        };
    }

    public async createGroup(
        viewerId: string,
        input: {
            name: string;
            description?: string | null;
            coverUrl?: string | null;
            privacy?: "public" | "private";
            category?: string;
            rules?: string | null;
            requirePostApproval?: boolean;
            allowMemberPosts?: boolean;
        },
    ) {
        const name = input.name.trim();
        if (name.length < 2) {
            throw new AppError("Group name must be at least 2 characters.", 400);
        }

        const slug = await this.createUniqueSlug(name);
        const description = normalizeNullableText(input.description) ?? null;
        const coverUrl = normalizeNullableText(input.coverUrl) ?? null;
        const privacy = input.privacy === "private" ? "private" : "public";
        const category = normalizeCategory(input.category);
        const rules = normalizeNullableText(input.rules) ?? null;

        let group: GroupRow;
        try {
            group = await db.transaction(async (tx) => {
                const [created] = await tx
                    .insert(communityGroups)
                    .values({
                        name,
                        slug,
                        description,
                        coverUrl,
                        privacy,
                        category,
                        rules,
                        requirePostApproval: Boolean(input.requirePostApproval),
                        allowMemberPosts: input.allowMemberPosts !== false,
                        ownerId: viewerId,
                    })
                    .returning();
                await tx.insert(communityGroupMembers).values({
                    groupId: created.id,
                    accountId: viewerId,
                    role: "owner",
                    status: "active",
                });
                return created;
            });
        } catch (error: any) {
            if (error?.code === "23505") {
                throw new AppError(
                    "That group name is already in use. Please try another.",
                    409,
                );
            }
            throw error;
        }

        return this.buildDetails(group, viewerId);
    }

    public async getGroup(slug: string, viewerId?: string) {
        const group = await this.getGroupBySlug(slug);
        return this.buildDetails(group, viewerId);
    }

    public async updateGroup(
        slug: string,
        viewerId: string,
        input: {
            name?: string;
            description?: string | null;
            coverUrl?: string | null;
            privacy?: "public" | "private";
            category?: string;
            rules?: string | null;
            requirePostApproval?: boolean;
            allowMemberPosts?: boolean;
        },
    ) {
        const group = await this.getGroupBySlug(slug);
        const membership = await this.getMembership(group.id, viewerId);
        if (!isAdmin(membership)) {
            throw new AppError("Only group owners and admins can edit this group.", 403);
        }

        const updates: Partial<typeof communityGroups.$inferInsert> = {
            updatedAt: new Date(),
        };
        if (input.name !== undefined) {
            const name = input.name.trim();
            if (name.length < 2) {
                throw new AppError("Group name must be at least 2 characters.", 400);
            }
            updates.name = name;
        }
        if (input.description !== undefined) {
            updates.description = normalizeNullableText(input.description) ?? null;
        }
        if (input.coverUrl !== undefined) {
            updates.coverUrl = normalizeNullableText(input.coverUrl) ?? null;
        }
        if (input.privacy !== undefined) {
            updates.privacy = input.privacy === "private" ? "private" : "public";
        }
        if (input.category !== undefined) {
            updates.category = normalizeCategory(input.category);
        }
        if (input.rules !== undefined) {
            updates.rules = normalizeNullableText(input.rules) ?? null;
        }
        if (input.requirePostApproval !== undefined) {
            updates.requirePostApproval = Boolean(input.requirePostApproval);
        }
        if (input.allowMemberPosts !== undefined) {
            updates.allowMemberPosts = Boolean(input.allowMemberPosts);
        }

        const [updated] = await db
            .update(communityGroups)
            .set(updates)
            .where(eq(communityGroups.id, group.id))
            .returning();

        return this.buildDetails(updated, viewerId);
    }

    public async deleteGroup(slug: string, viewerId: string) {
        const group = await this.getGroupBySlug(slug);
        if (group.ownerId !== viewerId) {
            throw new AppError("Only the group owner can delete this group.", 403);
        }
        await db.delete(communityGroups).where(eq(communityGroups.id, group.id));
        return { deleted: true };
    }

    public async joinGroup(slug: string, viewerId: string) {
        const group = await this.getGroupBySlug(slug);
        if (group.isDedicatedPaid) throw new AppError("Use the paid-group checkout to join this group.", 403);
        const existing = await this.getMembership(group.id, viewerId);

        if (existing) {
            if (existing.status === "banned") {
                throw new AppError("You can't join this group.", 403);
            }
            return this.buildDetails(group, viewerId);
        }

        const status: MemberStatus = group.privacy === "private" ? "pending" : "active";
        try {
            await db.insert(communityGroupMembers).values({
                groupId: group.id,
                accountId: viewerId,
                role: "member",
                status,
            });
            await db
                .update(communityGroupInvites)
                .set({ status: "accepted", updatedAt: new Date() })
                .where(
                    and(
                        eq(communityGroupInvites.groupId, group.id),
                        eq(communityGroupInvites.inviteeId, viewerId),
                        eq(communityGroupInvites.status, "pending"),
                    ),
                );
            if (status === "pending" && group.ownerId !== viewerId) {
                await notificationService.create({
                    recipientId: group.ownerId,
                    actorId: viewerId,
                    type: "group_join_request",
                    groupId: group.id,
                });
            }
        } catch (error: any) {
            if (error?.code !== "23505") throw error;
        }
        return this.buildDetails(group, viewerId);
    }

    public async leaveGroup(slug: string, viewerId: string) {
        const group = await this.getGroupBySlug(slug);
        if (group.isDedicatedPaid) throw new AppError("Paid-group access is managed by its owner.", 403);
        const membership = await this.getMembership(group.id, viewerId);
        if (!membership) {
            throw new AppError("You are not a member of this group.", 400);
        }
        if (membership.role === "owner") {
            throw new AppError(
                "Group owners can't leave. Delete the group instead.",
                400,
            );
        }
        await db
            .delete(communityGroupMembers)
            .where(eq(communityGroupMembers.id, membership.id));
        return this.buildDetails(group, viewerId);
    }

    public async listMembers(
        slug: string,
        viewerId: string | undefined,
        options: { status?: "active" | "pending" | "banned"; q?: string } = {},
    ) {
        const group = await this.getGroupBySlug(slug);
        const membership = await this.getMembership(group.id, viewerId);
        const canView = group.privacy === "public" || membership?.status === "active";
        if (!canView) {
            throw new AppError("Join this group to view its members.", 403);
        }

        const status: "active" | "pending" | "banned" =
            options.status === "pending"
                ? "pending"
                : options.status === "banned"
                  ? "banned"
                  : "active";
        if (status !== "active" && !isManager(membership)) {
            throw new AppError("Only group admins can view join requests or bans.", 403);
        }

        const query = String(options.q ?? "").trim().slice(0, 100);
        const conditions = [
            eq(communityGroupMembers.groupId, group.id),
            eq(communityGroupMembers.status, status),
        ];
        if (query) {
            const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
            conditions.push(
                or(
                    ilike(accounts.username, pattern),
                    ilike(accounts.displayName, pattern),
                )!,
            );
        }

        const rows = await db
            .select({
                role: communityGroupMembers.role,
                status: communityGroupMembers.status,
                joinedAt: communityGroupMembers.joinedAt,
                user: publicUserColumns,
            })
            .from(communityGroupMembers)
            .innerJoin(accounts, eq(accounts.id, communityGroupMembers.accountId))
            .where(and(...conditions))
            .limit(500);

        const members = rows
            .map((row) => ({
                ...row.user,
                role: row.role,
                status: row.status,
                joinedAt: row.joinedAt,
            }))
            .sort(
                (a, b) =>
                    (ROLE_ORDER[a.role as MemberRole] ?? 9) -
                        (ROLE_ORDER[b.role as MemberRole] ?? 9) ||
                    new Date(a.joinedAt).getTime() - new Date(b.joinedAt).getTime(),
            );

        return { members };
    }

    public async approveMember(slug: string, viewerId: string, accountId: string) {
        const group = await this.getGroupBySlug(slug);
        if (group.isDedicatedPaid) throw new AppError("Paid-group access is managed through payment verification.", 403);
        const actor = await this.getMembership(group.id, viewerId);
        if (!isManager(actor)) {
            throw new AppError("Only group admins can approve requests.", 403);
        }
        const target = await this.getMembership(group.id, accountId);
        if (!target || target.status !== "pending") {
            throw new AppError("Join request not found.", 404);
        }
        await db
            .update(communityGroupMembers)
            .set({ status: "active", joinedAt: new Date(), updatedAt: new Date() })
            .where(eq(communityGroupMembers.id, target.id));
        await notificationService.create({
            recipientId: accountId,
            actorId: viewerId,
            type: "group_request_approved",
            groupId: group.id,
        });
        return this.buildDetails(group, viewerId);
    }

    public async rejectMember(slug: string, viewerId: string, accountId: string) {
        const group = await this.getGroupBySlug(slug);
        if (group.isDedicatedPaid) throw new AppError("Paid-group access is managed through payment verification.", 403);
        const actor = await this.getMembership(group.id, viewerId);
        if (!isManager(actor)) {
            throw new AppError("Only group admins can reject requests.", 403);
        }
        const target = await this.getMembership(group.id, accountId);
        if (!target || target.status !== "pending") {
            throw new AppError("Join request not found.", 404);
        }
        await db
            .delete(communityGroupMembers)
            .where(eq(communityGroupMembers.id, target.id));
        return this.buildDetails(group, viewerId);
    }

    public async updateMemberRole(
        slug: string,
        viewerId: string,
        accountId: string,
        role: "admin" | "moderator" | "member",
    ) {
        const group = await this.getGroupBySlug(slug);
        if (group.isDedicatedPaid) throw new AppError("Paid-group roles cannot be changed here.", 403);
        const actor = await this.getMembership(group.id, viewerId);
        if (!isAdmin(actor)) {
            throw new AppError("Only group owners and admins can change roles.", 403);
        }
        const target = await this.getMembership(group.id, accountId);
        if (!target || target.status !== "active") {
            throw new AppError("Member not found.", 404);
        }
        if (target.role === "owner") {
            throw new AppError("The group owner's role can't be changed.", 400);
        }
        if (actor!.role !== "owner") {
            if (target.role === "admin" || role === "admin") {
                throw new AppError("Only the group owner can manage admins.", 403);
            }
        }
        await db
            .update(communityGroupMembers)
            .set({ role, updatedAt: new Date() })
            .where(eq(communityGroupMembers.id, target.id));
        return this.buildDetails(group, viewerId);
    }

    public async removeMember(slug: string, viewerId: string, accountId: string) {
        const group = await this.getGroupBySlug(slug);
        if (group.isDedicatedPaid) throw new AppError("Use paid-group access revocation to remove a member.", 403);
        const actor = await this.getMembership(group.id, viewerId);
        if (!isManager(actor)) {
            throw new AppError("Only group admins can remove members.", 403);
        }
        const target = await this.getMembership(group.id, accountId);
        if (!target) {
            throw new AppError("Member not found.", 404);
        }
        if (target.role === "owner") {
            throw new AppError("The group owner can't be removed.", 400);
        }
        if (actor!.role === "moderator" && target.role !== "member") {
            throw new AppError("Moderators can only remove regular members.", 403);
        }
        if (actor!.role === "admin" && target.role === "admin") {
            throw new AppError("Only the group owner can remove admins.", 403);
        }
        await db
            .delete(communityGroupMembers)
            .where(eq(communityGroupMembers.id, target.id));
        return this.buildDetails(group, viewerId);
    }

    public async banMember(slug: string, viewerId: string, accountId: string) {
        const group = await this.getGroupBySlug(slug);
        if (group.isDedicatedPaid) throw new AppError("Use paid-group access revocation to ban a member.", 403);
        const actor = await this.getMembership(group.id, viewerId);
        if (!isManager(actor)) {
            throw new AppError("Only group admins can ban members.", 403);
        }
        const target = await this.getMembership(group.id, accountId);
        if (!target || target.status === "banned") {
            throw new AppError("Member not found.", 404);
        }
        if (target.role === "owner") {
            throw new AppError("The group owner can't be banned.", 400);
        }
        if (actor!.role === "moderator" && target.role !== "member") {
            throw new AppError("Moderators can only ban regular members.", 403);
        }
        if (actor!.role === "admin" && target.role === "admin") {
            throw new AppError("Only the group owner can ban admins.", 403);
        }
        await db
            .update(communityGroupMembers)
            .set({ status: "banned", role: "member", updatedAt: new Date() })
            .where(eq(communityGroupMembers.id, target.id));
        return this.buildDetails(group, viewerId);
    }

    public async unbanMember(slug: string, viewerId: string, accountId: string) {
        const group = await this.getGroupBySlug(slug);
        if (group.isDedicatedPaid) throw new AppError("Paid-group access is managed through payment verification.", 403);
        const actor = await this.getMembership(group.id, viewerId);
        if (!isManager(actor)) {
            throw new AppError("Only group admins can unban members.", 403);
        }
        const target = await this.getMembership(group.id, accountId);
        if (!target || target.status !== "banned") {
            throw new AppError("Banned member not found.", 404);
        }
        await db
            .delete(communityGroupMembers)
            .where(eq(communityGroupMembers.id, target.id));
        return this.buildDetails(group, viewerId);
    }

    public async listInvitable(
        slug: string,
        viewerId: string,
        options: { q?: string } = {},
    ) {
        const group = await this.getGroupBySlug(slug);
        const membership = await this.getMembership(group.id, viewerId);
        if (membership?.status !== "active") {
            throw new AppError("Join this group to invite people.", 403);
        }
        const query = String(options.q ?? "").trim().slice(0, 100);
        const conditions = [
            sql`${accounts.id} <> ${viewerId}`,
            notBlockedWith(viewerId, accounts.id),
            sql`not exists (
                select 1 from "community_group_members" cgm
                where cgm."group_id" = ${group.id}
                  and cgm."account_id" = ${accounts.id}
            )`,
        ];
        if (query) {
            const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
            conditions.push(
                or(
                    ilike(accounts.username, pattern),
                    ilike(accounts.displayName, pattern),
                )!,
            );
        }
        const users = await db
            .select(publicUserColumns)
            .from(accounts)
            .where(and(...conditions))
            .orderBy(asc(accounts.username))
            .limit(30);
        return { users };
    }

    public async createInvites(
        slug: string,
        viewerId: string,
        accountIds: string[],
    ) {
        const group = await this.getGroupBySlug(slug);
        if (group.isDedicatedPaid) throw new AppError("Paid groups cannot use manual invites.", 403);
        const membership = await this.getMembership(group.id, viewerId);
        if (membership?.status !== "active") {
            throw new AppError("Join this group to invite people.", 403);
        }
        const ids = [
            ...new Set(
                accountIds
                    .map((id) => String(id || "").trim())
                    .filter((id) => id && id !== viewerId),
            ),
        ].slice(0, 20);
        if (ids.length === 0) {
            throw new AppError("Select at least one person to invite.", 400);
        }

        const [existingAccounts, existingMembers, existingInvites] =
            await Promise.all([
                db
                    .select({ id: accounts.id })
                    .from(accounts)
                    .where(inArray(accounts.id, ids)),
                db
                    .select({ accountId: communityGroupMembers.accountId })
                    .from(communityGroupMembers)
                    .where(
                        and(
                            eq(communityGroupMembers.groupId, group.id),
                            inArray(communityGroupMembers.accountId, ids),
                        ),
                    ),
                db
                    .select({ inviteeId: communityGroupInvites.inviteeId })
                    .from(communityGroupInvites)
                    .where(
                        and(
                            eq(communityGroupInvites.groupId, group.id),
                            eq(communityGroupInvites.status, "pending"),
                            inArray(communityGroupInvites.inviteeId, ids),
                        ),
                    ),
            ]);

        const validIds = new Set(existingAccounts.map((row) => row.id));
        const memberIds = new Set(existingMembers.map((row) => row.accountId));
        const invitedIds = new Set(existingInvites.map((row) => row.inviteeId));
        const targets = ids.filter(
            (id) => validIds.has(id) && !memberIds.has(id) && !invitedIds.has(id),
        );

        let invitedCount = 0;
        for (const accountId of targets) {
            const [invite] = await db
                .insert(communityGroupInvites)
                .values({
                    groupId: group.id,
                    inviterId: viewerId,
                    inviteeId: accountId,
                })
                .onConflictDoUpdate({
                    target: [
                        communityGroupInvites.groupId,
                        communityGroupInvites.inviteeId,
                    ],
                    set: {
                        inviterId: viewerId,
                        status: "pending",
                        updatedAt: new Date(),
                    },
                })
                .returning({ id: communityGroupInvites.id });
            if (invite) {
                invitedCount += 1;
                await notificationService.create({
                    recipientId: accountId,
                    actorId: viewerId,
                    type: "group_invite",
                    groupId: group.id,
                });
            }
        }

        return { invitedCount, skippedCount: ids.length - targets.length };
    }

    public async listMyInvites(viewerId: string) {
        const rows = await db
            .select({
                id: communityGroupInvites.id,
                createdAt: communityGroupInvites.createdAt,
                group: {
                    id: communityGroups.id,
                    name: communityGroups.name,
                    slug: communityGroups.slug,
                    description: communityGroups.description,
                    coverUrl: communityGroups.coverUrl,
                    privacy: communityGroups.privacy,
                    category: communityGroups.category,
                },
                inviter: publicUserColumns,
            })
            .from(communityGroupInvites)
            .innerJoin(
                communityGroups,
                eq(communityGroups.id, communityGroupInvites.groupId),
            )
            .innerJoin(accounts, eq(accounts.id, communityGroupInvites.inviterId))
            .where(
                and(
                    eq(communityGroupInvites.inviteeId, viewerId),
                    eq(communityGroupInvites.status, "pending"),
                ),
            )
            .orderBy(desc(communityGroupInvites.createdAt))
            .limit(50);

        const groupIds = rows.map((row) => row.group.id);
        const memberCounts = new Map<string, number>();
        if (groupIds.length > 0) {
            const countRows = await db
                .select({
                    groupId: communityGroupMembers.groupId,
                    value: sql<number>`count(*)::int`,
                })
                .from(communityGroupMembers)
                .where(
                    and(
                        inArray(communityGroupMembers.groupId, groupIds),
                        eq(communityGroupMembers.status, "active"),
                    ),
                )
                .groupBy(communityGroupMembers.groupId);
            for (const row of countRows) {
                memberCounts.set(row.groupId, Number(row.value) || 0);
            }
        }

        return {
            invites: rows.map((row) => ({
                id: row.id,
                group: {
                    ...row.group,
                    memberCount: memberCounts.get(row.group.id) ?? 0,
                },
                inviter: row.inviter,
                createdAt: row.createdAt,
            })),
        };
    }

    public async respondToInvite(
        inviteId: string,
        viewerId: string,
        action: "accept" | "decline",
    ) {
        const [invite] = await db
            .select()
            .from(communityGroupInvites)
            .where(
                and(
                    eq(communityGroupInvites.id, inviteId),
                    eq(communityGroupInvites.inviteeId, viewerId),
                ),
            )
            .limit(1);
        if (!invite) throw new AppError("Invitation not found.", 404);
        if (invite.status !== "pending") {
            throw new AppError("This invitation has already been handled.", 400);
        }

        if (action === "decline") {
            await db
                .update(communityGroupInvites)
                .set({ status: "declined", updatedAt: new Date() })
                .where(eq(communityGroupInvites.id, invite.id));
            return { accepted: false };
        }

        const [group] = await db
            .select()
            .from(communityGroups)
            .where(eq(communityGroups.id, invite.groupId))
            .limit(1);
        if (!group) {
            // The group may have been deleted right before accepting.
            await db
                .delete(communityGroupInvites)
                .where(eq(communityGroupInvites.id, invite.id));
            throw new AppError("This group no longer exists.", 404);
        }
        if (group.isDedicatedPaid) throw new AppError("Paid groups cannot be joined through manual invitations.", 403);

        const existing = await this.getMembership(group.id, viewerId);
        if (existing?.status === "banned") {
            throw new AppError("You can't join this group.", 403);
        }
        if (!existing) {
            await db
                .insert(communityGroupMembers)
                .values({
                    groupId: group.id,
                    accountId: viewerId,
                    role: "member",
                    status: "active",
                })
                .onConflictDoNothing();
        } else if (existing.status !== "active") {
            await db
                .update(communityGroupMembers)
                .set({ status: "active", joinedAt: new Date(), updatedAt: new Date() })
                .where(eq(communityGroupMembers.id, existing.id));
        }
        await db
            .update(communityGroupInvites)
            .set({ status: "accepted", updatedAt: new Date() })
            .where(eq(communityGroupInvites.id, invite.id));

        return { accepted: true, group: await this.buildDetails(group, viewerId) };
    }

    /**
     * Public group posts surfaced in the main home feed. Only posts from
     * public groups are included; private group content stays private.
     */
    public async listPublicFeed(
        viewerId: string | undefined,
        options: { limit?: number; offset?: number } = {},
    ) {
        const limit = Math.min(50, Math.max(1, Number(options.limit) || 10));
        const offset = Math.max(0, Number(options.offset) || 0);

        const conditions = [
            eq(communityGroups.privacy, "public"),
            eq(communityGroupPosts.status, "published"),
        ];
        if (viewerId) {
            conditions.push(notBlockedWith(viewerId, communityGroupPosts.authorId));
        }

        const rows = await db
            .select({
                post: communityGroupPosts,
                author: publicUserColumns,
                group: {
                    id: communityGroups.id,
                    name: communityGroups.name,
                    slug: communityGroups.slug,
                    coverUrl: communityGroups.coverUrl,
                    privacy: communityGroups.privacy,
                },
            })
            .from(communityGroupPosts)
            .innerJoin(accounts, eq(accounts.id, communityGroupPosts.authorId))
            .innerJoin(
                communityGroups,
                eq(communityGroups.id, communityGroupPosts.groupId),
            )
            .where(and(...conditions))
            .orderBy(
                desc(communityGroupPosts.createdAt),
                desc(communityGroupPosts.id),
            )
            .limit(limit + 1)
            .offset(offset);

        const hasMore = rows.length > limit;
        const pageRows = rows.slice(0, limit);
        const postIds = pageRows.map((row) => row.post.id);
        const groupIds = [...new Set(pageRows.map((row) => row.group.id))];

        const reactionCounts = new Map<string, number>();
        const commentCounts = new Map<string, number>();
        const voteCounts = new Map<string, number>();
        const myVotes = new Map<string, "upvote" | "downvote">();
        const myReactions = new Set<string>();
        const membershipByGroup = new Map<string, MembershipRow>();

        if (postIds.length > 0) {
            const [
                reactionRows,
                commentRows,
                mine,
                memberships,
                voteRows,
                myVoteRows,
            ] = await Promise.all([
                    db
                        .select({
                            postId: communityGroupPostReactions.postId,
                            value: sql<number>`count(*)::int`,
                        })
                        .from(communityGroupPostReactions)
                        .where(
                            inArray(
                                communityGroupPostReactions.postId,
                                postIds,
                            ),
                        )
                        .groupBy(communityGroupPostReactions.postId),
                    db
                        .select({
                            postId: communityGroupPostComments.postId,
                            value: sql<number>`count(*)::int`,
                        })
                        .from(communityGroupPostComments)
                        .where(
                            inArray(
                                communityGroupPostComments.postId,
                                postIds,
                            ),
                        )
                        .groupBy(communityGroupPostComments.postId),
                    viewerId
                        ? db
                              .select({
                                  postId: communityGroupPostReactions.postId,
                              })
                              .from(communityGroupPostReactions)
                              .where(
                                  and(
                                      inArray(
                                          communityGroupPostReactions.postId,
                                          postIds,
                                      ),
                                      eq(
                                          communityGroupPostReactions.accountId,
                                          viewerId,
                                      ),
                                  ),
                              )
                        : Promise.resolve([]),
                    viewerId && groupIds.length > 0
                        ? db
                              .select()
                              .from(communityGroupMembers)
                              .where(
                                  and(
                                      eq(
                                          communityGroupMembers.accountId,
                                          viewerId,
                                      ),
                                      inArray(
                                          communityGroupMembers.groupId,
                                          groupIds,
                                      ),
                                  ),
                              )
                        : Promise.resolve([]),
                db
                    .select({
                        postId: communityGroupPostVotes.postId,
                        value: sql<number>`coalesce(sum(
                            case when ${communityGroupPostVotes.direction} = 'upvote' then 1 else -1 end
                        ), 0)::int`,
                    })
                    .from(communityGroupPostVotes)
                    .where(
                        inArray(
                            communityGroupPostVotes.postId,
                            postIds,
                        ),
                    )
                    .groupBy(communityGroupPostVotes.postId),
                viewerId
                    ? db
                          .select({
                              postId: communityGroupPostVotes.postId,
                              direction: communityGroupPostVotes.direction,
                          })
                          .from(communityGroupPostVotes)
                          .where(
                              and(
                                  inArray(
                                      communityGroupPostVotes.postId,
                                      postIds,
                                  ),
                                  eq(
                                      communityGroupPostVotes.accountId,
                                      viewerId,
                                  ),
                              ),
                          )
                    : Promise.resolve([]),
                ]);

            for (const row of reactionRows) {
                reactionCounts.set(row.postId, Number(row.value) || 0);
            }
            for (const row of commentRows) {
                commentCounts.set(row.postId, Number(row.value) || 0);
            }
            for (const row of voteRows) {
                voteCounts.set(row.postId, Number(row.value) || 0);
            }
            for (const row of myVoteRows) {
                if (row.direction === "upvote" || row.direction === "downvote") {
                    myVotes.set(row.postId, row.direction);
                }
            }
            for (const row of mine) myReactions.add(row.postId);
            for (const membership of memberships) {
                membershipByGroup.set(membership.groupId, membership);
            }
        }

        const [mediaMap, taggedUserMap] = await Promise.all([
            loadGroupPostMediaMap(pageRows.map((row) => row.post)),
            loadGroupTaggedUserMap(pageRows.map((row) => row.post)),
        ]);

        const posts = pageRows.map(({ post, author, group }) => {
            const membership = membershipByGroup.get(group.id) ?? null;
            const isActive = membership?.status === "active";
            const canManage =
                isActive &&
                MANAGER_ROLES.includes((membership?.role ?? "") as MemberRole);
            return {
                id: post.id,
                groupId: post.groupId,
                ...groupPostRichFields(post, mediaMap, taggedUserMap),
                status: post.status,
                isPinned: post.isPinned,
                author,
                group,
                reactionCount: reactionCounts.get(post.id) ?? 0,
                likedByMe: myReactions.has(post.id),
                voteCount: voteCounts.get(post.id) ?? 0,
                myVote: myVotes.get(post.id) ?? null,
                commentCount: commentCounts.get(post.id) ?? 0,
                canDelete:
                    Boolean(viewerId) &&
                    (viewerId === post.authorId || canManage),
                canEdit: Boolean(viewerId) && viewerId === post.authorId,
                myGroupStatus: membership?.status ?? null,
                myGroupRole: membership?.role ?? null,
                createdAt: post.createdAt,
                updatedAt: post.updatedAt,
            };
        });

        return {
            posts,
            hasMore,
            nextOffset: hasMore ? offset + limit : offset + posts.length,
        };
    }

    public async listPosts(
        slug: string,
        viewerId: string | undefined,
        options: { limit?: number; offset?: number } = {},
    ) {
        const group = await this.getGroupBySlug(slug);
        const membership = await this.getMembership(group.id, viewerId);
        const canView = group.privacy === "public" || membership?.status === "active";
        if (!canView) {
            throw new AppError("Join this group to view its posts.", 403);
        }

        const limit = Math.min(50, Math.max(1, Number(options.limit) || 20));
        const offset = Math.max(0, Number(options.offset) || 0);
        const manager = isManager(membership);

        const postConditions = [eq(communityGroupPosts.groupId, group.id)];
        if (!manager) {
            postConditions.push(eq(communityGroupPosts.status, "published"));
        }

        const rows = await db
            .select({
                post: communityGroupPosts,
                author: publicUserColumns,
            })
            .from(communityGroupPosts)
            .innerJoin(accounts, eq(accounts.id, communityGroupPosts.authorId))
            .where(and(...postConditions))
            .orderBy(
                desc(communityGroupPosts.isPinned),
                desc(communityGroupPosts.createdAt),
                desc(communityGroupPosts.id),
            )
            .limit(limit + 1)
            .offset(offset);

        const hasMore = rows.length > limit;
        const pageRows = rows.slice(0, limit);
        const postIds = pageRows.map((row) => row.post.id);

        const reactionCounts = new Map<string, number>();
        const commentCounts = new Map<string, number>();
        const voteCounts = new Map<string, number>();
        const myVotes = new Map<string, "upvote" | "downvote">();
        const myReactions = new Set<string>();

        if (postIds.length > 0) {
            const [reactionRows, commentRows, mine, voteRows, myVoteRows] =
                await Promise.all([
                db
                    .select({
                        postId: communityGroupPostReactions.postId,
                        value: sql<number>`count(*)::int`,
                    })
                    .from(communityGroupPostReactions)
                    .where(inArray(communityGroupPostReactions.postId, postIds))
                    .groupBy(communityGroupPostReactions.postId),
                db
                    .select({
                        postId: communityGroupPostComments.postId,
                        value: sql<number>`count(*)::int`,
                    })
                    .from(communityGroupPostComments)
                    .where(inArray(communityGroupPostComments.postId, postIds))
                    .groupBy(communityGroupPostComments.postId),
                viewerId
                    ? db
                          .select({ postId: communityGroupPostReactions.postId })
                          .from(communityGroupPostReactions)
                          .where(
                              and(
                                  inArray(
                                      communityGroupPostReactions.postId,
                                      postIds,
                                  ),
                                  eq(
                                      communityGroupPostReactions.accountId,
                                      viewerId,
                                  ),
                              ),
                          )
                    : Promise.resolve([]),
                db
                    .select({
                        postId: communityGroupPostVotes.postId,
                        value: sql<number>`coalesce(sum(
                            case when ${communityGroupPostVotes.direction} = 'upvote' then 1 else -1 end
                        ), 0)::int`,
                    })
                    .from(communityGroupPostVotes)
                    .where(
                        inArray(
                            communityGroupPostVotes.postId,
                            postIds,
                        ),
                    )
                    .groupBy(communityGroupPostVotes.postId),
                viewerId
                    ? db
                          .select({
                              postId: communityGroupPostVotes.postId,
                              direction: communityGroupPostVotes.direction,
                          })
                          .from(communityGroupPostVotes)
                          .where(
                              and(
                                  inArray(
                                      communityGroupPostVotes.postId,
                                      postIds,
                                  ),
                                  eq(
                                      communityGroupPostVotes.accountId,
                                      viewerId,
                                  ),
                              ),
                          )
                    : Promise.resolve([]),
            ]);
            for (const row of reactionRows) {
                reactionCounts.set(row.postId, Number(row.value) || 0);
            }
            for (const row of commentRows) {
                commentCounts.set(row.postId, Number(row.value) || 0);
            }
            for (const row of voteRows) {
                voteCounts.set(row.postId, Number(row.value) || 0);
            }
            for (const row of myVoteRows) {
                if (row.direction === "upvote" || row.direction === "downvote") {
                    myVotes.set(row.postId, row.direction);
                }
            }
            for (const row of mine) myReactions.add(row.postId);
        }

        const groupSummary = {
            id: group.id,
            name: group.name,
            slug: group.slug,
            coverUrl: group.coverUrl,
            privacy: group.privacy,
        };

        const [mediaMap, taggedUserMap] = await Promise.all([
            loadGroupPostMediaMap(pageRows.map((row) => row.post)),
            loadGroupTaggedUserMap(pageRows.map((row) => row.post)),
        ]);

        const posts = pageRows.map(({ post, author }) => ({
            id: post.id,
            groupId: post.groupId,
            ...groupPostRichFields(post, mediaMap, taggedUserMap),
            status: post.status,
            isPinned: post.isPinned,
            author,
            group: groupSummary,
            reactionCount: reactionCounts.get(post.id) ?? 0,
            likedByMe: myReactions.has(post.id),
            voteCount: voteCounts.get(post.id) ?? 0,
            myVote: myVotes.get(post.id) ?? null,
            commentCount: commentCounts.get(post.id) ?? 0,
            canDelete: canDeleteContent(membership, post.authorId, viewerId),
            canEdit: Boolean(viewerId) && viewerId === post.authorId,
            canPin: manager && post.status === "published",
            canApprove: manager && post.status === "pending",
            createdAt: post.createdAt,
            updatedAt: post.updatedAt,
        }));

        return {
            posts,
            hasMore,
            nextOffset: hasMore ? offset + limit : offset + posts.length,
        };
    }

    /**
     * Load a single group post for the post detail page. Mirrors listPosts
     * visibility rules: private groups require active membership and pending
     * posts are only visible to managers (or their author).
     */
    public async getPost(slug: string, postId: string, viewerId?: string) {
        const group = await this.getGroupBySlug(slug);
        const membership = await this.getMembership(group.id, viewerId);
        const isActive = membership?.status === "active";
        const canView = group.privacy === "public" || isActive;
        if (!canView) {
            throw new AppError("Join this group to view its posts.", 403);
        }

        const manager = isManager(membership);
        const [row] = await db
            .select({
                post: communityGroupPosts,
                author: publicUserColumns,
            })
            .from(communityGroupPosts)
            .innerJoin(accounts, eq(accounts.id, communityGroupPosts.authorId))
            .where(
                and(
                    eq(communityGroupPosts.id, postId),
                    eq(communityGroupPosts.groupId, group.id),
                ),
            )
            .limit(1);
        if (!row) throw new AppError("Post not found.", 404);

        const { post, author } = row;
        const isAuthor = Boolean(viewerId) && viewerId === post.authorId;
        if (post.status !== "published" && !manager && !isAuthor) {
            throw new AppError("Post not found.", 404);
        }
        const [
            [reactionRow],
            [commentRow],
            likedRow,
            mediaMap,
            taggedUserMap,
            [voteRow],
            myVoteRow,
        ] = await Promise.all([
                db
                    .select({ value: sql<number>`count(*)::int` })
                    .from(communityGroupPostReactions)
                    .where(eq(communityGroupPostReactions.postId, post.id)),
                db
                    .select({ value: sql<number>`count(*)::int` })
                    .from(communityGroupPostComments)
                    .where(eq(communityGroupPostComments.postId, post.id)),
                viewerId
                    ? db
                          .select({ id: communityGroupPostReactions.id })
                          .from(communityGroupPostReactions)
                          .where(
                              and(
                                  eq(communityGroupPostReactions.postId, post.id),
                                  eq(
                                      communityGroupPostReactions.accountId,
                                      viewerId,
                                  ),
                              ),
                          )
                          .limit(1)
                    : Promise.resolve([]),
                loadGroupPostMediaMap([post]),
                loadGroupTaggedUserMap([post]),
                db
                    .select({
                        value: sql<number>`coalesce(sum(
                            case when ${communityGroupPostVotes.direction} = 'upvote' then 1 else -1 end
                        ), 0)::int`,
                    })
                    .from(communityGroupPostVotes)
                    .where(eq(communityGroupPostVotes.postId, post.id)),
                viewerId
                    ? db
                          .select({
                              direction: communityGroupPostVotes.direction,
                          })
                          .from(communityGroupPostVotes)
                          .where(
                              and(
                                  eq(communityGroupPostVotes.postId, post.id),
                                  eq(
                                      communityGroupPostVotes.accountId,
                                      viewerId,
                                  ),
                              ),
                          )
                          .limit(1)
                    : Promise.resolve([]),
            ]);

        return {
            id: post.id,
            groupId: post.groupId,
            ...groupPostRichFields(post, mediaMap, taggedUserMap),
            status: post.status,
            isPinned: post.isPinned,
            author,
            group: {
                id: group.id,
                name: group.name,
                slug: group.slug,
                coverUrl: group.coverUrl,
                privacy: group.privacy,
            },
            reactionCount: Number(reactionRow?.value) || 0,
            likedByMe: Array.isArray(likedRow) && likedRow.length > 0,
            voteCount: Number(voteRow?.value) || 0,
            myVote:
                Array.isArray(myVoteRow) && myVoteRow[0]?.direction
                    ? myVoteRow[0].direction
                    : null,
            commentCount: Number(commentRow?.value) || 0,
            canDelete: canDeleteContent(membership, post.authorId, viewerId),
            canEdit: Boolean(viewerId) && viewerId === post.authorId,
            canPin: manager && post.status === "published",
            canApprove: manager && post.status === "pending",
            myGroupStatus: membership?.status ?? null,
            myGroupRole: membership?.role ?? null,
            createdAt: post.createdAt,
            updatedAt: post.updatedAt,
        };
    }

    public async createPost(
        slug: string,
        viewerId: string,
        input: {
            title?: string | null;
            content?: string | null;
            theme?: string | null;
            tags?: string[] | null;
            taggedUserIds?: string[] | null;
            imageUrl?: string | null;
            imageUrls?: string[] | null;
            videoUrl?: string | null;
            videoUrls?: string[] | null;
        },
    ) {
        const group = await this.getGroupBySlug(slug);
        const membership = await this.getMembership(group.id, viewerId);
        if (membership?.status !== "active") {
            throw new AppError("Join this group to create posts.", 403);
        }
        const manager = isManager(membership);
        if (!group.allowMemberPosts && !manager) {
            throw new AppError(
                "Only group admins can create posts right now.",
                403,
            );
        }
        const title = String(input.title ?? "").trim();
        const content = String(input.content ?? "").trim();
        if (title.length > MAX_GROUP_TITLE_LENGTH) {
            throw new AppError(
                `Title can be at most ${MAX_GROUP_TITLE_LENGTH} characters.`,
                400,
            );
        }
        if (content.length > MAX_GROUP_CONTENT_LENGTH) {
            throw new AppError(
                `Content can be at most ${MAX_GROUP_CONTENT_LENGTH} characters.`,
                400,
            );
        }
        const theme = resolveGroupPostTheme(input.theme);
        const tags = resolveGroupTags(input.tags);
        const taggedUserIds = await resolveGroupTaggedUserIds(
            input.taggedUserIds,
            viewerId,
        );
        const imageUrls = resolveGroupUrlList(
            input.imageUrls,
            input.imageUrl,
            MAX_GROUP_POST_IMAGES,
            "Image",
        );
        const videoUrls = resolveGroupUrlList(
            input.videoUrls,
            input.videoUrl,
            MAX_GROUP_POST_VIDEOS,
            "Video",
        );
        if (
            !title &&
            !content &&
            imageUrls.length === 0 &&
            videoUrls.length === 0
        ) {
            throw new AppError("Write something before posting.", 400);
        }
        const status =
            group.requirePostApproval && !manager ? "pending" : "published";
        const mediaRows = [
            ...imageUrls.map((url, index) => ({
                type: "image" as const,
                url,
                position: index,
            })),
            ...videoUrls.map((url, index) => ({
                type: "video" as const,
                url,
                position: imageUrls.length + index,
            })),
        ];

        const created = await db.transaction(async (tx) => {
            const [post] = await tx
                .insert(communityGroupPosts)
                .values({
                    groupId: group.id,
                    authorId: viewerId,
                    title,
                    content,
                    theme,
                    tags,
                    taggedUserIds,
                    imageUrl: imageUrls[0] ?? null,
                    videoUrl: videoUrls[0] ?? null,
                    status,
                })
                .returning();
            if (mediaRows.length > 0) {
                await tx.insert(communityGroupPostMedia).values(
                    mediaRows.map((row) => ({
                        postId: post.id,
                        type: row.type,
                        url: row.url,
                        position: row.position,
                    })),
                );
            }
            return post;
        });

        const [author, mediaMap, taggedUserMap] = await Promise.all([
            db
                .select(publicUserColumns)
                .from(accounts)
                .where(eq(accounts.id, viewerId))
                .limit(1)
                .then((rows) => rows[0] ?? null),
            loadGroupPostMediaMap([created]),
            loadGroupTaggedUserMap([created]),
        ]);

        if (status === "pending" && group.ownerId !== viewerId) {
            await notificationService.create({
                recipientId: group.ownerId,
                actorId: viewerId,
                type: "group_post_pending",
                groupId: group.id,
            });
        }

        return {
            id: created.id,
            groupId: created.groupId,
            ...groupPostRichFields(created, mediaMap, taggedUserMap),
            status: created.status,
            isPinned: created.isPinned,
            author,
            group: {
                id: group.id,
                name: group.name,
                slug: group.slug,
                coverUrl: group.coverUrl,
                privacy: group.privacy,
            },
            reactionCount: 0,
            likedByMe: false,
            voteCount: 0,
            myVote: null,
            commentCount: 0,
            canDelete: true,
            canEdit: true,
            canPin: false,
            canApprove: false,
            createdAt: created.createdAt,
            updatedAt: created.updatedAt,
        };
    }

    public async updatePost(
        slug: string,
        postId: string,
        viewerId: string,
        input: {
            title?: string | null;
            content?: string | null;
            theme?: string | null;
            tags?: string[] | null;
            taggedUserIds?: string[] | null;
            imageUrl?: string | null;
            imageUrls?: string[] | null;
            videoUrl?: string | null;
            videoUrls?: string[] | null;
        },
    ) {
        const group = await this.getGroupBySlug(slug);
        const membership = await this.getMembership(group.id, viewerId);
        if (membership?.status !== "active") {
            throw new AppError("Join this group to edit posts.", 403);
        }
        const [post] = await db
            .select()
            .from(communityGroupPosts)
            .where(
                and(
                    eq(communityGroupPosts.id, postId),
                    eq(communityGroupPosts.groupId, group.id),
                ),
            )
            .limit(1);
        if (!post) throw new AppError("Post not found.", 404);
        if (post.authorId !== viewerId) {
            throw new AppError("You can edit only your own posts.", 403);
        }

        const title =
            input.title !== undefined
                ? String(input.title ?? "").trim()
                : (post.title ?? "");
        const content =
            input.content !== undefined
                ? String(input.content ?? "").trim()
                : post.content;
        if (title.length > MAX_GROUP_TITLE_LENGTH) {
            throw new AppError(
                `Title can be at most ${MAX_GROUP_TITLE_LENGTH} characters.`,
                400,
            );
        }
        if (content.length > MAX_GROUP_CONTENT_LENGTH) {
            throw new AppError(
                `Content can be at most ${MAX_GROUP_CONTENT_LENGTH} characters.`,
                400,
            );
        }
        const theme =
            input.theme !== undefined
                ? resolveGroupPostTheme(input.theme)
                : (post.theme ?? "default");
        const tags =
            input.tags !== undefined
                ? resolveGroupTags(input.tags)
                : Array.isArray(post.tags)
                  ? post.tags
                  : [];
        const taggedUserIds =
            input.taggedUserIds !== undefined
                ? await resolveGroupTaggedUserIds(input.taggedUserIds, viewerId)
                : Array.isArray(post.taggedUserIds)
                  ? post.taggedUserIds
                  : [];

        const existingMedia = await db
            .select({
                type: communityGroupPostMedia.type,
                url: communityGroupPostMedia.url,
            })
            .from(communityGroupPostMedia)
            .where(eq(communityGroupPostMedia.postId, post.id))
            .orderBy(
                asc(communityGroupPostMedia.position),
                asc(communityGroupPostMedia.createdAt),
                asc(communityGroupPostMedia.id),
            );
        let currentImages = existingMedia
            .filter((row) => row.type === "image")
            .map((row) => row.url);
        let currentVideos = existingMedia
            .filter((row) => row.type === "video")
            .map((row) => row.url);
        if (currentImages.length === 0 && post.imageUrl) {
            currentImages = [post.imageUrl];
        }
        if (currentVideos.length === 0 && post.videoUrl) {
            currentVideos = [post.videoUrl];
        }

        const touchesImages =
            input.imageUrls !== undefined || input.imageUrl !== undefined;
        const touchesVideos =
            input.videoUrls !== undefined || input.videoUrl !== undefined;
        const imageUrls = touchesImages
            ? resolveGroupUrlList(
                  input.imageUrls,
                  input.imageUrl,
                  MAX_GROUP_POST_IMAGES,
                  "Image",
              )
            : currentImages;
        const videoUrls = touchesVideos
            ? resolveGroupUrlList(
                  input.videoUrls,
                  input.videoUrl,
                  MAX_GROUP_POST_VIDEOS,
                  "Video",
              )
            : currentVideos;

        if (
            !title &&
            !content &&
            imageUrls.length === 0 &&
            videoUrls.length === 0
        ) {
            throw new AppError("Write something before posting.", 400);
        }

        const mediaRows = [
            ...imageUrls.map((url, index) => ({
                type: "image" as const,
                url,
                position: index,
            })),
            ...videoUrls.map((url, index) => ({
                type: "video" as const,
                url,
                position: imageUrls.length + index,
            })),
        ];

        const manager = isManager(membership);
        const needsApproval =
            group.requirePostApproval && !manager && post.status !== "pending";
        const nextStatus = needsApproval ? "pending" : post.status;

        await db.transaction(async (tx) => {
            await tx
                .update(communityGroupPosts)
                .set({
                    title,
                    content,
                    theme,
                    tags,
                    taggedUserIds,
                    imageUrl: imageUrls[0] ?? null,
                    videoUrl: videoUrls[0] ?? null,
                    status: nextStatus,
                    ...(needsApproval ? { isPinned: false } : {}),
                    updatedAt: new Date(),
                })
                .where(eq(communityGroupPosts.id, post.id));

            if (touchesImages || touchesVideos) {
                await tx
                    .delete(communityGroupPostMedia)
                    .where(eq(communityGroupPostMedia.postId, post.id));
                if (mediaRows.length > 0) {
                    await tx.insert(communityGroupPostMedia).values(
                        mediaRows.map((row) => ({
                            postId: post.id,
                            type: row.type,
                            url: row.url,
                            position: row.position,
                        })),
                    );
                }
            }
        });

        if (needsApproval && group.ownerId !== viewerId) {
            await notificationService.create({
                recipientId: group.ownerId,
                actorId: viewerId,
                type: "group_post_pending",
                groupId: group.id,
            });
        }

        return this.getPost(slug, postId, viewerId);
    }

    private async requireManagedPost(
        slug: string,
        postId: string,
        viewerId: string,
    ) {
        const group = await this.getGroupBySlug(slug);
        const membership = await this.getMembership(group.id, viewerId);
        if (!isManager(membership)) {
            throw new AppError("Only group admins can manage posts.", 403);
        }
        const [post] = await db
            .select()
            .from(communityGroupPosts)
            .where(
                and(
                    eq(communityGroupPosts.id, postId),
                    eq(communityGroupPosts.groupId, group.id),
                ),
            )
            .limit(1);
        if (!post) throw new AppError("Post not found.", 404);
        return { group, post };
    }

    public async approvePost(slug: string, postId: string, viewerId: string) {
        const { group, post } = await this.requireManagedPost(
            slug,
            postId,
            viewerId,
        );
        if (post.status !== "pending") {
            throw new AppError("This post is not awaiting approval.", 400);
        }
        await db
            .update(communityGroupPosts)
            .set({ status: "published", updatedAt: new Date() })
            .where(eq(communityGroupPosts.id, post.id));
        await notificationService.create({
            recipientId: post.authorId,
            actorId: viewerId,
            type: "group_post_approved",
            groupId: group.id,
        });
        return { approved: true };
    }

    public async rejectPost(slug: string, postId: string, viewerId: string) {
        const { post } = await this.requireManagedPost(slug, postId, viewerId);
        if (post.status !== "pending") {
            throw new AppError("Only pending posts can be rejected.", 400);
        }
        await db
            .delete(communityGroupPosts)
            .where(eq(communityGroupPosts.id, post.id));
        return { deleted: true };
    }

    public async pinPost(
        slug: string,
        postId: string,
        viewerId: string,
        pinned: boolean,
    ) {
        const { post } = await this.requireManagedPost(slug, postId, viewerId);
        if (post.status !== "published") {
            throw new AppError("Only published posts can be pinned.", 400);
        }
        await db
            .update(communityGroupPosts)
            .set({ isPinned: pinned, updatedAt: new Date() })
            .where(eq(communityGroupPosts.id, post.id));
        return { isPinned: pinned };
    }

    public async deletePost(slug: string, postId: string, viewerId: string) {
        const group = await this.getGroupBySlug(slug);
        const membership = await this.getMembership(group.id, viewerId);
        const [post] = await db
            .select()
            .from(communityGroupPosts)
            .where(
                and(
                    eq(communityGroupPosts.id, postId),
                    eq(communityGroupPosts.groupId, group.id),
                ),
            )
            .limit(1);
        if (!post) throw new AppError("Post not found.", 404);
        if (!canDeleteContent(membership, post.authorId, viewerId)) {
            throw new AppError("You can't delete this post.", 403);
        }
        await db
            .delete(communityGroupPosts)
            .where(eq(communityGroupPosts.id, post.id));
        return { deleted: true };
    }

    public async toggleReaction(slug: string, postId: string, viewerId: string) {
        const group = await this.getGroupBySlug(slug);
        const membership = await this.getMembership(group.id, viewerId);
        if (membership?.status !== "active") {
            throw new AppError("Join this group to react to posts.", 403);
        }
        const [post] = await db
            .select({ id: communityGroupPosts.id })
            .from(communityGroupPosts)
            .where(
                and(
                    eq(communityGroupPosts.id, postId),
                    eq(communityGroupPosts.groupId, group.id),
                    eq(communityGroupPosts.status, "published"),
                ),
            )
            .limit(1);
        if (!post) throw new AppError("Post not found.", 404);

        const [existing] = await db
            .select({ id: communityGroupPostReactions.id })
            .from(communityGroupPostReactions)
            .where(
                and(
                    eq(communityGroupPostReactions.postId, postId),
                    eq(communityGroupPostReactions.accountId, viewerId),
                ),
            )
            .limit(1);

        let liked: boolean;
        if (existing) {
            await db
                .delete(communityGroupPostReactions)
                .where(eq(communityGroupPostReactions.id, existing.id));
            liked = false;
        } else {
            await db
                .insert(communityGroupPostReactions)
                .values({ postId, accountId: viewerId })
                .onConflictDoNothing();
            liked = true;
        }

        const [countRow] = await db
            .select({ value: sql<number>`count(*)::int` })
            .from(communityGroupPostReactions)
            .where(eq(communityGroupPostReactions.postId, postId));

        return { liked, reactionCount: Number(countRow?.value) || 0 };
    }

    public async votePost(
        slug: string,
        postId: string,
        viewerId: string,
        direction: "upvote" | "downvote",
    ) {
        const group = await this.getGroupBySlug(slug);
        const membership = await this.getMembership(group.id, viewerId);
        if (membership?.status !== "active") {
            throw new AppError("Join this group to vote on posts.", 403);
        }
        const [post] = await db
            .select({
                id: communityGroupPosts.id,
                authorId: communityGroupPosts.authorId,
            })
            .from(communityGroupPosts)
            .where(
                and(
                    eq(communityGroupPosts.id, postId),
                    eq(communityGroupPosts.groupId, group.id),
                    eq(communityGroupPosts.status, "published"),
                    notBlockedWith(viewerId, communityGroupPosts.authorId),
                ),
            )
            .limit(1);
        if (!post) throw new AppError("Post not found.", 404);

        const result = await db.transaction(async (tx) => {
            const [existing] = await tx
                .select({ direction: communityGroupPostVotes.direction })
                .from(communityGroupPostVotes)
                .where(
                    and(
                        eq(communityGroupPostVotes.postId, postId),
                        eq(communityGroupPostVotes.accountId, viewerId),
                    ),
                )
                .limit(1);

            let myVote: "upvote" | "downvote" | null;
            if (existing?.direction === direction) {
                await tx
                    .delete(communityGroupPostVotes)
                    .where(
                        and(
                            eq(communityGroupPostVotes.postId, postId),
                            eq(communityGroupPostVotes.accountId, viewerId),
                            eq(communityGroupPostVotes.direction, direction),
                        ),
                    );
                myVote = null;
            } else {
                await tx
                    .insert(communityGroupPostVotes)
                    .values({
                        postId,
                        accountId: viewerId,
                        direction,
                    })
                    .onConflictDoUpdate({
                        target: [
                            communityGroupPostVotes.postId,
                            communityGroupPostVotes.accountId,
                        ],
                        set: { direction, updatedAt: new Date() },
                    });
                myVote = direction;
            }

            const [totals] = await tx
                .select({
                    voteCount: sql<number>`coalesce(sum(
                        case when ${communityGroupPostVotes.direction} = 'upvote' then 1 else -1 end
                    ), 0)::int`,
                })
                .from(communityGroupPostVotes)
                .where(eq(communityGroupPostVotes.postId, postId));

            return { myVote, voteCount: Number(totals?.voteCount) || 0 };
        });

        return result;
    }

    private async requireVisiblePost(
        slug: string,
        postId: string,
        viewerId?: string,
    ) {
        const group = await this.getGroupBySlug(slug);
        const membership = await this.getMembership(group.id, viewerId);
        const canView = group.privacy === "public" || membership?.status === "active";
        if (!canView) {
            throw new AppError("Join this group to view its posts.", 403);
        }
        const [post] = await db
            .select({
                id: communityGroupPosts.id,
                authorId: communityGroupPosts.authorId,
                status: communityGroupPosts.status,
            })
            .from(communityGroupPosts)
            .where(
                and(
                    eq(communityGroupPosts.id, postId),
                    eq(communityGroupPosts.groupId, group.id),
                ),
            )
            .limit(1);
        if (!post) throw new AppError("Post not found.", 404);
        if (post.status !== "published") {
            const isAuthor = Boolean(viewerId) && viewerId === post.authorId;
            if (!isManager(membership) && !isAuthor) {
                throw new AppError("Post not found.", 404);
            }
        }
        return { group, membership, post };
    }

    public async listComments(slug: string, postId: string, viewerId?: string) {
        const { membership } = await this.requireVisiblePost(
            slug,
            postId,
            viewerId,
        );

        const likeCountSql = sql<number>`(
            select count(*)::int from "community_group_comment_reactions" cgcr
            where cgcr."comment_id" = ${communityGroupPostComments.id}
        )`;
        const likedByMeSql = viewerId
            ? sql<boolean>`exists (
                  select 1 from "community_group_comment_reactions" cgcr
                  where cgcr."comment_id" = ${communityGroupPostComments.id}
                    and cgcr."account_id" = ${viewerId}
              )`
            : sql<boolean>`false`;

        const rows = await db
            .select({
                comment: communityGroupPostComments,
                author: publicUserColumns,
                likeCount: likeCountSql,
                likedByMe: likedByMeSql,
            })
            .from(communityGroupPostComments)
            .innerJoin(
                accounts,
                eq(accounts.id, communityGroupPostComments.authorId),
            )
            .where(eq(communityGroupPostComments.postId, postId))
            .orderBy(
                asc(communityGroupPostComments.createdAt),
                asc(communityGroupPostComments.id),
            )
            .limit(1000);

        const nodes = new Map<
            string,
            {
                id: string;
                postId: string;
                parentId: string | null;
                content: string;
                author: (typeof rows)[number]["author"];
                canDelete: boolean;
                canEdit: boolean;
                likeCount: number;
                likedByMe: boolean;
                replyCount: number;
                replies: any[];
                createdAt: Date;
                updatedAt: Date;
            }
        >();
        const roots: any[] = [];

        for (const { comment, author, likeCount, likedByMe } of rows) {
            nodes.set(comment.id, {
                id: comment.id,
                postId: comment.postId,
                parentId: comment.parentId,
                content: comment.content,
                author,
                canDelete: canDeleteContent(
                    membership,
                    comment.authorId,
                    viewerId,
                ),
                canEdit: Boolean(viewerId) && viewerId === comment.authorId,
                likeCount: Number(likeCount) || 0,
                likedByMe: likedByMe === true,
                replyCount: 0,
                replies: [],
                createdAt: comment.createdAt,
                updatedAt: comment.updatedAt,
            });
        }

        for (const { comment } of rows) {
            const node = nodes.get(comment.id)!;
            const parent = node.parentId ? nodes.get(node.parentId) : null;
            if (parent) parent.replies.push(node);
            else roots.push(node);
        }
        for (const node of nodes.values()) {
            node.replyCount = node.replies.length;
        }

        return { comments: roots };
    }

    public async createComment(
        slug: string,
        postId: string,
        viewerId: string,
        input: { content: string; parentId?: string | null },
    ) {
        const group = await this.getGroupBySlug(slug);
        const membership = await this.getMembership(group.id, viewerId);
        if (membership?.status !== "active") {
            throw new AppError("Join this group to comment on posts.", 403);
        }
        const [post] = await db
            .select({ id: communityGroupPosts.id })
            .from(communityGroupPosts)
            .where(
                and(
                    eq(communityGroupPosts.id, postId),
                    eq(communityGroupPosts.groupId, group.id),
                    eq(communityGroupPosts.status, "published"),
                ),
            )
            .limit(1);
        if (!post) throw new AppError("Post not found.", 404);

        const content = input.content.trim();
        if (!content) throw new AppError("Write a comment first.", 400);

        const parentId = input.parentId ?? null;
        if (parentId) {
            const [parent] = await db
                .select({ id: communityGroupPostComments.id })
                .from(communityGroupPostComments)
                .where(
                    and(
                        eq(communityGroupPostComments.id, parentId),
                        eq(communityGroupPostComments.postId, postId),
                    ),
                )
                .limit(1);
            if (!parent) {
                throw new AppError("Parent comment not found.", 404);
            }
        }

        const [created] = await db
            .insert(communityGroupPostComments)
            .values({ postId, authorId: viewerId, parentId, content })
            .returning();
        const [author] = await db
            .select(publicUserColumns)
            .from(accounts)
            .where(eq(accounts.id, viewerId))
            .limit(1);

        return {
            id: created.id,
            postId: created.postId,
            parentId: created.parentId,
            content: created.content,
            author: author ?? null,
            canDelete: true,
            canEdit: true,
            likeCount: 0,
            likedByMe: false,
            replyCount: 0,
            replies: [],
            createdAt: created.createdAt,
            updatedAt: created.updatedAt,
        };
    }

    public async updateComment(
        slug: string,
        postId: string,
        commentId: string,
        viewerId: string,
        input: { content: string },
    ) {
        const group = await this.getGroupBySlug(slug);
        const [post] = await db
            .select({ id: communityGroupPosts.id })
            .from(communityGroupPosts)
            .where(
                and(
                    eq(communityGroupPosts.id, postId),
                    eq(communityGroupPosts.groupId, group.id),
                ),
            )
            .limit(1);
        if (!post) throw new AppError("Post not found.", 404);

        const [comment] = await db
            .select()
            .from(communityGroupPostComments)
            .where(
                and(
                    eq(communityGroupPostComments.id, commentId),
                    eq(communityGroupPostComments.postId, postId),
                ),
            )
            .limit(1);
        if (!comment) throw new AppError("Comment not found.", 404);
        if (comment.authorId !== viewerId) {
            throw new AppError("You can only edit your own comments.", 403);
        }
        const content = input.content.trim();
        if (!content) throw new AppError("Comment cannot be empty.", 400);

        const [updated] = await db
            .update(communityGroupPostComments)
            .set({ content, updatedAt: new Date() })
            .where(eq(communityGroupPostComments.id, comment.id))
            .returning();

        return {
            id: updated.id,
            postId: updated.postId,
            content: updated.content,
            updatedAt: updated.updatedAt,
        };
    }

    public async toggleCommentReaction(
        slug: string,
        postId: string,
        commentId: string,
        viewerId: string,
    ) {
        const group = await this.getGroupBySlug(slug);
        const membership = await this.getMembership(group.id, viewerId);
        if (membership?.status !== "active") {
            throw new AppError("Join this group to react to comments.", 403);
        }
        const [post] = await db
            .select({ id: communityGroupPosts.id })
            .from(communityGroupPosts)
            .where(
                and(
                    eq(communityGroupPosts.id, postId),
                    eq(communityGroupPosts.groupId, group.id),
                ),
            )
            .limit(1);
        if (!post) throw new AppError("Post not found.", 404);

        const [comment] = await db
            .select({ id: communityGroupPostComments.id })
            .from(communityGroupPostComments)
            .where(
                and(
                    eq(communityGroupPostComments.id, commentId),
                    eq(communityGroupPostComments.postId, postId),
                ),
            )
            .limit(1);
        if (!comment) throw new AppError("Comment not found.", 404);

        const [existing] = await db
            .select({ id: communityGroupCommentReactions.id })
            .from(communityGroupCommentReactions)
            .where(
                and(
                    eq(communityGroupCommentReactions.commentId, commentId),
                    eq(communityGroupCommentReactions.accountId, viewerId),
                ),
            )
            .limit(1);

        let liked: boolean;
        if (existing) {
            await db
                .delete(communityGroupCommentReactions)
                .where(eq(communityGroupCommentReactions.id, existing.id));
            liked = false;
        } else {
            await db
                .insert(communityGroupCommentReactions)
                .values({ commentId, accountId: viewerId })
                .onConflictDoNothing();
            liked = true;
        }

        const [countRow] = await db
            .select({ value: sql<number>`count(*)::int` })
            .from(communityGroupCommentReactions)
            .where(eq(communityGroupCommentReactions.commentId, commentId));

        return { liked, likeCount: Number(countRow?.value) || 0 };
    }

    public async deleteComment(
        slug: string,
        postId: string,
        commentId: string,
        viewerId: string,
    ) {
        const group = await this.getGroupBySlug(slug);
        const membership = await this.getMembership(group.id, viewerId);
        const [post] = await db
            .select({ id: communityGroupPosts.id })
            .from(communityGroupPosts)
            .where(
                and(
                    eq(communityGroupPosts.id, postId),
                    eq(communityGroupPosts.groupId, group.id),
                ),
            )
            .limit(1);
        if (!post) throw new AppError("Post not found.", 404);

        const [comment] = await db
            .select()
            .from(communityGroupPostComments)
            .where(
                and(
                    eq(communityGroupPostComments.id, commentId),
                    eq(communityGroupPostComments.postId, postId),
                ),
            )
            .limit(1);
        if (!comment) throw new AppError("Comment not found.", 404);
        if (!canDeleteContent(membership, comment.authorId, viewerId)) {
            throw new AppError("You can't delete this comment.", 403);
        }
        await db
            .delete(communityGroupPostComments)
            .where(eq(communityGroupPostComments.id, comment.id));
        return { deleted: true };
    }
}

export default new GroupsService();

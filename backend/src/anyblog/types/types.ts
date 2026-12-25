// Copyright 2026 Foysal Alam Rohan
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at

//     http://www.apache.org/licenses/LICENSE-2.0

// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.

import type { z } from "zod";
import type {
    CreatePostInput as CreatePostInputSchema,
    SignupInput as SignupInputSchema,
    UpdatePostInput as UpdatePostInputSchema,
    UpdateProfileInput as UpdateProfileInputSchema,
} from "../schemas/api.schemas.ts";

/* =========================================================================
 * Auth — signup
 * ========================================================================= */

export type SignupInput = z.infer<typeof SignupInputSchema>;

/* =========================================================================
 * Profile — update
 * ========================================================================= */

export type UpdateProfileInput = z.infer<typeof UpdateProfileInputSchema>;

/* =========================================================================
 * Posts
 * ========================================================================= */

export type CreatePostInput = z.infer<typeof CreatePostInputSchema>;

export type UpdatePostInput = z.infer<typeof UpdatePostInputSchema>;

/* =========================================================================
 * Express augmentation — attach verified identity to req
 * ========================================================================= */

export interface SessionAccount {
    id: string;
    email: string;
    username: string;
    displayName: string | null;
    avatarUrl: string | null;
    coverUrl: string | null;
    bio: string | null;
    currentCity: string | null;
    hometown: string | null;
    workplace: string | null;
    education: string | null;
    relationshipStatus: string | null;
    birthday: string | null;
    gender: string | null;
    languages: string | null;
    interests: string | null;
    showPersonalDetailsOnProfile: boolean;
    phoneNumber: string | null;
    showPhoneOnProfile: boolean;
    websiteUrl: string | null;
    twitterUrl: string | null;
    facebookUrl: string | null;
    githubUrl: string | null;
    linkedinUrl: string | null;
    bloodGroup: string | null;
    emailVerified: boolean;
}

declare global {
    namespace Express {
        interface Request {
            account?: SessionAccount;
            sessionId?: string;
        }
    }
}

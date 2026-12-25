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

/**
 * Usernames keep the casing the user typed, except the first character is
 * always lowercase (e.g. "JohnDoe" -> "johnDoe"). The first character may
 * also be a digit or underscore, which are left as-is.
 */
export const normalizeUsername = (value: string): string => {
    const trimmed = value.trim();
    if (!trimmed) return trimmed;
    return trimmed.charAt(0).toLowerCase() + trimmed.slice(1);
};

// First char must be lowercase/digit/underscore; the rest may be mixed case.
export const USERNAME_RE = /^[a-z0-9_][a-zA-Z0-9_]{2,29}$/;

export const USERNAME_ERROR_MESSAGE =
    "username must be 3-30 chars: letters, numbers, underscore.";

// Names (and any username containing these fragments) that are not allowed.
const RESERVED_USERNAME_FRAGMENTS = ["aimoon", "maliha"];

export const RESERVED_USERNAME_MESSAGE = "We reject your name.";

export const isReservedUsername = (value: string): boolean => {
    const compact = value.toLowerCase().replace(/[^a-z0-9]/g, "");
    return RESERVED_USERNAME_FRAGMENTS.some((fragment) =>
        compact.includes(fragment),
    );
};

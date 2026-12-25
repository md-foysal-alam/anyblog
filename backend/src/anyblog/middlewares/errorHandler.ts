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

import type { ErrorRequestHandler } from "express";

import { logger } from "../utils/logger.ts";

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    const isFileTooLarge = err?.code === "LIMIT_FILE_SIZE";
    const isMulterError = err?.name === "MulterError";
    const isInvalidUuid = err?.code === "22P02";
    const isUniqueViolation = err?.code === "23505";
    const isJsonSyntaxError =
        err instanceof SyntaxError &&
        Number((err as SyntaxError & { status?: number })?.status) === 400;

    const statusCode = isFileTooLarge
        ? 413
        : isMulterError || isInvalidUuid || isJsonSyntaxError
          ? 400
          : isUniqueViolation
            ? 409
            : Number(err?.statusCode) || Number(err?.status) || 500;

    if (statusCode >= 500) {
        logger.error({ err }, "Unhandled request error");
    }

    let message: string;
    if (isFileTooLarge) {
        message = "Uploaded file exceeds the size limit.";
    } else if (isMulterError) {
        message = "Invalid uploaded file.";
    } else if (isInvalidUuid) {
        message = "Invalid identifier.";
    } else if (isUniqueViolation) {
        message = "Resource already exists.";
    } else if (isJsonSyntaxError) {
        message = "Invalid JSON request body.";
    } else if (statusCode >= 500) {
        message = "Internal server error";
    } else {
        message = err?.message || "Internal server error";
    }

    res.status(statusCode).json({ success: false, message });
};

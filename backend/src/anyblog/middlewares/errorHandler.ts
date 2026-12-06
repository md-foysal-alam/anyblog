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

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    const isFileTooLarge = err?.code === "LIMIT_FILE_SIZE";
    const isMulterError = err?.name === "MulterError";
    const statusCode = isFileTooLarge
        ? 413
        : isMulterError
          ? 400
          : Number(err?.statusCode) || Number(err?.status) || 500;

    if (statusCode >= 500) console.error("Error:", err);

    res.status(statusCode).json({
        success: false,
        message: isFileTooLarge
            ? "Uploaded file exceeds the size limit."
            : isMulterError
              ? "Invalid uploaded file."
              : err?.message || "Internal server error",
    });
};

export const notFound = (req: any, res: any) => {
    res.status(404).json({
        success: false,
        message: `Route ${req.method} ${req.originalUrl} not found`,
    });
};

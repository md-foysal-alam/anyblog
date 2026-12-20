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

import type { NextFunction, Request, Response } from "express";
import { ZodError, type ZodType } from "zod";

import AppError from "../utils/appError.ts";

type RequestSchemas = {
    body?: ZodType;
    params?: ZodType;
    query?: ZodType;
};

const formatValidationError = (error: ZodError): string => {
    const issue = error.issues[0];
    if (!issue) return "Invalid request.";
    const path = issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
    return `${path}${issue.message}`;
};

const validate =
    (schemas: RequestSchemas) =>
    (req: Request, _res: Response, next: NextFunction) => {
        try {
            if (schemas.params) {
                req.params = schemas.params.parse(
                    req.params,
                ) as typeof req.params;
            }
            if (schemas.query) {
                Object.defineProperty(req, "query", {
                    value: schemas.query.parse(req.query ?? {}),
                    writable: true,
                    configurable: true,
                    enumerable: true,
                });
            }
            if (schemas.body) {
                req.body = schemas.body.parse(req.body ?? {});
            }
            next();
        } catch (error) {
            if (error instanceof ZodError) {
                next(new AppError(formatValidationError(error), 400));
                return;
            }
            next(error);
        }
    };

export default validate;

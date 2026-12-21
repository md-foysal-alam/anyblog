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

import { Router } from "express";
import { Scalar } from "@scalar/express-api-reference";

import { openApiDocument } from "./openapi.ts";

const router = Router();

router.get("/openapi.json", (_req, res) => {
    return res.status(200).json(openApiDocument);
});

router.get(
    "/",
    Scalar({
        url: "/anyblog/docs/openapi.json",
        pageTitle: "AnyBlog API Reference",
    }),
);

export default router;

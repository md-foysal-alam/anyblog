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

// @ts-ignore Multer's type declarations are not installed in this project.
import multer from "multer";
import appError from "./appError.ts";

const storage = multer.memoryStorage();

const fileFilter = (_req: any, file: any, cb: any) => {
    if (file.mimetype.startsWith("image/")) {
        cb(null, true);
    } else {
        cb(new appError("Only image files are allowed.", 400), false);
    }
};

export const upload = multer({
    storage,
    fileFilter,
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
});

const videoFileFilter = (_req: any, file: any, cb: any) => {
    if (file.mimetype.startsWith("video/")) {
        cb(null, true);
    } else {
        cb(new appError("Only video files are allowed.", 400), false);
    }
};

export const uploadVideo = multer({
    storage,
    fileFilter: videoFileFilter,
    limits: { fileSize: 100 * 1024 * 1024 }, // 100MB limit
});

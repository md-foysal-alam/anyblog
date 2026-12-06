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

import { v2 as cloudinary } from "cloudinary";
import "dotenv/config";

type CloudinaryResourceType = "image" | "video";

cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
});

export const uploadToCloudinary = (
    fileBuffer: Buffer,
    resourceType: CloudinaryResourceType = "image",
): Promise<string> => {
    return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
            { folder: "anyblog", resource_type: resourceType },
            (error, result) => {
                if (error) {
                    console.error("Cloudinary upload error:", error);
                    reject(
                        new Error(
                            `Failed to upload ${resourceType} to Cloudinary`,
                        ),
                    );
                    return;
                }

                if (!result?.secure_url) {
                    reject(
                        new Error(
                            `Cloudinary did not return a ${resourceType} URL`,
                        ),
                    );
                    return;
                }

                resolve(result.secure_url);
            },
        );
        uploadStream.end(fileBuffer);
    });
};

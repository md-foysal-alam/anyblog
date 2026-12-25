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

import { logger } from "./logger.ts";

type CloudinaryResourceType = "image" | "video";
type CloudinaryUploadKind = CloudinaryResourceType | "audio";

cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Params the browser sends straight to Cloudinary's upload API.
export const createUploadSignature = (
    folder = "anyblog",
    resourceType: CloudinaryUploadKind = "image",
) => {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;

    if (!cloudName || !apiKey || !apiSecret) {
        throw new Error("Cloudinary is not configured.");
    }

    const timestamp = Math.round(Date.now() / 1000);
    const params = resourceType === "video"
        ? {
              folder,
              timestamp,
              eager: "c_limit,w_1280,q_auto,f_mp4,vc_h264",
              eager_async: true,
          }
        : { folder, timestamp };
    const signature = cloudinary.utils.api_sign_request(params, apiSecret);

    return { cloudName, apiKey, ...params, signature };
};

const CLOUDINARY_ASSET_PATTERN =
    /^https?:\/\/res\.cloudinary\.com\/([^/]+)\/(image|video)\/upload\/(?:v\d+\/)?(.+)$/;

export const resolveCloudinaryAsset = (
    url: string,
    ownerId: string,
): { publicId: string; resourceType: CloudinaryResourceType } | null => {
    const [cleanUrl] = String(url ?? "")
        .trim()
        .split(/[?#]/);
    const match = CLOUDINARY_ASSET_PATTERN.exec(cleanUrl);
    if (!match) return null;

    const [, cloudName, resourceType, rawPath] = match;
    if (cloudName !== process.env.CLOUDINARY_CLOUD_NAME) return null;

    const publicId = rawPath.replace(/\.[^./]+$/, "");
    if (!publicId.startsWith("anyblog/")) return null;
    if (!publicId.startsWith(`anyblog/${ownerId}/`)) return null;

    return {
        publicId,
        resourceType: resourceType as CloudinaryResourceType,
    };
};

// Best effort: a failed destroy must never break the request that removed the media.
export const deleteCloudinaryAsset = async (
    url: string,
    ownerId: string,
): Promise<boolean> => {
    const asset = resolveCloudinaryAsset(url, ownerId);
    if (!asset) return false;

    try {
        const result = await cloudinary.uploader.destroy(asset.publicId, {
            resource_type: asset.resourceType,
            invalidate: true,
        });
        if (result.result === "ok" || result.result === "not found") {
            return true;
        }
        logger.error(
            { publicId: asset.publicId, result: result.result },
            "Cloudinary delete failed",
        );
    } catch (error) {
        logger.error({ err: error }, "Cloudinary delete error");
    }

    return false;
};

export const uploadToCloudinary = (
    fileBuffer: Buffer,
    resourceType: CloudinaryResourceType = "image",
    folder = "anyblog",
): Promise<string> => {
    return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
            { folder, resource_type: resourceType },
            (error, result) => {
                if (error) {
                    logger.error({ err: error }, "Cloudinary upload error");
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

import { apiRequest } from "./api";

export interface AuthContext {
  token?: string | null;
  tenantId?: string | null;
}

export type UploadCategory =
  | "FEED_IMAGE"
  | "FEED_VIDEO"
  | "COMPLAINT_ATTACHMENT"
  | "WORK_ORDER_EVIDENCE"
  | "DOCUMENT"
  | "PROFILE_AVATAR"
  | "EMPLOYEE_DOCUMENT"
  | "VENDOR_DOCUMENT"
  | "ORG_KYC_DOCUMENT"
  | "ORG_BRANDING";

export interface UploadResult {
  objectKey: string;
  mediaAttachmentId?: string;
}

interface PresignResponse {
  uploadToken: string;
  objectKey: string;
  presignedUrl: string;
  expiresAt: string;
}

const ALLOWED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_VIDEO_TYPES = new Set(["video/mp4", "video/quicktime"]);
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024; // matches FEED_IMAGE cap
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // matches property default maxVideoMb

export function isAllowedImage(file: File): boolean {
  return ALLOWED_IMAGE_TYPES.has(file.type);
}

export function isAllowedVideo(file: File): boolean {
  return ALLOWED_VIDEO_TYPES.has(file.type);
}

export function isVideoKey(objectKey: string): boolean {
  return /\.(mp4|mov)$/i.test(objectKey) || objectKey.includes("/feed_video/");
}

/**
 * PUT the file directly to object storage using the presigned URL.
 * Uses XHR so real upload progress is available.
 */
function putToStorage(
  url: string,
  file: File,
  mimeType: string,
  onProgress?: (pct: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", mimeType);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(`Storage upload failed (${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error("Network error during upload"));
    xhr.onabort = () => reject(new Error("Upload cancelled"));
    xhr.send(file);
  });
}

/**
 * Full upload pipeline: presign -> PUT to S3/MinIO -> server-side confirm.
 * Returns the confirmed object key to attach to a record.
 */
export async function uploadMedia(
  file: File,
  auth: AuthContext,
  opts: {
    category?: UploadCategory;
    propertyId?: string;
    entityType?: string;
    entityId?: string;
    onProgress?: (pct: number) => void;
  } = {}
): Promise<UploadResult> {
  const category = opts.category ?? "FEED_IMAGE";

  const presign = await apiRequest<PresignResponse>("/storage/presign", {
    method: "POST",
    token: auth.token,
    tenantId: auth.tenantId,
    body: {
      category,
      fileName: file.name,
      mimeType: file.type || "application/octet-stream",
      sizeBytes: file.size,
      propertyId: opts.propertyId,
    },
  });

  await putToStorage(presign.presignedUrl, file, file.type || "application/octet-stream", opts.onProgress);

  const confirmed = await apiRequest<{ id: string; originalKey: string }>("/storage/confirm", {
    method: "POST",
    token: auth.token,
    tenantId: auth.tenantId,
    body: {
      objectKey: presign.objectKey,
      entityType: opts.entityType ?? "pending",
      ...(opts.entityId ? { entityId: opts.entityId } : {}),
    },
  });

  return { objectKey: presign.objectKey, mediaAttachmentId: confirmed.id };
}

// Short-lived signed URL cache — avoids re-fetching for every render.
const urlCache = new Map<string, { url: string; expiresAt: number }>();

/**
 * Resolve an authorised, short-lived signed URL for a stored object key.
 * Returns null when storage is unavailable or access is denied.
 */
export async function getMediaUrl(key: string, auth: AuthContext): Promise<string | null> {
  const cached = urlCache.get(key);
  if (cached && cached.expiresAt > Date.now() + 30_000) return cached.url;

  try {
    const res = await apiRequest<{ url: string; expiresIn: number }>(
      `/storage/url?key=${encodeURIComponent(key)}`,
      { token: auth.token, tenantId: auth.tenantId }
    );
    urlCache.set(key, { url: res.url, expiresAt: Date.now() + res.expiresIn * 1000 });
    return res.url;
  } catch {
    return null;
  }
}

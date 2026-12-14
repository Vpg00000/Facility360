"use client";

import { useRef, useState } from "react";
import { Paperclip, X } from "lucide-react";
import { getMediaUrl, isAllowedImage, MAX_IMAGE_BYTES, uploadMedia, type UploadCategory } from "../lib/media";

interface MediaPickerProps {
  auth: { token?: string | null; tenantId?: string | null };
  category: UploadCategory;
  entityType?: string;
  entityId?: string;
  propertyId?: string;
  maxFiles?: number;
  disabled?: boolean;
  onChange?: (keys: string[]) => void;
}

interface PickedFile {
  key: string;
  name: string;
  preview?: string;
}

/**
 * Reusable evidence/attachment picker: uploads via presign→PUT→confirm and
 * reports confirmed object keys through onChange. Bind entityType/entityId
 * at render time to attach media directly to a record.
 */
export function MediaPicker({
  auth,
  category,
  entityType,
  entityId,
  propertyId,
  maxFiles = 5,
  disabled,
  onChange,
}: MediaPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const emit = (next: PickedFile[]) => onChange?.(next.map((f) => f.key));

  const handleFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    setError(null);
    setBusy(true);
    const next = [...files];
    for (const file of Array.from(list)) {
      if (next.length >= maxFiles) break;
      if (!isAllowedImage(file) && !file.type.startsWith("application/pdf")) {
        setError(`${file.name}: only JPG/PNG/WebP/PDF allowed`);
        continue;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        setError(`${file.name}: exceeds 20MB limit`);
        continue;
      }
      try {
        const res = await uploadMedia(file, auth, { category, propertyId, entityType, entityId });
        next.push({
          key: res.objectKey,
          name: file.name,
          preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
        });
      } catch (e) {
        setError(`${file.name}: ${(e as Error).message}`);
      }
    }
    setFiles(next);
    emit(next);
    setBusy(false);
    if (inputRef.current) inputRef.current.value = "";
  };

  const remove = (key: string) => {
    const next = files.filter((f) => f.key !== key);
    setFiles(next);
    emit(next);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        multiple
        style={{ display: "none" }}
        onChange={(e) => void handleFiles(e.target.files)}
      />
      <button
        type="button"
        className="btn btn-sm"
        disabled={disabled || busy || files.length >= maxFiles}
        onClick={() => inputRef.current?.click()}
      >
        <Paperclip size={14} /> {busy ? "Uploading…" : "Attach evidence"}
      </button>
      {error && <div style={{ fontSize: 12, color: "var(--danger, #b91c1c)" }}>{error}</div>}
      {files.length > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {files.map((f) => (
            <div key={f.key} style={{ position: "relative", width: 56, height: 56, border: "1px solid var(--border)", borderRadius: 6, overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, color: "var(--text-muted)" }}>
              {f.preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={f.preview} alt={f.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              ) : (
                <span style={{ padding: 4, textAlign: "center", wordBreak: "break-all" }}>{f.name.slice(0, 12)}</span>
              )}
              <button
                type="button"
                onClick={() => remove(f.key)}
                style={{ position: "absolute", top: 2, right: 2, background: "rgba(0,0,0,0.6)", border: "none", borderRadius: 4, color: "#fff", cursor: "pointer", padding: 2, display: "flex" }}
                aria-label={`Remove ${f.name}`}
              >
                <X size={10} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Fetch a signed URL for a stored object key (for thumbnails/lists). */
export { getMediaUrl };

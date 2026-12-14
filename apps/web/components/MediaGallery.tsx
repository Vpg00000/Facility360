"use client";

import { useEffect, useState } from "react";
import { apiRequest } from "../lib/api";
import { getMediaUrl } from "../lib/media";

interface MediaRow {
  id: string;
  originalKey: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

interface MediaGalleryProps {
  auth: { token?: string | null; tenantId?: string | null };
  entityType: string;
  entityId: string;
  maxItems?: number;
}

/**
 * Lists confirmed media attachments for a record via GET /storage/media and
 * renders signed-URL thumbnails/links. Returns null when nothing is attached.
 */
export function MediaGallery({ auth, entityType, entityId, maxItems = 6 }: MediaGalleryProps) {
  const [items, setItems] = useState<Array<MediaRow & { url: string | null }>>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rows = await apiRequest<MediaRow[]>(
          `/storage/media?entityType=${encodeURIComponent(entityType)}&entityId=${encodeURIComponent(entityId)}`,
          { token: auth.token, tenantId: auth.tenantId }
        );
        const withUrls = await Promise.all(
          (Array.isArray(rows) ? rows : []).slice(0, maxItems).map(async (r) => ({
            ...r,
            url: await getMediaUrl(r.originalKey, auth),
          }))
        );
        if (!cancelled) setItems(withUrls);
      } catch {
        if (!cancelled) setItems([]);
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entityType, entityId]);

  if (!loaded || items.length === 0) return null;

  return (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
      {items.map((m) =>
        m.url && m.mimeType.startsWith("image/") ? (
          <a key={m.id} href={m.url} target="_blank" rel="noreferrer" title={m.fileName}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={m.url}
              alt={m.fileName}
              style={{ width: 48, height: 48, objectFit: "cover", borderRadius: 6, border: "1px solid var(--border)" }}
            />
          </a>
        ) : m.url ? (
          <a key={m.id} href={m.url} target="_blank" rel="noreferrer" className="btn btn-sm" style={{ fontSize: 11 }}>
            {m.fileName.slice(0, 18)}
          </a>
        ) : null
      )}
    </div>
  );
}

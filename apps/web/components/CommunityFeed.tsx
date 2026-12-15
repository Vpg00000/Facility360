"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Flag,
  Heart,
  ImagePlus,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Plus,
  Send,
  Star,
  ThumbsUp,
  Trash2,
  X,
  Cake,
  Trophy,
  Megaphone,
  Sparkles,
  Clock,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { apiRequest } from "../lib/api";
import {
  getMediaUrl,
  isAllowedImage,
  isAllowedVideo,
  isVideoKey,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  uploadMedia,
} from "../lib/media";
import { EmptyState, PostSkeleton } from "./ui";

// ---- Types ----

interface FeedAuthor {
  id: string;
  profile: { fullName: string; avatarKey: string | null } | null;
}

interface FeedPost {
  id: string;
  postType: string;
  status: string;
  content: string | null;
  mediaKeys: string[];
  reactionsSummary: Record<string, number>;
  commentsCount: number;
  viewsCount: number;
  isPinned: boolean;
  allowComments: boolean;
  allowReactions: boolean;
  createdAt: string;
  author: FeedAuthor;
  reactions: Array<{ reaction: string }>;
  _count: { comments: number; reactions: number };
}

interface FeedComment {
  id: string;
  content: string;
  createdAt: string;
  author: FeedAuthor;
  replies: FeedComment[];
}

const POST_TYPE_META: Record<string, { icon: React.ReactNode; label: string; color: string }> = {
  BIRTHDAY:      { icon: <Cake size={14} />,       label: "Birthday",         color: "#f59e0b" },
  ANNIVERSARY:   { icon: <Sparkles size={14} />,   label: "Anniversary",      color: "#8b5cf6" },
  SYSTEM_NOTICE: { icon: <Megaphone size={14} />,  label: "Notice",           color: "#3b82f6" },
  ACHIEVEMENT:   { icon: <Trophy size={14} />,     label: "Achievement",      color: "#10b981" },
  EVENT_SHARE:   { icon: <Star size={14} />,       label: "Event",            color: "#ec4899" },
  PHOTO:         { icon: <Camera size={14} />,     label: "Photo",            color: "#06b6d4" },
  VIDEO:         { icon: <Camera size={14} />,     label: "Video",            color: "#8b5cf6" },
  TEXT:          { icon: <MessageCircle size={14} />, label: "Post",          color: "#64748b" },
};

const REACTIONS = [
  { key: "LIKE",      emoji: "👍", label: "Like" },
  { key: "HEART",     emoji: "❤️", label: "Love" },
  { key: "CLAP",      emoji: "👏", label: "Clap" },
  { key: "CELEBRATE", emoji: "🎉", label: "Celebrate" },
  { key: "SUPPORT",   emoji: "🤝", label: "Support" },
];

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60000) return "just now";
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  const initials = name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const hue = name.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0) % 360;
  return (
    <div
      style={{
        width: size, height: size, borderRadius: "50%",
        background: `hsl(${hue}, 55%, 42%)`,
        color: "#fff", fontWeight: 700,
        fontSize: Math.round(size * 0.38),
        display: "flex", alignItems: "center", justifyContent: "center",
        flexShrink: 0,
      }}
    >
      {initials}
    </div>
  );
}

interface PendingUpload {
  id: string;
  file: File;
  previewUrl: string;
  progress: number;
  status: "uploading" | "done" | "error";
  error?: string;
  objectKey?: string;
}

// ---- Main component ----

export function CommunityFeed({
  token,
  tenantId,
  propertyId,
  currentUserId,
  canPost,
  canModerate,
}: {
  token: string;
  tenantId: string;
  propertyId: string;
  currentUserId: string;
  canPost: boolean;
  canModerate: boolean;
}) {
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true); // first paint is a skeleton until the feed loads
  const [error, setError] = useState<string | null>(null);

  // Compose state
  const [composing, setComposing] = useState(false);
  const [composeText, setComposeText] = useState("");
  const [composeType, setComposeType] = useState("TEXT");
  const [uploads, setUploads] = useState<PendingUpload[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Comment state
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [comments, setComments] = useState<Record<string, FeedComment[]>>({});
  const [commentText, setCommentText] = useState<Record<string, string>>({});

  // Reaction picker
  const [reactionPicker, setReactionPicker] = useState<string | null>(null);

  // Moderation
  const [postMenu, setPostMenu] = useState<string | null>(null);

  const sentinelRef = useRef<HTMLDivElement>(null);

  const auth = { token, tenantId };

  const patchUpload = (id: string, patch: Partial<PendingUpload>) =>
    setUploads((prev) => prev.map((u) => (u.id === id ? { ...u, ...patch } : u)));

  const addFiles = useCallback(
    (files: FileList | File[]) => {
      const list = Array.from(files);
      for (const file of list) {
        const isImg = isAllowedImage(file);
        const isVid = isAllowedVideo(file);
        if (!isImg && !isVid) {
          setError(`"${file.name}" is not supported. Use JPEG/PNG/WebP photos or MP4/MOV videos.`);
          continue;
        }
        const maxBytes = isVid ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
        if (file.size > maxBytes) {
          setError(`"${file.name}" exceeds the ${Math.round(maxBytes / 1024 / 1024)} MB limit.`);
          continue;
        }
        if (isVid) {
          setComposeType((cur) => (cur === "TEXT" || cur === "PHOTO" ? "VIDEO" : cur));
        } else {
          setComposeType((cur) => (cur === "TEXT" ? "PHOTO" : cur));
        }
        const id = `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const previewUrl = URL.createObjectURL(file);
        setUploads((prev) => [
          ...prev,
          { id, file, previewUrl, progress: 0, status: "uploading" },
        ]);
        void uploadMedia(file, auth, {
          category: isVid ? "FEED_VIDEO" : "FEED_IMAGE",
          propertyId,
          onProgress: (pct) => patchUpload(id, { progress: pct }),
        })
          .then((res) => patchUpload(id, { status: "done", progress: 100, objectKey: res.objectKey }))
          .catch((e) =>
            patchUpload(id, {
              status: "error",
              error: e instanceof Error ? e.message : "Upload failed",
            })
          );
      }
    },
    [token, tenantId, propertyId]
  );

  const removeUpload = (id: string) => {
    setUploads((prev) => {
      const target = prev.find((u) => u.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((u) => u.id !== id);
    });
  };

  const uploadsInFlight = uploads.some((u) => u.status === "uploading");
  const uploadsFailed = uploads.some((u) => u.status === "error");
  const confirmedMediaKeys = uploads
    .filter((u) => u.status === "done" && u.objectKey)
    .map((u) => u.objectKey!);

  const loadFeed = useCallback(async (cursor?: string) => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ propertyId, limit: "15" });
      if (cursor) qs.set("cursor", cursor);
      const res = await apiRequest<{ items: FeedPost[]; nextCursor: string | null; hasMore: boolean }>(
        `/community/feed?${qs}`, auth
      );
      setPosts((prev) => cursor ? [...prev, ...res.items] : res.items);
      setNextCursor(res.nextCursor);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load feed");
    } finally {
      setLoading(false);
    }
  }, [propertyId, token, tenantId]);

  useEffect(() => { void loadFeed(); }, [loadFeed]);

  // Infinite scroll via IntersectionObserver
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const obs = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && nextCursor && !loading) {
        void loadFeed(nextCursor);
      }
    }, { threshold: 0.1 });
    obs.observe(el);
    return () => obs.disconnect();
  }, [nextCursor, loading, loadFeed]);

  const handleReact = async (postId: string, reaction: string) => {
    setReactionPicker(null);
    try {
      await apiRequest(`/community/feed/${postId}/react`, {
        method: "POST", body: { reaction }, ...auth,
      });
      // Optimistic UI update
      setPosts((prev) => prev.map((p) => {
        if (p.id !== postId) return p;
        const myOld = p.reactions[0]?.reaction;
        const newSummary = { ...p.reactionsSummary };
        if (myOld) {
          newSummary[myOld] = Math.max(0, (newSummary[myOld] ?? 1) - 1);
          if (newSummary[myOld] === 0) delete newSummary[myOld];
        }
        const toggled = myOld === reaction;
        if (!toggled) {
          newSummary[reaction] = (newSummary[reaction] ?? 0) + 1;
        }
        return {
          ...p,
          reactionsSummary: newSummary,
          reactions: toggled ? [] : [{ reaction }],
        };
      }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Reaction failed");
    }
  };

  const loadComments = async (postId: string) => {
    try {
      const res = await apiRequest<{ items: FeedComment[] }>(`/community/feed/${postId}/comments`, auth);
      setComments((prev) => ({ ...prev, [postId]: res.items }));
    } catch { /* non-fatal */ }
  };

  const toggleComments = async (postId: string) => {
    const willOpen = !openComments[postId];
    setOpenComments((prev) => ({ ...prev, [postId]: willOpen }));
    if (willOpen && !comments[postId]) await loadComments(postId);
  };

  const submitComment = async (postId: string) => {
    const content = (commentText[postId] ?? "").trim();
    if (!content) return;
    try {
      const res = await apiRequest<FeedComment>(`/community/feed/${postId}/comments`, {
        method: "POST", body: { content }, ...auth,
      });
      setComments((prev) => ({ ...prev, [postId]: [...(prev[postId] ?? []), res] }));
      setCommentText((prev) => ({ ...prev, [postId]: "" }));
      setPosts((prev) => prev.map((p) => p.id === postId ? { ...p, commentsCount: p.commentsCount + 1 } : p));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Comment failed");
    }
  };

  const submitPost = async () => {
    if ((!composeText.trim() && confirmedMediaKeys.length === 0) || uploadsInFlight || uploadsFailed) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiRequest("/community/feed", {
        method: "POST",
        body: {
          propertyId,
          postType: composeType,
          content: composeText || undefined,
          mediaKeys: confirmedMediaKeys,
          visibility: "PROPERTY",
        },
        ...auth,
      });
      uploads.forEach((u) => URL.revokeObjectURL(u.previewUrl));
      setComposing(false);
      setComposeText("");
      setComposeType("TEXT");
      setUploads([]);
      await loadFeed(); // Reload from top
    } catch (e) {
      setError(e instanceof Error ? e.message : "Post failed");
    } finally {
      setSubmitting(false);
    }
  };

  const moderatePost = async (postId: string, action: string) => {
    setPostMenu(null);
    try {
      await apiRequest(`/community/feed/${postId}/moderate`, {
        method: "POST", body: { action }, ...auth,
      });
      setPosts((prev) => prev.filter((p) => p.id !== postId));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Moderation action failed");
    }
  };

  const reportPost = async (postId: string) => {
    setPostMenu(null);
    try {
      await apiRequest(`/community/feed/${postId}/report`, {
        method: "POST", body: { reason: "SPAM" }, ...auth,
      });
    } catch { /* non-fatal */ }
  };

  const deletePost = async (postId: string) => {
    setPostMenu(null);
    try {
      await apiRequest(`/community/feed/${postId}`, { method: "DELETE", ...auth });
      setPosts((prev) => prev.filter((p) => p.id !== postId));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Delete failed");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {error && <div className="error-box">{error}</div>}

      <BirthdayCelebrationBanner propertyId={propertyId} auth={auth} onShared={() => { void loadFeed(); }} />

      {/* ---- Compose box ---- */}
      {canPost && (
        <div className="card">
          {!composing ? (
            <button
              type="button"
              onClick={() => setComposing(true)}
              style={{
                width: "100%", padding: "12px 16px", borderRadius: 8,
                border: "1px solid var(--border)", background: "var(--bg)",
                color: "var(--text-muted)", textAlign: "left", cursor: "pointer",
                fontSize: 14,
              }}
            >
              <Plus size={14} style={{ marginRight: 8 }} />
              Share a post, photo, or announcement with your community...
            </button>
          ) : (
            <div
              style={{ display: "flex", flexDirection: "column", gap: 12 }}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong style={{ fontSize: 14 }}>New Post</strong>
                <button type="button" className="btn btn-sm" onClick={() => setComposing(false)}>
                  <X size={14} /> Cancel
                </button>
              </div>
              <select
                className="select"
                style={{ width: "auto" }}
                value={composeType}
                onChange={(e) => setComposeType(e.target.value)}
              >
                <option value="TEXT">Text Post</option>
                <option value="PHOTO">Photo Post</option>
                <option value="VIDEO">Video Post</option>
                <option value="ACHIEVEMENT">Achievement</option>
                <option value="EVENT_SHARE">Event Announcement</option>
              </select>
              <textarea
                className="input"
                rows={4}
                placeholder="What would you like to share?"
                value={composeText}
                onChange={(e) => setComposeText(e.target.value)}
              />

              {/* Media attachments */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime"
                multiple
                style={{ display: "none" }}
                onChange={(e) => {
                  if (e.target.files?.length) addFiles(e.target.files);
                  e.target.value = "";
                }}
              />
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach photos (JPEG, PNG, WebP — max 20 MB) or videos (MP4, MOV — max 100 MB)"
                >
                  <ImagePlus size={14} /> Add Photos / Video
                </button>
                {uploads.length === 0 && (
                  <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                    or drag &amp; drop photos or MP4/MOV videos here
                  </span>
                )}
              </div>

              {uploads.length > 0 && (
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  {uploads.map((u) => {
                    const isVid = isAllowedVideo(u.file);
                    return (
                      <div
                        key={u.id}
                        style={{
                          position: "relative", width: 96, height: 96, borderRadius: 8,
                          overflow: "hidden", border: "1px solid var(--border)",
                          background: "var(--bg)",
                        }}
                      >
                        {isVid ? (
                          <video
                            src={u.previewUrl}
                            muted
                            playsInline
                            style={{ width: "100%", height: "100%", objectFit: "cover", opacity: u.status === "done" ? 1 : 0.6 }}
                          />
                        ) : (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={u.previewUrl}
                            alt={u.file.name}
                            style={{ width: "100%", height: "100%", objectFit: "cover", opacity: u.status === "done" ? 1 : 0.6 }}
                          />
                        )}
                        {u.status === "uploading" && (
                          <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.45)", color: "#fff", fontSize: 11 }}>
                            <Loader2 size={16} className="spin" />
                            <span>{u.progress}%</span>
                          </div>
                        )}
                        {u.status === "error" && (
                          <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(220,38,38,0.55)", color: "#fff", fontSize: 10, padding: 4, textAlign: "center" }}>
                            {u.error ?? "Failed"}
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => removeUpload(u.id)}
                          aria-label={`Remove ${u.file.name}`}
                          style={{
                            position: "absolute", top: 4, right: 4, width: 20, height: 20,
                            borderRadius: "50%", border: "none", background: "rgba(0,0,0,0.6)",
                            color: "#fff", display: "flex", alignItems: "center", justifyContent: "center",
                            cursor: "pointer",
                          }}
                        >
                          <X size={12} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {dragOver && (
                <div style={{ padding: 18, borderRadius: 8, border: "2px dashed var(--accent)", textAlign: "center", color: "var(--accent)", fontSize: 13 }}>
                  Drop images to attach
                </div>
              )}

              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={
                    submitting ||
                    uploadsInFlight ||
                    uploadsFailed ||
                    (!composeText.trim() && confirmedMediaKeys.length === 0)
                  }
                  onClick={submitPost}
                >
                  <Send size={14} />
                  {submitting
                    ? "Posting..."
                    : uploadsInFlight
                      ? "Uploading..."
                      : "Share Post"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ---- Feed posts ---- */}
      {posts.map((post) => {
        const typeMeta = POST_TYPE_META[post.postType] ?? POST_TYPE_META.TEXT;
        const authorName = post.author.profile?.fullName ?? "Member";
        const myReaction = post.reactions[0]?.reaction ?? null;
        const totalReactions = Object.values(post.reactionsSummary).reduce((a, b) => a + b, 0);
        const isOwn = post.author.id === currentUserId;

        return (
          <div
            key={post.id}
            className="card"
            style={{
              borderLeft: post.isPinned ? "3px solid var(--accent)" : undefined,
              opacity: post.status === "PENDING_APPROVAL" ? 0.75 : 1,
            }}
          >
            {/* Post header */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <Avatar name={authorName} size={36} />
                <div>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{authorName}</div>
                  <div style={{ fontSize: 11, color: "var(--text-muted)", display: "flex", gap: 6, alignItems: "center" }}>
                    <span style={{ color: typeMeta.color, display: "flex", alignItems: "center", gap: 3 }}>
                      {typeMeta.icon} {typeMeta.label}
                    </span>
                    <span>·</span>
                    <Clock size={10} />
                    {timeAgo(post.createdAt)}
                    {post.isPinned && <span style={{ color: "var(--accent)", fontWeight: 700 }}>· 📌 Pinned</span>}
                    {post.status === "PENDING_APPROVAL" && (
                      <span style={{ color: "var(--warning)", fontWeight: 700 }}>· Pending Approval</span>
                    )}
                  </div>
                </div>
              </div>

              {/* 3-dot menu */}
              <div style={{ position: "relative" }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  style={{ padding: "4px 8px" }}
                  onClick={() => setPostMenu(postMenu === post.id ? null : post.id)}
                >
                  <MoreHorizontal size={15} />
                </button>
                {postMenu === post.id && (
                  <div
                    className="card"
                    style={{
                      position: "absolute", right: 0, top: 32, zIndex: 20,
                      minWidth: 160, padding: "6px 0",
                      boxShadow: "0 8px 24px rgba(0,0,0,0.3)",
                    }}
                  >
                    {(isOwn || canModerate) && (
                      <button
                        type="button"
                        style={{ display: "flex", gap: 8, alignItems: "center", width: "100%", padding: "8px 14px", background: "transparent", border: "none", cursor: "pointer", color: "var(--danger)", fontSize: 13 }}
                        onClick={() => deletePost(post.id)}
                      >
                        <Trash2 size={13} /> Delete Post
                      </button>
                    )}
                    {canModerate && post.status === "PENDING_APPROVAL" && (
                      <button
                        type="button"
                        style={{ display: "flex", gap: 8, alignItems: "center", width: "100%", padding: "8px 14px", background: "transparent", border: "none", cursor: "pointer", color: "var(--success)", fontSize: 13 }}
                        onClick={() => moderatePost(post.id, "APPROVE")}
                      >
                        ✓ Approve Post
                      </button>
                    )}
                    {canModerate && (
                      <>
                        <button
                          type="button"
                          style={{ display: "flex", gap: 8, alignItems: "center", width: "100%", padding: "8px 14px", background: "transparent", border: "none", cursor: "pointer", color: "var(--warning)", fontSize: 13 }}
                          onClick={() => moderatePost(post.id, post.isPinned ? "UNPIN" : "PIN")}
                        >
                          📌 {post.isPinned ? "Unpin" : "Pin Post"}
                        </button>
                        <button
                          type="button"
                          style={{ display: "flex", gap: 8, alignItems: "center", width: "100%", padding: "8px 14px", background: "transparent", border: "none", cursor: "pointer", color: "var(--danger)", fontSize: 13 }}
                          onClick={() => moderatePost(post.id, "REMOVE")}
                        >
                          <Flag size={13} /> Remove Post
                        </button>
                      </>
                    )}
                    {!isOwn && (
                      <button
                        type="button"
                        style={{ display: "flex", gap: 8, alignItems: "center", width: "100%", padding: "8px 14px", background: "transparent", border: "none", cursor: "pointer", color: "var(--text-muted)", fontSize: 13 }}
                        onClick={() => reportPost(post.id)}
                      >
                        <Flag size={13} /> Report Post
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Post content */}
            {post.content && (
              <p style={{ fontSize: 14, lineHeight: 1.6, margin: "0 0 12px", whiteSpace: "pre-wrap" }}>
                {post.content}
              </p>
            )}

            {/* Media grid */}
            {post.mediaKeys.length > 0 && (
              <FeedMediaGrid keys={post.mediaKeys} auth={auth} />
            )}

            {/* Reaction summary */}
            {totalReactions > 0 && (
              <div style={{ fontSize: 12, color: "var(--text-muted)", marginBottom: 8 }}>
                {Object.entries(post.reactionsSummary)
                  .map(([key, count]) => `${REACTIONS.find((r) => r.key === key)?.emoji ?? "👍"} ${count}`)
                  .join("  ")}
              </div>
            )}

            {/* Action bar */}
            {(post.allowReactions || post.allowComments) && (
              <div style={{ display: "flex", gap: 8, paddingTop: 8, borderTop: "1px solid var(--border)" }}>
                {post.allowReactions && (
                  <div style={{ position: "relative" }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${myReaction ? "btn-primary" : ""}`}
                      onClick={() => setReactionPicker(reactionPicker === post.id ? null : post.id)}
                    >
                      {myReaction
                        ? REACTIONS.find((r) => r.key === myReaction)?.emoji
                        : <ThumbsUp size={13} />}
                      {totalReactions > 0 && <span style={{ marginLeft: 4 }}>{totalReactions}</span>}
                    </button>
                    {reactionPicker === post.id && (
                      <div
                        className="card"
                        style={{
                          position: "absolute", bottom: 36, left: 0, zIndex: 30,
                          display: "flex", gap: 6, padding: "8px 12px",
                          boxShadow: "0 8px 24px rgba(0,0,0,0.3)",
                        }}
                      >
                        {REACTIONS.map((r) => (
                          <button
                            key={r.key}
                            type="button"
                            title={r.label}
                            onClick={() => handleReact(post.id, r.key)}
                            style={{
                              fontSize: 20, background: "transparent", border: "none",
                              cursor: "pointer", padding: "2px 4px", borderRadius: 6,
                              outline: myReaction === r.key ? "2px solid var(--accent)" : "none",
                            }}
                          >
                            {r.emoji}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {post.allowComments && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => toggleComments(post.id)}
                  >
                    <MessageCircle size={13} />
                    {post.commentsCount > 0 && <span style={{ marginLeft: 4 }}>{post.commentsCount}</span>}
                  </button>
                )}
              </div>
            )}

            {/* Comment thread */}
            {openComments[post.id] && (
              <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid var(--border)" }}>
                {(comments[post.id] ?? []).map((c) => (
                  <div key={c.id} style={{ display: "flex", gap: 8, marginBottom: 10 }}>
                    <Avatar name={c.author.profile?.fullName ?? "?"} size={28} />
                    <div style={{ flex: 1 }}>
                      <div
                        style={{
                          background: "var(--bg)", borderRadius: 10, padding: "8px 12px",
                          fontSize: 13,
                        }}
                      >
                        <div style={{ fontWeight: 600, fontSize: 12, marginBottom: 2 }}>
                          {c.author.profile?.fullName ?? "Member"}
                        </div>
                        {c.content}
                      </div>
                      <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 3 }}>
                        {timeAgo(c.createdAt)}
                      </div>
                      {/* Replies */}
                      {c.replies.map((r) => (
                        <div key={r.id} style={{ display: "flex", gap: 6, marginTop: 6, marginLeft: 12 }}>
                          <Avatar name={r.author.profile?.fullName ?? "?"} size={22} />
                          <div>
                            <div
                              style={{ background: "var(--bg)", borderRadius: 10, padding: "6px 10px", fontSize: 12 }}
                            >
                              <span style={{ fontWeight: 600 }}>{r.author.profile?.fullName ?? "Member"}: </span>
                              {r.content}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}

                {/* Comment input */}
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <Avatar name="You" size={28} />
                  <div style={{ flex: 1, display: "flex", gap: 6 }}>
                    <input
                      className="input"
                      style={{ flex: 1, padding: "7px 12px", fontSize: 13 }}
                      placeholder="Write a comment..."
                      value={commentText[post.id] ?? ""}
                      onChange={(e) => setCommentText((prev) => ({ ...prev, [post.id]: e.target.value }))}
                      onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submitComment(post.id); } }}
                    />
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      disabled={!(commentText[post.id] ?? "").trim()}
                      onClick={() => submitComment(post.id)}
                    >
                      <Send size={12} />
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })}

      {/* Infinite scroll sentinel */}
      <div ref={sentinelRef} style={{ height: 1 }} />

      {loading && posts.length > 0 && (
        <div style={{ display: "flex", justifyContent: "center", padding: 12 }}>
          <Loader2 size={18} className="spin" color="var(--text-muted)" />
        </div>
      )}

      {loading && posts.length === 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <PostSkeleton />
          <PostSkeleton />
          <PostSkeleton />
        </div>
      )}

      {!loading && posts.length === 0 && (
        <div className="card">
          <EmptyState
            icon={<Heart size={26} />}
            title="No posts yet"
            description={canPost ? "Be the first to share something with your community!" : "Check back later for community updates."}
          />
        </div>
      )}
    </div>
  );
}

// ---- Media grid with signed URLs + lightbox ----

function FeedMediaItem({
  objectKey,
  auth,
  onOpen,
}: {
  objectKey: string;
  auth: { token: string; tenantId: string };
  onOpen: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void getMediaUrl(objectKey, auth).then((u) => {
      if (cancelled) return;
      if (u) setUrl(u);
      else setFailed(true);
    });
    return () => { cancelled = true; };
  }, [objectKey, auth.token, auth.tenantId]);

  if (failed) {
    return (
      <div style={{ aspectRatio: "16/10", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, color: "var(--text-muted)", background: "var(--bg)" }}>
        <Camera size={22} />
        <span style={{ fontSize: 11 }}>Media unavailable</span>
      </div>
    );
  }

  if (isVideoKey(objectKey)) {
    return (
      <div
        style={{
          width: "100%", aspectRatio: "16/10", background: "#000", position: "relative", overflow: "hidden",
        }}
      >
        {url ? (
          <video
            src={url}
            controls
            playsInline
            preload="metadata"
            style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
          />
        ) : (
          <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Loader2 size={20} className="spin" color="var(--text-muted)" />
          </div>
        )}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      style={{
        width: "100%", aspectRatio: "16/10", padding: 0, border: "none",
        background: "var(--bg)", cursor: "zoom-in", position: "relative", overflow: "hidden",
      }}
      aria-label="View image"
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt="Community post attachment"
          loading="lazy"
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
          onError={() => setFailed(true)}
        />
      ) : (
        <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Loader2 size={20} className="spin" color="var(--text-muted)" />
        </div>
      )}
    </button>
  );
}

function FeedMediaGrid({
  keys,
  auth,
}: {
  keys: string[];
  auth: { token: string; tenantId: string };
}) {
  const [lightbox, setLightbox] = useState<number | null>(null);
  const shown = keys.slice(0, 4);

  useEffect(() => {
    if (lightbox === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightbox(null);
      if (e.key === "ArrowLeft") setLightbox((i) => (i === null ? i : (i - 1 + keys.length) % keys.length));
      if (e.key === "ArrowRight") setLightbox((i) => (i === null ? i : (i + 1) % keys.length));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightbox, keys.length]);

  return (
    <>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: keys.length === 1 ? "1fr" : "repeat(2, 1fr)",
          gap: 4,
          marginBottom: 12,
          borderRadius: 8,
          overflow: "hidden",
        }}
      >
        {shown.map((key, idx) => (
          <div key={key} style={{ position: "relative" }}>
            <FeedMediaItem objectKey={key} auth={auth} onOpen={() => setLightbox(idx)} />
            {idx === 3 && keys.length > 4 && (
              <button
                type="button"
                onClick={() => setLightbox(idx)}
                style={{
                  position: "absolute", inset: 0, border: "none", cursor: "pointer",
                  background: "rgba(0,0,0,0.55)", color: "#fff",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontWeight: 700, fontSize: 20,
                }}
              >
                +{keys.length - 4}
              </button>
            )}
          </div>
        ))}
      </div>

      {lightbox !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Image viewer"
          onClick={() => setLightbox(null)}
          style={{
            position: "fixed", inset: 0, zIndex: 100, background: "rgba(0,0,0,0.88)",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}
        >
          <button
            type="button"
            onClick={() => setLightbox(null)}
            aria-label="Close"
            style={{ position: "absolute", top: 16, right: 16, background: "rgba(255,255,255,0.12)", border: "none", borderRadius: "50%", width: 40, height: 40, color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
          >
            <X size={20} />
          </button>
          {keys.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous image"
                onClick={(e) => { e.stopPropagation(); setLightbox((i) => (i === null ? i : (i - 1 + keys.length) % keys.length)); }}
                style={{ position: "absolute", left: 16, background: "rgba(255,255,255,0.12)", border: "none", borderRadius: "50%", width: 44, height: 44, color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
              >
                <ChevronLeft size={22} />
              </button>
              <button
                type="button"
                aria-label="Next image"
                onClick={(e) => { e.stopPropagation(); setLightbox((i) => (i === null ? i : (i + 1) % keys.length)); }}
                style={{ position: "absolute", right: 16, background: "rgba(255,255,255,0.12)", border: "none", borderRadius: "50%", width: 44, height: 44, color: "#fff", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
              >
                <ChevronRight size={22} />
              </button>
            </>
          )}
          <LightboxImage objectKey={keys[lightbox]} auth={auth} />
          <div style={{ position: "absolute", bottom: 16, color: "#cbd5e1", fontSize: 12 }}>
            {lightbox + 1} / {keys.length}
          </div>
        </div>
      )}
    </>
  );
}

function LightboxImage({
  objectKey,
  auth,
}: {
  objectKey: string;
  auth: { token: string; tenantId: string };
}) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    void getMediaUrl(objectKey, auth).then((u) => { if (!cancelled) setUrl(u); });
    return () => { cancelled = true; };
  }, [objectKey, auth.token, auth.tenantId]);

  if (!url) {
    return <Loader2 size={32} className="spin" color="#fff" />;
  }
  if (isVideoKey(objectKey)) {
    return (
      <video
        src={url}
        controls
        autoPlay
        playsInline
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: "92vw", maxHeight: "86vh", borderRadius: 8 }}
      />
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt="Community post attachment"
      onClick={(e) => e.stopPropagation()}
      style={{ maxWidth: "92vw", maxHeight: "86vh", objectFit: "contain", borderRadius: 8 }}
    />
  );
}

interface Celebrant {
  userId: string;
  fullName: string;
  unitNumber: string | null;
  feedPostId: string;
}

function BirthdayCelebrationBanner({
  propertyId,
  auth,
  onShared,
}: {
  propertyId: string;
  auth: { token: string; tenantId: string };
  onShared: () => void;
}) {
  const [celebrants, setCelebrants] = useState<Celebrant[]>([]);
  const [showOptIn, setShowOptIn] = useState(false);
  const [dob, setDob] = useState("");
  const [share, setShare] = useState(true);
  const [consent, setConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [alreadySet, setAlreadySet] = useState(false);

  const loadCelebrations = useCallback(async () => {
    try {
      const [todayRes, profileRes] = await Promise.all([
        apiRequest<{ celebrants: Celebrant[] }>(`/community/feed/birthdays/today?propertyId=${propertyId}`, auth),
        apiRequest<{ dateOfBirth?: string | null; showBirthdayOnFeed?: boolean }>("/community/feed/birthday/profile", auth).catch(() => null),
      ]);
      setCelebrants(todayRes.celebrants ?? []);
      if (profileRes) {
        setShare(profileRes.showBirthdayOnFeed ?? true);
        if (profileRes.dateOfBirth && profileRes.dateOfBirth !== "[private]") {
          setDob(String(profileRes.dateOfBirth).slice(0, 10));
          setAlreadySet(true);
        } else if (profileRes.dateOfBirth === "[private]") {
          setAlreadySet(true);
        }
      }
    } catch {
      /* non-fatal */
    }
  }, [propertyId, auth.token, auth.tenantId]);

  useEffect(() => {
    void loadCelebrations();
  }, [loadCelebrations]);

  const saveBirthday = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    if (share && !consent && !alreadySet) {
      setErr("Please confirm DPDP consent to share your birthday with your community.");
      return;
    }
    setSaving(true);
    try {
      await apiRequest("/community/feed/birthday/profile", {
        method: "POST",
        ...auth,
        body: {
          ...(dob ? { dateOfBirth: dob } : {}),
          showBirthdayOnFeed: share,
          ...(consent || share ? { birthdayConsentAccepted: true } : {}),
        },
      });
      setMsg(share ? "Birthday sharing saved! Neighbours are notified on your birthday." : "Birthday visibility set to private.");
      setAlreadySet(true);
      setShowOptIn(false);
      await loadCelebrations();
      onShared();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Could not save birthday preference");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {celebrants.length > 0 && (
        <div
          className="card"
          style={{
            background: "linear-gradient(135deg, rgba(245,158,11,0.14), rgba(56,189,248,0.1))",
            borderColor: "rgba(245,158,11,0.45)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Cake size={20} color="#f59e0b" />
              <div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>Today&apos;s Community Birthdays</div>
                <div style={{ fontSize: 13, color: "var(--text-muted)", marginTop: 2 }}>
                  {celebrants.map((c) => `${c.fullName}${c.unitNumber ? ` (Unit ${c.unitNumber})` : ""}`).join(" • ")}
                </div>
              </div>
            </div>
            <button type="button" className="btn btn-sm" onClick={() => setShowOptIn((v) => !v)}>
              {alreadySet ? "My Birthday Settings" : "Share My Birthday"}
            </button>
          </div>
        </div>
      )}

      {celebrants.length === 0 && (
        <div className="card" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10, padding: "12px 16px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            <Cake size={16} color="#f59e0b" />
            <span>
              {alreadySet
                ? "Your birthday celebration preference is configured."
                : "Want your neighbours to celebrate with you? Open your birthday on the community feed."}
            </span>
          </div>
          <button type="button" className="btn btn-sm" onClick={() => setShowOptIn((v) => !v)}>
            {showOptIn ? "Hide" : alreadySet ? "Update Birthday" : "Enable Birthday Wishes"}
          </button>
        </div>
      )}

      {msg && <div className="success-box">{msg}</div>}
      {err && <div className="error-box">{err}</div>}

      {showOptIn && (
        <form onSubmit={saveBirthday} className="card" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ fontWeight: 700, fontSize: 14 }}>Birthday Celebration Preference</div>
          <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
            Only your name and day/month are shared with neighbours in your property on your birthday; your birth year stays private.
          </div>
          <div className="grid-2">
            <div>
              <label className="label">Date of Birth</label>
              <input className="input" type="date" value={dob} onChange={(e) => setDob(e.target.value)} required={!alreadySet} />
            </div>
            <div style={{ display: "flex", alignItems: "flex-end" }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, cursor: "pointer", paddingBottom: 8 }}>
                <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} />
                Show on Community Feed &amp; notify property members
              </label>
            </div>
          </div>
          {share && (
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--text-muted)", cursor: "pointer" }}>
              <input type="checkbox" checked={consent || alreadySet} onChange={(e) => setConsent(e.target.checked)} />
              I consent under DPDP privacy controls to celebrate my birthday in this property&apos;s feed.
            </label>
          )}
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-sm" onClick={() => setShowOptIn(false)}>Cancel</button>
            <button type="submit" className="btn btn-sm btn-primary" disabled={saving}>
              {saving ? "Saving…" : "Save Birthday Preference"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

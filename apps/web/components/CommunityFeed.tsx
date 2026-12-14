"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Flag,
  Heart,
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
} from "lucide-react";
import { apiRequest } from "../lib/api";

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
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Compose state
  const [composing, setComposing] = useState(false);
  const [composeText, setComposeText] = useState("");
  const [composeType, setComposeType] = useState("TEXT");
  const [composeMedia, setComposeMedia] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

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
    if (!composeText.trim() && composeMedia.length === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      await apiRequest("/community/feed", {
        method: "POST",
        body: {
          propertyId,
          postType: composeType,
          content: composeText || undefined,
          mediaKeys: composeMedia,
          visibility: "PROPERTY",
        },
        ...auth,
      });
      setComposing(false);
      setComposeText("");
      setComposeType("TEXT");
      setComposeMedia([]);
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
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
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
              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={submitting || (!composeText.trim() && composeMedia.length === 0)}
                  onClick={submitPost}
                >
                  <Send size={14} />
                  {submitting ? "Posting..." : "Share Post"}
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
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: post.mediaKeys.length === 1 ? "1fr" : "repeat(2, 1fr)",
                  gap: 4,
                  marginBottom: 12,
                  borderRadius: 8,
                  overflow: "hidden",
                }}
              >
                {post.mediaKeys.slice(0, 4).map((key, idx) => (
                  <div
                    key={key}
                    style={{
                      background: "var(--bg)",
                      borderRadius: 6,
                      aspectRatio: "16/10",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      position: "relative",
                      overflow: "hidden",
                    }}
                  >
                    <Camera size={20} color="var(--text-muted)" />
                    <span style={{ position: "absolute", fontSize: 11, color: "var(--text-muted)" }}>
                      {key.split("/").pop()?.slice(0, 20)}
                    </span>
                    {idx === 3 && post.mediaKeys.length > 4 && (
                      <div style={{
                        position: "absolute", inset: 0, background: "rgba(0,0,0,0.5)",
                        display: "flex", alignItems: "center", justifyContent: "center",
                        color: "#fff", fontWeight: 700, fontSize: 20,
                      }}>
                        +{post.mediaKeys.length - 4}
                      </div>
                    )}
                  </div>
                ))}
              </div>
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

      {loading && (
        <div style={{ textAlign: "center", padding: 20, color: "var(--text-muted)", fontSize: 13 }}>
          Loading more posts...
        </div>
      )}

      {!loading && posts.length === 0 && (
        <div
          className="card"
          style={{ textAlign: "center", padding: 40, color: "var(--text-muted)" }}
        >
          <Heart size={32} style={{ opacity: 0.3, marginBottom: 12 }} />
          <div style={{ fontSize: 15, fontWeight: 600 }}>No posts yet</div>
          <div style={{ fontSize: 13, marginTop: 6 }}>
            {canPost ? "Be the first to share something with your community!" : "Check back later for community updates."}
          </div>
        </div>
      )}
    </div>
  );
}

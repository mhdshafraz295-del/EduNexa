import React, { useState, useRef } from 'react';
import { CONNECT_DISTRICTS, getInitials } from './connectConstants';
import { connectRequest } from './connectApi';
import {
  ArrowUp,
  Trash2,
  Clock,
  FileText,
  ImagePlus,
  Link2,
  ExternalLink,
  MessageCircle,
  Send,
  X,
  Users,
  Plus,
} from 'lucide-react';

const HASHTAG_FILTERS = [
  'All',
  '#Maths',
  '#PhysicsAL',
  '#Chemistry',
  '#ICT',
  '#English',
  '#Commerce',
  '#Arts',
];

const COMPOSER_SUBJECTS = [
  'Maths',
  'PhysicsAL',
  'Chemistry',
  'ICT',
  'English',
  'Commerce',
  'Arts',
];

function formatRelativeTime(iso) {
  if (!iso) return '';
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  return `${Math.floor(diffHr / 24)}d`;
}

function compressImageToDataUrl(file, maxDimension = 900, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export default function ConnectHomeTab({
  currentUser,
  feedFilter,
  onChangeFeedFilter,
  feedSubject,
  onChangeFeedSubject,
  posts,
  loading,
  circles,
  loadingCircles,
  onCreatePost,
  onDeletePost,
  onToggleLike,
  onToggleFollow,
  onCreateCircle,
  onToggleJoinCircle,
  onPostCommentsCountChange,
  onOpenTeacherProfile,
  onOpenAuth,
  showToast,
}) {
  const imageInputRef = useRef(null);
  const [content, setContent] = useState('');
  const [subjectTag, setSubjectTag] = useState('Maths');
  const [imageUrl, setImageUrl] = useState('');
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [posting, setPosting] = useState(false);

  // Study Circle creation modal (Approved Teachers)
  const [circleModalOpen, setCircleModalOpen] = useState(false);
  const [circleName, setCircleName] = useState('');
  const [circleSubject, setCircleSubject] = useState('Maths');
  const [circleDistrict, setCircleDistrict] = useState(currentUser?.district || 'Colombo');
  const [creatingCircle, setCreatingCircle] = useState(false);

  // Inline comment drawer state per post
  const [openCommentsPostId, setOpenCommentsPostId] = useState(null);
  const [commentsByPost, setCommentsByPost] = useState({});
  const [loadingCommentsId, setLoadingCommentsId] = useState(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const isApprovedTeacher = currentUser?.role === 'TEACHER' && currentUser?.status === 'APPROVED';
  const isPendingTeacher = currentUser?.role === 'TEACHER' && currentUser?.status === 'PENDING';

  const handleSelectImage = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const compressed = await compressImageToDataUrl(file);
      setImageUrl(compressed);
    } catch {
      // ignore invalid image
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmitPost = async (e) => {
    e.preventDefault();
    if (!content.trim() || posting) return;
    try {
      setPosting(true);
      await onCreatePost?.(content.trim(), subjectTag.trim(), imageUrl || '', linkUrl.trim());
      setContent('');
      setImageUrl('');
      setLinkUrl('');
      setShowLinkInput(false);
    } finally {
      setPosting(false);
    }
  };

  const handleSubmitCircle = async (e) => {
    e.preventDefault();
    if (!circleName.trim() || creatingCircle) return;
    try {
      setCreatingCircle(true);
      await onCreateCircle?.({
        name: circleName.trim(),
        subject: circleSubject,
        district: circleDistrict,
      });
      setCircleName('');
      setCircleModalOpen(false);
    } finally {
      setCreatingCircle(false);
    }
  };

  const handleToggleComments = async (postId) => {
    if (openCommentsPostId === postId) {
      setOpenCommentsPostId(null);
      return;
    }
    setOpenCommentsPostId(postId);
    setReplyDraft('');
    try {
      setLoadingCommentsId(postId);
      const res = await connectRequest(`/posts/${postId}/comments`);
      if (res.success) {
        setCommentsByPost((prev) => ({ ...prev, [postId]: res.data || [] }));
      }
    } catch {
      setCommentsByPost((prev) => ({ ...prev, [postId]: [] }));
    } finally {
      setLoadingCommentsId(null);
    }
  };

  const handleSubmitReply = async (e, postId) => {
    e.preventDefault();
    if (!currentUser) {
      onOpenAuth?.('login');
      return;
    }
    const text = replyDraft.trim();
    if (!text || sendingReply) return;
    try {
      setSendingReply(true);
      const res = await connectRequest(`/posts/${postId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ content: text }),
      });
      if (res.success && res.data?.comment) {
        setCommentsByPost((prev) => ({
          ...prev,
          [postId]: [...(prev[postId] || []), res.data.comment],
        }));
        onPostCommentsCountChange?.(postId, res.data.commentsCount);
        setReplyDraft('');
        showToast?.('Reply posted');
      }
    } catch (err) {
      showToast?.(err.message || 'Could not post reply', 'error');
    } finally {
      setSendingReply(false);
    }
  };

  const handleDeleteComment = async (postId, commentId) => {
    try {
      const res = await connectRequest(`/comments/${commentId}`, { method: 'DELETE' });
      if (res.success) {
        setCommentsByPost((prev) => ({
          ...prev,
          [postId]: (prev[postId] || []).filter((c) => c.id !== commentId),
        }));
        if (typeof res.data?.commentsCount === 'number') {
          onPostCommentsCountChange?.(postId, res.data.commentsCount);
        }
        showToast?.('Reply deleted');
      }
    } catch (err) {
      showToast?.(err.message || 'Could not delete comment', 'error');
    }
  };

  return (
    <div className="space-y-4">
      {/* Learning Community Title + All Posts | Following Underline Switcher */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#F5B700]" />
            <h2 className="text-sm font-bold tracking-tight text-[#0F172A]">Learning Community</h2>
          </div>
          {isApprovedTeacher && (
            <button
              type="button"
              onClick={() => setCircleModalOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-[#0F172A]"
            >
              <Plus className="w-3 h-3" />
              <span>New Circle</span>
            </button>
          )}
        </div>

        <div className="flex items-center border-b border-slate-200">
          {[
            { id: 'all', label: 'All Posts' },
            { id: 'following', label: 'Following' },
          ].map((tab) => {
            const active = feedFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeFeedFilter?.(tab.id)}
                className={`flex-1 pb-2 text-xs font-semibold border-b-2 transition-colors ${
                  active
                    ? 'border-[#0F172A] text-[#0F172A]'
                    : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Pending Teacher Review Banner */}
      {isPendingTeacher && (
        <div className="rounded-2xl bg-white border border-slate-200 p-3.5 flex items-center gap-2.5">
          <Clock className="w-4 h-4 text-[#64748B] shrink-0" />
          <p className="text-xs font-medium text-[#0F172A]">
            Your teacher application is under review. You can publish posts &amp; study circles once approved.
          </p>
        </div>
      )}

      {/* Approved Teacher Post Composer (Text + Image + Optional Link + #Subject Tag) */}
      {isApprovedTeacher && (
        <form onSubmit={handleSubmitPost} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
          <textarea
            rows={2}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Share a study tip, past paper question, or class update..."
            className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:bg-white focus:border-[#0F172A] resize-none"
          />

          {imageUrl && (
            <div className="relative inline-block">
              <img
                src={imageUrl}
                alt="Attachment preview"
                className="max-h-36 rounded-xl border border-slate-200 object-cover"
              />
              <button
                type="button"
                onClick={() => setImageUrl('')}
                className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/75 text-white flex items-center justify-center"
                aria-label="Remove image"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {showLinkInput && (
            <input
              type="url"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://... (YouTube, Google Drive, or resource link)"
              className="w-full px-3 py-1.5 rounded-lg bg-[#F8FAFC] border border-slate-200 text-[11px] font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
            />
          )}

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-1 min-w-0">
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="p-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] hover:bg-slate-100 text-[#0F172A] shrink-0"
                title="Attach photo or note"
                aria-label="Attach photo or note"
              >
                <ImagePlus className="w-4 h-4" />
              </button>
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                onChange={handleSelectImage}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => setShowLinkInput((v) => !v)}
                className={`p-1.5 rounded-lg border shrink-0 transition-colors ${
                  showLinkInput || linkUrl
                    ? 'bg-[#0F172A] text-white border-[#0F172A]'
                    : 'bg-[#F8FAFC] text-[#0F172A] border-slate-200 hover:bg-slate-100'
                }`}
                title="Attach resource link"
                aria-label="Attach link"
              >
                <Link2 className="w-4 h-4" />
              </button>
              <select
                value={subjectTag}
                onChange={(e) => setSubjectTag(e.target.value)}
                aria-label="Select subject tag"
                className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] border border-slate-200 text-[11px] font-semibold text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
              >
                {COMPOSER_SUBJECTS.map((s) => (
                  <option key={s} value={s}>
                    #{s}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              disabled={!content.trim() || posting}
              className="px-4 py-1.5 rounded-lg bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-40 transition-colors shrink-0"
            >
              {posting ? 'Posting...' : 'Post'}
            </button>
          </div>
        </form>
      )}

      {/* Horizontal "Join Study Circles" Strip (Real DB Data Only) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
            Join Study Circles
          </h3>
          <span className="text-[11px] font-medium text-[#64748B]">
            {circles.length} {circles.length === 1 ? 'circle' : 'circles'}
          </span>
        </div>

        {loadingCircles ? (
          <div className="py-4 flex justify-center">
            <div className="w-5 h-5 border-2 border-[#0F172A] border-t-transparent rounded-full animate-spin" />
          </div>
        ) : circles.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200 px-4 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[#F8FAFC] border border-slate-200 flex items-center justify-center text-[#64748B] shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0F172A]">No study circles yet</p>
                <p className="text-[11px] text-[#64748B] truncate">
                  Approved teachers can create subject study circles here.
                </p>
              </div>
            </div>
            {isApprovedTeacher && (
              <button
                type="button"
                onClick={() => setCircleModalOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-[#0F172A] text-white text-[11px] font-semibold shrink-0"
              >
                Create
              </button>
            )}
          </div>
        ) : (
          <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1 no-scrollbar">
            {circles.map((circle) => (
              <div
                key={circle.id}
                className="w-48 shrink-0 rounded-2xl bg-white border border-slate-200 p-3.5 flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-1">
                  <span className="inline-block px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-slate-200 text-[10px] font-semibold text-[#0F172A]">
                    #{circle.subject}
                  </span>
                  <h4 className="text-xs font-bold text-[#0F172A] leading-snug line-clamp-2">
                    {circle.name}
                  </h4>
                  <p className="text-[11px] text-[#64748B]">
                    {circle.district} • {circle.membersCount} {circle.membersCount === 1 ? 'member' : 'members'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onToggleJoinCircle?.(circle.id)}
                  className={`w-full py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    circle.isJoined
                      ? 'bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200/70'
                      : 'bg-[#0F172A] hover:bg-slate-800 text-white'
                  }`}
                >
                  {circle.isJoined ? 'Joined' : 'Join'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Hashtag Filter Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
        {HASHTAG_FILTERS.map((tag) => {
          const normalizedCurrent = feedSubject || 'All';
          const active = normalizedCurrent === tag || `#${normalizedCurrent}` === tag;
          return (
            <button
              key={tag}
              type="button"
              onClick={() => onChangeFeedSubject?.(tag)}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap border transition-colors ${
                active
                  ? 'bg-[#0F172A] text-white border-[#0F172A]'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
              }`}
            >
              {tag}
            </button>
          );
        })}
      </div>

      {/* Q&A Post Feed */}
      {loading ? (
        <div className="py-10 flex justify-center">
          <div className="w-6 h-6 border-2 border-[#0F172A] border-t-transparent rounded-full animate-spin" />
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-7 text-center space-y-2.5">
          <div className="w-10 h-10 mx-auto rounded-full bg-[#F8FAFC] border border-slate-200 flex items-center justify-center text-[#64748B]">
            <FileText className="w-4 h-4" />
          </div>
          <p className="text-sm font-bold text-[#0F172A]">
            {feedFilter === 'following'
              ? 'No posts from followed teachers yet'
              : feedSubject && feedSubject !== 'All'
              ? `No posts in ${feedSubject} yet`
              : 'No community posts yet'}
          </p>
          <p className="text-xs text-[#64748B] max-w-xs mx-auto">
            {feedFilter === 'following'
              ? 'Follow approved teachers from Search to see their updates here.'
              : 'Study tips, past paper Q&A, and updates from approved teachers will appear here.'}
          </p>
          {!currentUser && (
            <button
              type="button"
              onClick={() => onOpenAuth?.('register-student')}
              className="mt-1 inline-flex items-center px-4 py-2 rounded-xl bg-[#0F172A] text-white text-xs font-semibold"
            >
              Sign In / Create Account
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {posts.map((post) => {
            const isCommentsOpen = openCommentsPostId === post.id;
            const postComments = commentsByPost[post.id] || [];
            const cleanTag = (post.subjectTag || '').replace(/^#+/, '');

            return (
              <article key={post.id} className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
                {/* Post Header */}
                <div className="flex items-start justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() => post.author?.id && onOpenTeacherProfile?.(post.author)}
                    className="flex items-center gap-2.5 min-w-0 text-left hover:opacity-85 transition-opacity"
                  >
                    {post.author?.avatarUrl ? (
                      <img
                        src={post.author.avatarUrl}
                        alt={post.author.name}
                        className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full bg-slate-100 border border-slate-200 text-[#0F172A] flex items-center justify-center text-xs font-bold shrink-0">
                        {getInitials(post.author?.name)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="text-xs font-bold text-[#0F172A] truncate hover:underline">
                          {post.author?.name}
                        </h3>
                        <span className="px-1.5 py-0.2 rounded bg-[#F8FAFC] border border-slate-200 text-[9px] font-semibold uppercase text-[#64748B]">
                          Teacher
                        </span>
                      </div>
                      <p className="text-[11px] text-[#64748B] truncate">
                        {post.author?.district} • {formatRelativeTime(post.createdAt)}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {cleanTag && (
                      <span className="px-2 py-0.5 rounded-full bg-[#F8FAFC] border border-slate-200 text-[10px] font-semibold text-[#0F172A]">
                        #{cleanTag}
                      </span>
                    )}
                    {post.isOwnPost ? (
                      <button
                        type="button"
                        onClick={() => onDeletePost?.(post.id)}
                        className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100"
                        aria-label="Delete post"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onToggleFollow?.(post.author?.id)}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border transition-colors ${
                          post.isFollowingAuthor
                            ? 'bg-slate-100 text-slate-700 border-slate-200'
                            : 'bg-white text-[#0F172A] border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {post.isFollowingAuthor ? 'Following' : '+ Follow'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Post Content, Optional Image & Optional Link */}
                <p className="text-xs text-[#0F172A] leading-relaxed whitespace-pre-wrap">
                  {post.content}
                </p>

                {post.imageUrl && (
                  <img
                    src={post.imageUrl}
                    alt="Post attachment"
                    className="w-full rounded-xl border border-slate-200 max-h-72 object-cover"
                    loading="lazy"
                  />
                )}

                {post.linkUrl && (
                  <a
                    href={post.linkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 hover:border-slate-300 text-xs font-semibold text-[#0F172A] transition-colors"
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <Link2 className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                      <span className="truncate">{post.linkUrl}</span>
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                  </a>
                )}

                {/* Bottom Action Row: Upvote (ArrowUp) + Comments (MessageCircle) */}
                <div className="pt-2 border-t border-slate-100 flex items-center gap-5">
                  <button
                    type="button"
                    onClick={() => onToggleLike?.(post.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors ${
                      post.isLiked
                        ? 'bg-[#0F172A] text-white border-[#0F172A]'
                        : 'bg-white text-[#64748B] border-slate-200 hover:text-[#0F172A]'
                    }`}
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                    <span>{post.likesCount || 0}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleComments(post.id)}
                    className={`inline-flex items-center gap-1.5 text-xs font-semibold transition-colors ${
                      isCommentsOpen ? 'text-[#0F172A]' : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>{post.commentsCount || 0}</span>
                  </button>
                </div>

                {/* Inline Monochrome Reply Drawer */}
                {isCommentsOpen && (
                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    {loadingCommentsId === post.id ? (
                      <p className="text-[11px] text-[#64748B] text-center py-2">Loading replies...</p>
                    ) : postComments.length === 0 ? (
                      <p className="text-[11px] text-[#64748B] text-center py-1">
                        No replies yet. Start the discussion.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {postComments.map((c) => (
                          <div
                            key={c.id}
                            className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 px-3 py-2 flex items-start justify-between gap-2"
                          >
                            <div className="flex items-start gap-2 min-w-0">
                              {c.author?.avatarUrl ? (
                                <img
                                  src={c.author.avatarUrl}
                                  alt={c.author.name}
                                  className="w-6 h-6 rounded-full object-cover border border-slate-200 shrink-0 mt-0.5"
                                />
                              ) : (
                                <div className="w-6 h-6 rounded-full bg-white border border-slate-200 text-[#0F172A] flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">
                                  {getInitials(c.author?.name)}
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-[11px] font-bold text-[#0F172A]">
                                    {c.author?.name}
                                  </span>
                                  <span className="text-[9px] font-semibold uppercase px-1.5 py-0.2 rounded bg-white border border-slate-200 text-[#64748B]">
                                    {c.author?.role === 'TEACHER' ? 'Teacher' : 'Student'}
                                  </span>
                                  <span className="text-[10px] text-[#64748B]">
                                    {formatRelativeTime(c.createdAt)}
                                  </span>
                                </div>
                                <p className="text-xs text-[#0F172A] mt-0.5 leading-snug break-words">
                                  {c.content}
                                </p>
                              </div>
                            </div>
                            {c.isOwnComment && (
                              <button
                                type="button"
                                onClick={() => handleDeleteComment(post.id, c.id)}
                                className="p-1 rounded text-[#64748B] hover:text-[#0F172A]"
                                aria-label="Delete reply"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    <form
                      onSubmit={(e) => handleSubmitReply(e, post.id)}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        value={replyDraft}
                        onChange={(e) => setReplyDraft(e.target.value)}
                        onFocus={() => {
                          if (!currentUser) onOpenAuth?.('login');
                        }}
                        placeholder={currentUser ? 'Write a reply...' : 'Sign in to reply...'}
                        className="flex-1 px-3 py-1.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
                      />
                      <button
                        type="submit"
                        disabled={sendingReply || (currentUser && !replyDraft.trim())}
                        className="p-2 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white disabled:opacity-40"
                        aria-label="Send reply"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Lightweight Monochrome Create Study Circle Modal (Approved Teachers Only) */}
      {circleModalOpen && (
        <div
          onClick={() => setCircleModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-xl"
          >
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0F172A]">Create Study Circle</h3>
              <button
                type="button"
                onClick={() => setCircleModalOpen(false)}
                className="p-1 rounded-lg text-[#64748B] hover:text-[#0F172A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitCircle} className="p-4 space-y-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#0F172A]">Circle Name *</label>
                <input
                  type="text"
                  required
                  value={circleName}
                  onChange={(e) => setCircleName(e.target.value)}
                  placeholder="e.g. 2026 A/L Physics Past Paper Circle"
                  className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#0F172A]">Subject</label>
                  <select
                    value={circleSubject}
                    onChange={(e) => setCircleSubject(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                  >
                    {COMPOSER_SUBJECTS.map((s) => (
                      <option key={s} value={s}>#{s}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#0F172A]">District</label>
                  <select
                    value={circleDistrict}
                    onChange={(e) => setCircleDistrict(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                  >
                    {CONNECT_DISTRICTS.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="submit"
                disabled={!circleName.trim() || creatingCircle}
                className="w-full py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-40"
              >
                {creatingCircle ? 'Creating...' : 'Create Study Circle'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

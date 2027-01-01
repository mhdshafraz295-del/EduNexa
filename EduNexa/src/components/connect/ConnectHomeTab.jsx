import React, { useState, useMemo, useRef, lazy, Suspense } from 'react';
import { CONNECT_DISTRICTS, getInitials } from './connectConstants';
import { connectRequest } from './connectApi';
import BannerPeekCarousel from '../common/BannerPeekCarousel';

const ConnectCircleChatModal = lazy(() => import('./ConnectCircleChatModal'));
import {
  ArrowUp,
  Trash2,
  Clock,
  FileText,
  Link2,
  ExternalLink,
  MessageCircle,
  Send,
  X,
  Users,
  Plus,
  SmilePlus,
  Play,
  Video,
  Globe,
  Search,
  Star,
  Bookmark,
  BookOpen,
} from 'lucide-react';

const DEFAULT_SUBJECTS = [
  'Maths',
  'PhysicsAL',
  'Chemistry',
  'ICT',
  'English',
  'Commerce',
  'Arts',
];

const CUSTOM_SUBJECT_VALUE = '__custom__';

const REACTION_EMOJIS = ['👍', '❤️', '💡', '🙏'];

function cleanSubjectLabel(raw) {
  return String(raw || '')
    .trim()
    .replace(/^#+/, '')
    .replace(/\s+/g, ' ')
    .slice(0, 60);
}

function formatRelativeTime(iso) {
  if (!iso) return '';
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  return `${Math.floor(diffHr / 24)}d`;
}

/**
 * Safely classifies any http/https URL (blocks javascript:/data: schemes).
 */
function classifyLink(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return null;

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const href = parsed.toString();

  // YouTube
  let videoId = '';
  if (host === 'youtu.be') {
    videoId = parsed.pathname.replace(/^\/+/, '').split('/')[0] || '';
  } else if (host === 'youtube.com' || host === 'm.youtube.com') {
    if (parsed.pathname === '/watch') {
      videoId = parsed.searchParams.get('v') || '';
    } else if (parsed.pathname.startsWith('/shorts/')) {
      videoId = parsed.pathname.split('/')[2] || '';
    } else if (parsed.pathname.startsWith('/embed/')) {
      videoId = parsed.pathname.split('/')[2] || '';
    }
  }
  if (/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return { type: 'youtube', href, host, videoId, label: 'YouTube Video • Watch' };
  }

  // Google Drive / Docs / PDF
  if (
    host === 'drive.google.com' ||
    host === 'docs.google.com' ||
    parsed.pathname.toLowerCase().endsWith('.pdf')
  ) {
    return { type: 'document', href, host, label: 'Document / Notes' };
  }

  // Live Class (Zoom / Google Meet / Teams)
  if (
    host.endsWith('zoom.us') ||
    host === 'meet.google.com' ||
    host === 'teams.microsoft.com'
  ) {
    return { type: 'live', href, host, label: 'Live Class Link' };
  }

  return { type: 'web', href, host, label: host };
}

function LinkPreviewCard({ rawUrl }) {
  const info = classifyLink(rawUrl);
  if (!info) return null;

  if (info.type === 'youtube') {
    return (
      <a
        href={info.href}
        target="_blank"
        rel="noopener noreferrer"
        className="block rounded-xl border border-slate-200 overflow-hidden bg-slate-50 hover:border-slate-300 transition-colors"
      >
        <div className="relative aspect-video bg-slate-200">
          <img
            src={`https://img.youtube.com/vi/${info.videoId}/hqdefault.jpg`}
            alt="YouTube video preview"
            className="w-full h-full object-cover"
            loading="lazy"
          />
          <div className="absolute inset-0 flex items-center justify-center bg-black/15">
            <span className="w-11 h-11 rounded-full bg-[#0F172A]/85 text-white flex items-center justify-center shadow-md">
              <Play className="w-4 h-4 fill-current ml-0.5" />
            </span>
          </div>
        </div>
        <div className="px-3 py-2.5 flex items-center justify-between gap-2.5 bg-white border-t border-slate-200">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-[#0F172A] truncate">{info.label}</p>
            <p className="text-[11px] text-[#64748B] truncate">{info.host}</p>
          </div>
          <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 group-hover:bg-emerald-700 text-white text-xs font-bold shrink-0 transition-colors">
            <span>Open</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </span>
        </div>
      </a>
    );
  }

  const Icon =
    info.type === 'document' ? FileText : info.type === 'live' ? Video : Globe;

  return (
    <a
      href={info.href}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex items-center gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/90 hover:bg-slate-100/80 hover:border-slate-300 transition-colors"
    >
      <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-[#0F172A] shrink-0 shadow-2xs">
        <Icon className="w-4 h-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold text-[#0F172A] truncate">{info.label}</p>
        <p className="text-[11px] text-[#64748B] truncate">{info.href}</p>
      </div>
      <span className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 group-hover:bg-emerald-700 text-white text-xs font-bold shrink-0 shadow-2xs transition-colors">
        <span>Open</span>
        <ExternalLink className="w-3.5 h-3.5" />
      </span>
    </a>
  );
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
  onToggleReaction,
  onToggleBookmark,
  onOpenNotesVault,
  onToggleFollow,
  onCreateCircle,
  onToggleJoinCircle,
  onPostCommentsCountChange,
  onOpenTeacherProfile,
  onOpenAuth,
  showToast,
}) {
  // Build dynamic subject list: user's profile subjects -> defaults -> unique subjects from loaded posts
  const dynamicSubjects = useMemo(() => {
    const seen = new Set();
    const list = [];
    const addSubject = (raw) => {
      const cleaned = cleanSubjectLabel(raw);
      if (!cleaned) return;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      list.push(cleaned);
    };

    if (currentUser?.subjects) {
      String(currentUser.subjects)
        .split(',')
        .forEach(addSubject);
    }
    DEFAULT_SUBJECTS.forEach(addSubject);
    if (Array.isArray(posts)) {
      posts.forEach((p) => addSubject(p.subjectTag));
    }
    if (feedSubject && feedSubject !== 'All') {
      addSubject(feedSubject);
    }
    return list;
  }, [currentUser?.subjects, posts, feedSubject]);

  const replyInputRef = useRef(null);
  const [feedSearchQuery, setFeedSearchQuery] = useState('');

  const [content, setContent] = useState('');
  const [subjectTag, setSubjectTag] = useState(() => dynamicSubjects[0] || 'Maths');
  const [customSubject, setCustomSubject] = useState('');
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [posting, setPosting] = useState(false);

  // Study Circle creation & group chat modal
  const [circleModalOpen, setCircleModalOpen] = useState(false);
  const [activeChatCircle, setActiveChatCircle] = useState(null);
  const [circleSeenTick, setCircleSeenTick] = useState(0);

  const hasUnreadCircleMessage = (circle) => {
    if (!circle?.isJoined || !circle?.lastMessageAt) return false;
    try {
      const seenIso = localStorage.getItem(`connect_circle_seen_${circle.id}`);
      if (!seenIso) return true;
      return new Date(circle.lastMessageAt).getTime() > new Date(seenIso).getTime();
    } catch {
      return false;
    }
  };

  const openCircleChat = (circle) => {
    try {
      localStorage.setItem(`connect_circle_seen_${circle.id}`, new Date().toISOString());
    } catch {}
    setCircleSeenTick((n) => n + 1);
    setActiveChatCircle(circle);
  };
  const [circleName, setCircleName] = useState('');
  const [circleSubject, setCircleSubject] = useState(() => dynamicSubjects[0] || 'Maths');
  const [circleDistrict, setCircleDistrict] = useState(currentUser?.district || 'Colombo');
  const [creatingCircle, setCreatingCircle] = useState(false);

  // Inline comment thread & reaction picker state
  const [openCommentsPostId, setOpenCommentsPostId] = useState(null);
  const [openReactionPickerId, setOpenReactionPickerId] = useState(null);
  const [commentsByPost, setCommentsByPost] = useState({});
  const [loadingCommentsId, setLoadingCommentsId] = useState(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const isApprovedTeacher = currentUser?.role === 'TEACHER' && currentUser?.status === 'APPROVED';
  const isPendingTeacher = currentUser?.role === 'TEACHER' && currentUser?.status === 'PENDING';
  const canPostQuestion = Boolean(currentUser) && !isPendingTeacher && currentUser?.status !== 'REJECTED';

  const composerLinkPreview = linkUrl.trim() ? classifyLink(linkUrl) : null;

  const handleSubmitPost = async (e) => {
    e.preventDefault();
    if (!content.trim() || posting) return;
    if (linkUrl.trim() && !composerLinkPreview) {
      showToast?.('Please enter a valid http:// or https:// link', 'error');
      return;
    }
    const resolvedSubject =
      subjectTag === CUSTOM_SUBJECT_VALUE
        ? cleanSubjectLabel(customSubject)
        : cleanSubjectLabel(subjectTag);

    if (subjectTag === CUSTOM_SUBJECT_VALUE && !resolvedSubject) {
      showToast?.('Please enter a custom subject tag', 'error');
      return;
    }

    try {
      setPosting(true);
      await onCreatePost?.(content.trim(), resolvedSubject, linkUrl.trim());
      setContent('');
      setLinkUrl('');
      setShowLinkInput(false);
      if (subjectTag === CUSTOM_SUBJECT_VALUE && resolvedSubject) {
        setSubjectTag(resolvedSubject);
        setCustomSubject('');
      }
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
    setTimeout(() => {
      if (replyInputRef.current) {
        replyInputRef.current.focus();
        replyInputRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    }, 80);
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

  const handleSendReply = async (e, postId) => {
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
      if (res.success && res.data) {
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
      if (res.success && res.data) {
        setCommentsByPost((prev) => ({
          ...prev,
          [postId]: (prev[postId] || []).filter((c) => c.id !== commentId),
        }));
        onPostCommentsCountChange?.(postId, res.data.commentsCount);
        showToast?.('Reply deleted');
      }
    } catch (err) {
      showToast?.(err.message || 'Could not delete reply', 'error');
    }
  };

  const filteredPosts = useMemo(() => {
    const q = feedSearchQuery.trim().toLowerCase().replace(/^#+/, '');
    if (!q) return posts;
    return posts.filter((p) => {
      const contentMatch = (p.content || '').toLowerCase().includes(q);
      const subjectMatch = (p.subjectTag || '').toLowerCase().includes(q);
      const authorMatch = (p.author?.name || '').toLowerCase().includes(q);
      const districtMatch = (p.author?.district || '').toLowerCase().includes(q);
      return contentMatch || subjectMatch || authorMatch || districtMatch;
    });
  }, [posts, feedSearchQuery]);

  const examDaysLeft = useMemo(() => {
    if (!currentUser?.examLabel || !currentUser?.examDate) return null;
    const target = new Date(`${currentUser.examDate}T00:00:00`).getTime();
    if (isNaN(target)) return null;
    return Math.ceil((target - Date.now()) / 86400000);
  }, [currentUser?.examLabel, currentUser?.examDate]);

  return (
    <div className="space-y-4">
      {/* Slim Monochrome Exam Countdown Strip */}
      {examDaysLeft !== null && (
        <div className="rounded-xl bg-[#0F172A] text-white px-3.5 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-1.5 h-1.5 rounded-full bg-[#F5B700] shrink-0" />
            <span className="text-xs font-bold truncate">{currentUser.examLabel}</span>
          </div>
          <span className="text-[11px] font-semibold text-slate-200 shrink-0 tabular-nums">
            {examDaysLeft > 0
              ? `${examDaysLeft} day${examDaysLeft === 1 ? '' : 's'} left`
              : examDaysLeft === 0
              ? 'Exam Day!'
              : 'Completed'}
          </span>
        </div>
      )}

      {/* Pure-Image Auto-Scrolling Peek Banner Carousel (CONNECT + BOTH) */}
      <BannerPeekCarousel target="CONNECT" />

      {/* Row 1: Full Learning Community Title + Notes Vault Button */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <h2 className="text-base font-bold text-[#0F172A] tracking-tight whitespace-nowrap">
            Learning Community
          </h2>
          <span className="w-1.5 h-1.5 rounded-full bg-[#F5B700] shrink-0" />
        </div>

        <button
          type="button"
          onClick={() => onOpenNotesVault?.()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-slate-300 text-xs font-semibold text-[#0F172A] transition-colors shrink-0"
        >
          <BookOpen className="w-3.5 h-3.5 text-[#0F172A]" />
          <span>Notes Vault</span>
        </button>
      </div>

      {/* Row 2: Full-Width Feed Switcher + Compact Search Bar */}
      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white border border-slate-200">
          {[
            { id: 'all', label: 'All Q&A' },
            { id: 'following', label: 'Following' },
          ].map((tab) => {
            const active = feedFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeFeedFilter?.(tab.id)}
                className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  active ? 'bg-[#0F172A] text-white' : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={feedSearchQuery}
            onChange={(e) => setFeedSearchQuery(e.target.value)}
            placeholder="Search posts, topics, or #subject..."
            className="w-full h-10 pl-9 pr-8 rounded-xl bg-white border border-slate-200 text-xs font-medium text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:border-[#0F172A]"
          />
          {feedSearchQuery && (
            <button
              type="button"
              onClick={() => setFeedSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#0F172A]"
              aria-label="Clear feed search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Pending Teacher Banner */}
      {isPendingTeacher && (
        <div className="rounded-2xl bg-white border border-slate-200 p-4 flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#F8FAFC] border border-slate-200 flex items-center justify-center shrink-0">
            <Clock className="w-4 h-4 text-[#0F172A]" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#0F172A]">Teacher Application Pending Review</p>
            <p className="text-[11px] text-[#64748B] mt-0.5 leading-relaxed">
              Once approved by EduNexa, your verified badge will appear on all Q&amp;A answers and study circles.
            </p>
          </div>
        </div>
      )}

      {/* Text-First Q&A Composer (Students & Approved Teachers) */}
      {canPostQuestion ? (
        <form
          onSubmit={handleSubmitPost}
          className="rounded-2xl bg-white border border-slate-200 p-3.5 space-y-2.5"
        >
          <div className="flex items-start gap-2.5">
            {currentUser.avatarUrl ? (
              <img
                src={currentUser.avatarUrl}
                alt={currentUser.name}
                loading="lazy"
                decoding="async"
                className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0 mt-0.5"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 text-[#0F172A] flex items-center justify-center text-[11px] font-bold shrink-0 mt-0.5">
                {getInitials(currentUser.name)}
              </div>
            )}
            <textarea
              rows={2}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Ask a question or share a quick tip..."
              className="flex-1 px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:bg-white focus:border-[#0F172A] resize-none"
            />
          </div>

          {showLinkInput && (
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <input
                  type="url"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="Paste YouTube, Drive, Zoom, or website link..."
                  className="flex-1 px-3 py-1.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:bg-white focus:border-[#0F172A]"
                />
                <button
                  type="button"
                  onClick={() => {
                    setLinkUrl('');
                    setShowLinkInput(false);
                  }}
                  className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100"
                  aria-label="Remove link"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {composerLinkPreview && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F8FAFC] border border-slate-200 text-[10px] font-semibold text-[#0F172A]">
                  <Link2 className="w-3 h-3 text-[#64748B]" />
                  <span>{composerLinkPreview.label}</span>
                </div>
              )}
            </div>
          )}

          {subjectTag === CUSTOM_SUBJECT_VALUE && (
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#64748B]">
                  #
                </span>
                <input
                  type="text"
                  value={customSubject}
                  onChange={(e) => setCustomSubject(e.target.value)}
                  placeholder="e.g. PoliticalScience, IslamicCiv..."
                  className="w-full pl-6 pr-3 py-1.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:bg-white focus:border-[#0F172A]"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setCustomSubject('');
                  setSubjectTag(dynamicSubjects[0] || 'Maths');
                }}
                className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100"
                aria-label="Cancel custom subject"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => setShowLinkInput((v) => !v)}
                className={`p-1.5 rounded-lg border transition-colors ${
                  showLinkInput || linkUrl
                    ? 'bg-[#0F172A] text-white border-[#0F172A]'
                    : 'bg-[#F8FAFC] text-[#64748B] border-slate-200 hover:text-[#0F172A]'
                }`}
                aria-label="Attach link"
                title="Attach YouTube, Drive, Zoom, or website link"
              >
                <Link2 className="w-3.5 h-3.5" />
              </button>

              <select
                value={subjectTag}
                onChange={(e) => setSubjectTag(e.target.value)}
                aria-label="Select subject tag"
                className="max-w-[165px] truncate px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] border border-slate-200 text-[11px] font-semibold text-[#0F172A] focus:outline-none focus:border-[#0F172A]"
              >
                {dynamicSubjects.map((s) => (
                  <option key={s} value={s}>
                    #{s}
                  </option>
                ))}
                <option value={CUSTOM_SUBJECT_VALUE}>+ Custom Subject</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={!content.trim() || posting}
              className="px-4 py-1.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-40 transition-colors shrink-0 inline-flex items-center gap-1.5"
            >
              <Send className="w-3 h-3" />
              <span>{posting ? 'Posting...' : 'Post'}</span>
            </button>
          </div>
        </form>
      ) : !currentUser ? (
        <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3 flex items-center justify-between gap-3">
          <p className="text-xs text-[#64748B]">
            Have a study question? Sign in to ask teachers &amp; peers.
          </p>
          <button
            type="button"
            onClick={() => onOpenAuth?.('login')}
            className="px-3 py-1.5 rounded-xl bg-[#0F172A] text-white text-[11px] font-semibold shrink-0"
          >
            Sign In
          </button>
        </div>
      ) : null}

      {/* Horizontal "Join Study Circles" Section (mobile/tablet only; desktop shows in Right Sidebar) */}
      <div className="space-y-2 lg:hidden">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
            Join Study Circles
          </h3>
          {isApprovedTeacher && (
            <button
              type="button"
              onClick={() => setCircleModalOpen(true)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F172A] hover:underline"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Circle</span>
            </button>
          )}
        </div>

        {loadingCircles ? (
          <div className="py-4 flex justify-center">
            <div className="w-5 h-5 border-2 border-[#0F172A] border-t-transparent rounded-full animate-spin" />
          </div>
        ) : circles.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-4 text-center space-y-1">
            <p className="text-xs font-bold text-[#0F172A]">No study circles yet</p>
            <p className="text-[11px] text-[#64748B]">
              {isApprovedTeacher
                ? 'Create a subject study circle for students to join.'
                : 'Approved teachers can create subject study circles here.'}
            </p>
          </div>
        ) : (
          <div
            data-seen-tick={circleSeenTick}
            className="flex items-stretch gap-2.5 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {circles.map((circle) => {
              const circleHasUnread = hasUnreadCircleMessage(circle);
              return (
              <div
                key={circle.id}
                className="w-72 shrink-0 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex flex-col justify-between gap-3"
              >
                <div
                  onClick={() => {
                    if (circle.isJoined) openCircleChat(circle);
                  }}
                  className={`flex items-start gap-3 ${circle.isJoined ? 'cursor-pointer' : ''}`}
                >
                  {/* Circle Logo / Creator DP */}
                  <div className="relative w-11 h-11 rounded-xl shrink-0">
                    {circle.creator?.avatarUrl ? (
                      <>
                        <img
                          src={circle.creator.avatarUrl}
                          alt={circle.name}
                          loading="lazy"
                          decoding="async"
                          className="w-11 h-11 rounded-xl object-cover border border-slate-200"
                        />
                        <span
                          className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#F5B700] ring-2 ring-white"
                          title="Verified Teacher Circle"
                        />
                      </>
                    ) : (
                      <div className="w-11 h-11 rounded-xl bg-[#0F172A] text-white font-bold text-sm flex items-center justify-center">
                        {getInitials(circle.name)}
                      </div>
                    )}
                  </div>

                  {/* Title, Subtitle & Top-Right Subject + Member Cluster */}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-sm font-bold text-[#0F172A] line-clamp-1 leading-tight">
                        {circle.name}
                      </h4>
                      <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                        {circleHasUnread && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[9px] font-bold text-emerald-700">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            New
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#64748B]">
                          <Users className="w-3 h-3" />
                          {circle.membersCount || 0}
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-[#64748B] truncate">
                      {circle.district} • {circle.creator?.name || 'Teacher'}
                    </p>
                    <div className="pt-0.5">
                      <span className="inline-block px-2 py-0.5 rounded-md bg-[#F8FAFC] border border-slate-200 text-[10px] font-semibold text-[#64748B] max-w-full truncate">
                        #{circle.subject}
                      </span>
                    </div>
                  </div>
                </div>

                {circle.isJoined ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openCircleChat(circle)}
                      className="flex-1 h-9 rounded-xl text-xs font-semibold bg-[#0F172A] hover:bg-slate-800 text-white transition-colors inline-flex items-center justify-center gap-1.5"
                    >
                      {circleHasUnread && (
                        <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                      )}
                      <span>Open Chat</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleJoinCircle?.(circle.id)}
                      className="h-9 px-3.5 rounded-xl text-xs font-semibold border border-slate-200 bg-[#F8FAFC] text-[#0F172A] hover:bg-slate-100 transition-colors shrink-0"
                    >
                      Joined
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onToggleJoinCircle?.(circle.id)}
                    className="w-full h-9 rounded-xl text-xs font-semibold bg-[#0F172A] hover:bg-slate-800 text-white transition-colors"
                  >
                    Join Circle
                  </button>
                )}
              </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Text-First Q&A Feed */}
      {loading ? (
        <div className="py-10 flex justify-center">
          <div className="w-6 h-6 border-2 border-[#0F172A] border-t-transparent rounded-full animate-spin" />
        </div>
      ) : filteredPosts.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-7 text-center space-y-2.5">
          <div className="w-10 h-10 mx-auto rounded-full bg-[#F8FAFC] border border-slate-200 flex items-center justify-center text-[#64748B]">
            <FileText className="w-4 h-4" />
          </div>
          <p className="text-sm font-bold text-[#0F172A]">
            {feedSearchQuery.trim()
              ? `No posts matching "${feedSearchQuery.trim()}"`
              : feedFilter === 'following'
              ? 'No posts from teachers you follow'
              : 'No questions or tips yet'}
          </p>
          <p className="text-xs text-[#64748B] max-w-xs mx-auto">
            {feedSearchQuery.trim()
              ? 'Try another keyword or clear your search.'
              : feedFilter === 'following'
              ? 'Follow approved teachers from Search to see their updates here.'
              : 'Ask a study question or share a helpful tip to start the conversation.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredPosts.map((post) => {
            const isCommentsOpen = openCommentsPostId === post.id;
            const isPickerOpen = openReactionPickerId === post.id;
            const postComments = commentsByPost[post.id] || [];
            const cleanTag = (post.subjectTag || '').replace(/^#+/, '');
            const isAuthorTeacher = post.author?.role === 'TEACHER';
            const reactions = Array.isArray(post.reactions) ? post.reactions : [];

            return (
              <article
                key={post.id}
                className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3"
              >
                {/* Q&A Header (Large Avatar + Clean 2-Row Meta + Dedicated Hashtag Row) */}
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      if (isAuthorTeacher && post.author?.id) {
                        onOpenTeacherProfile?.(post.author);
                      }
                    }}
                    className={`shrink-0 ${
                      isAuthorTeacher ? 'hover:opacity-90 transition-opacity cursor-pointer' : 'cursor-default'
                    }`}
                    aria-label={`View ${post.author?.name || 'author'} profile`}
                  >
                    {post.author?.avatarUrl ? (
                      <img
                        src={post.author.avatarUrl}
                        alt={post.author.name}
                        loading="lazy"
                        decoding="async"
                        className="w-12 h-12 sm:w-14 sm:h-14 rounded-full object-cover ring-2 ring-slate-100 border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-slate-100 ring-2 ring-slate-100 border border-slate-200 text-[#0F172A] flex items-center justify-center text-sm font-bold shrink-0">
                        {getInitials(post.author?.name)}
                      </div>
                    )}
                  </button>

                  <div className="min-w-0 flex-1 space-y-1">
                    {/* Row 1: Full Teacher Name + Follow/Delete Action */}
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (isAuthorTeacher && post.author?.id) {
                            onOpenTeacherProfile?.(post.author);
                          }
                        }}
                        className={`min-w-0 flex-1 text-left ${
                          isAuthorTeacher ? 'cursor-pointer' : 'cursor-default'
                        }`}
                      >
                        <h3
                          className={`text-sm font-bold text-slate-900 truncate leading-tight ${
                            isAuthorTeacher ? 'hover:underline' : ''
                          }`}
                        >
                          {post.author?.name}
                        </h3>
                      </button>

                      <div className="shrink-0 flex items-center gap-1">
                        {post.isOwnPost ? (
                          <button
                            type="button"
                            onClick={() => onDeletePost?.(post.id)}
                            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100 cursor-pointer"
                            aria-label="Delete post"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ) : isAuthorTeacher ? (
                          <button
                            type="button"
                            onClick={() => onToggleFollow?.(post.author?.id)}
                            className={`px-3 py-1 rounded-full text-[11px] font-semibold border transition-colors shrink-0 cursor-pointer ${
                              post.isFollowingAuthor
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-white text-[#0F172A] border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            {post.isFollowingAuthor ? 'Following' : '+ Follow'}
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {/* Row 2: Inline Role Badge + Star Rating + Full District + Time */}
                    <div className="flex items-center flex-wrap gap-x-1.5 gap-y-1 text-xs text-[#64748B]">
                      {isAuthorTeacher ? (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#F8FAFC] border border-slate-200 text-[10px] font-bold uppercase text-[#0F172A] shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#F5B700]" />
                          Teacher
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded bg-[#F8FAFC] border border-slate-200 text-[10px] font-semibold uppercase text-[#64748B] shrink-0">
                          Student
                        </span>
                      )}

                      {isAuthorTeacher && post.author?.reviewsCount > 0 && post.author?.avgRating && (
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#0F172A] shrink-0">
                          <Star className="w-3 h-3 fill-[#F5B700] text-[#F5B700]" />
                          {Number(post.author.avgRating).toFixed(1)}
                        </span>
                      )}

                      {post.author?.district && (
                        <span className="text-[11px] font-medium text-[#64748B]">
                          {post.author.district}
                        </span>
                      )}
                      <span className="text-[11px] text-slate-400">•</span>
                      <span className="text-[11px] text-[#64748B]">
                        {formatRelativeTime(post.createdAt)}
                      </span>
                    </div>

                    {/* Row 3: Dedicated Subject Hashtag Pill (never squeezes name or district) */}
                    {cleanTag && (
                      <div className="pt-0.5">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#F8FAFC] border border-slate-200 text-[10px] font-semibold text-[#0F172A]">
                          #{cleanTag}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Clean Text Content */}
                <p className="text-[13px] text-[#0F172A] leading-relaxed whitespace-pre-wrap break-words">
                  {post.content}
                </p>

                {/* Universal Safe Monochrome Link Preview Card */}
                {post.linkUrl && <LinkPreviewCard rawUrl={post.linkUrl} />}

                {/* Active Emoji Reaction Pills */}
                {reactions.length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {reactions.map((r) => (
                      <button
                        key={r.emoji}
                        type="button"
                        onClick={() => onToggleReaction?.(post.id, r.emoji)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs border transition-colors ${
                          r.reacted
                            ? 'border-[#0F172A] bg-slate-200/70 text-[#0F172A] font-semibold'
                            : 'border-slate-200 bg-slate-100 text-[#0F172A] hover:border-slate-300'
                        }`}
                      >
                        <span>{r.emoji}</span>
                        <span className="text-[11px]">{r.count}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Monochrome Action Row: Upvote + React + Reply */}
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 relative">
                  <div className="flex items-center gap-3">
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

                    {/* Emoji Reaction Picker Trigger */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenReactionPickerId((prev) => (prev === post.id ? null : post.id))
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-semibold text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100 transition-colors"
                        aria-label="React with emoji"
                      >
                        <SmilePlus className="w-3.5 h-3.5" />
                        <span>React</span>
                      </button>

                      {isPickerOpen && (
                        <>
                          <div
                            className="fixed inset-0 z-20"
                            onClick={() => setOpenReactionPickerId(null)}
                          />
                          <div className="absolute left-0 bottom-9 z-30 flex items-center gap-1 px-2 py-1.5 rounded-full bg-white border border-slate-200 shadow-lg">
                            {REACTION_EMOJIS.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => {
                                  setOpenReactionPickerId(null);
                                  onToggleReaction?.(post.id, emoji);
                                }}
                                className="w-7 h-7 rounded-full hover:bg-slate-100 flex items-center justify-center text-sm transition-transform hover:scale-110"
                                aria-label={`React ${emoji}`}
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleComments(post.id)}
                      className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-semibold transition-colors ${
                        isCommentsOpen
                          ? 'bg-slate-100 text-[#0F172A]'
                          : 'text-[#64748B] hover:text-[#0F172A]'
                      }`}
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>{post.commentsCount || 0}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleBookmark?.({ postId: post.id })}
                    className={`p-1.5 rounded-full transition-colors ${
                      post.isBookmarked
                        ? 'text-[#0F172A] bg-slate-100'
                        : 'text-[#64748B] hover:text-[#0F172A] hover:bg-slate-100'
                    }`}
                    aria-label={post.isBookmarked ? 'Remove bookmark' : 'Save post'}
                    title={post.isBookmarked ? 'Saved' : 'Save post'}
                  >
                    <Bookmark
                      className={`w-3.5 h-3.5 ${post.isBookmarked ? 'fill-[#0F172A]' : ''}`}
                    />
                  </button>
                </div>

                {/* Inline Chat-Style Threaded Replies */}
                {isCommentsOpen && (
                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    {loadingCommentsId === post.id ? (
                      <p className="text-[11px] text-[#64748B] text-center py-2">Loading replies...</p>
                    ) : postComments.length === 0 ? (
                      <p className="text-[11px] text-[#64748B] text-center py-1">
                        No replies yet. Be the first to answer.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {postComments.map((c) => {
                          const isReplyTeacher = c.author?.role === 'TEACHER';
                          return (
                            <div
                              key={c.id}
                              className={`rounded-2xl px-3 py-2 flex items-start justify-between gap-2 border ${
                                isReplyTeacher
                                  ? 'bg-white border-slate-300'
                                  : 'bg-[#F8FAFC] border-slate-200/80'
                              }`}
                            >
                              <div className="flex items-start gap-2 min-w-0">
                                {c.author?.avatarUrl ? (
                                  <img
                                    src={c.author.avatarUrl}
                                    alt={c.author.name}
                                    loading="lazy"
                                    decoding="async"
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
                                    {isReplyTeacher ? (
                                      <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase px-1.5 py-0.2 rounded bg-[#F8FAFC] border border-slate-200 text-[#0F172A]">
                                        <span className="w-1.5 h-1.5 rounded-full bg-[#F5B700]" />
                                        Teacher
                                      </span>
                                    ) : (
                                      <span className="text-[9px] font-semibold uppercase px-1.5 py-0.2 rounded bg-white border border-slate-200 text-[#64748B]">
                                        Student
                                      </span>
                                    )}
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
                          );
                        })}
                      </div>
                    )}

                    <form
                      onSubmit={(e) => handleSendReply(e, post.id)}
                      className="flex items-center gap-2 pt-1"
                    >
                      <input
                        ref={replyInputRef}
                        type="text"
                        value={replyDraft}
                        onChange={(e) => setReplyDraft(e.target.value)}
                        placeholder={currentUser ? 'Write a reply...' : 'Sign in to reply...'}
                        onFocus={() => {
                          if (!currentUser) onOpenAuth?.('login');
                        }}
                        className="flex-1 px-3 py-1.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:bg-white focus:border-[#0F172A]"
                      />
                      <button
                        type="submit"
                        disabled={!replyDraft.trim() || sendingReply}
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

      {/* Lazy-Loaded Study Circle Group Chat Modal */}
      {activeChatCircle && (
        <Suspense fallback={null}>
          <ConnectCircleChatModal
            circle={activeChatCircle}
            currentUser={currentUser}
            onClose={() => {
              try {
                localStorage.setItem(
                  `connect_circle_seen_${activeChatCircle.id}`,
                  new Date().toISOString()
                );
              } catch {}
              setCircleSeenTick((n) => n + 1);
              setActiveChatCircle(null);
            }}
            onOpenTeacherProfile={onOpenTeacherProfile}
            showToast={showToast}
          />
        </Suspense>
      )}

      {/* Create Study Circle Modal (Approved Teachers) */}
      {circleModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
          onClick={() => setCircleModalOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 p-4 space-y-3.5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
              <h3 className="text-sm font-bold text-[#0F172A]">Create Study Circle</h3>
              <button
                type="button"
                onClick={() => setCircleModalOpen(false)}
                className="p-1 rounded-lg text-[#64748B] hover:text-[#0F172A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitCircle} className="space-y-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#0F172A]">Circle Name</label>
                <input
                  type="text"
                  required
                  value={circleName}
                  onChange={(e) => setCircleName(e.target.value)}
                  placeholder="e.g. 2026 A/L Physics Revision"
                  className="w-full px-3 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0F172A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#0F172A]">Subject</label>
                  <select
                    value={circleSubject}
                    onChange={(e) => setCircleSubject(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                  >
                    {dynamicSubjects.map((s) => (
                      <option key={s} value={s}>
                        #{s}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#0F172A]">District</label>
                  <select
                    value={circleDistrict}
                    onChange={(e) => setCircleDistrict(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-medium text-[#0F172A]"
                  >
                    {CONNECT_DISTRICTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                disabled={!circleName.trim() || creatingCircle}
                className="w-full py-2.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-40"
              >
                {creatingCircle ? 'Creating...' : 'Create Circle'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

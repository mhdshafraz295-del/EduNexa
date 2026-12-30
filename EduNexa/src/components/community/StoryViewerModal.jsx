import React, { useEffect, useRef, useState } from 'react';
import { X, Send, Trash2, Clock, ChevronLeft, ChevronRight, CheckCircle2, Eye, ChevronUp } from 'lucide-react';
import { apiRequest } from '../../services/api';
import ProtectedCommunityImage from './ProtectedCommunityImage';

function formatRelativeViewTime(dateStr) {
  if (!dateStr) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

function getRemainingHours(expiresAt, fallbackHoursLeft = null) {
  if (expiresAt) {
    const diffMs = new Date(expiresAt).getTime() - Date.now();
    if (diffMs <= 0) return null;
    return Math.min(48, Math.max(1, Math.ceil(diffMs / (60 * 60 * 1000))));
  }
  if (typeof fallbackHoursLeft === 'number' && fallbackHoursLeft > 0) {
    return Math.min(48, Math.max(1, Math.ceil(fallbackHoursLeft)));
  }
  return null;
}

/**
 * Full-Screen Dark Glass Story Viewer with animated progress bar,
 * tap/swipe left-right navigation, view tracking, and direct story reply bar.
 */
export default function StoryViewerModal({
  groups = [],
  initialAuthorIndex = 0,
  canModerate = false,
  onClose,
  onStoryDeleted,
  onViewed,
}) {
  const [authorIdx, setAuthorIdx] = useState(initialAuthorIndex);
  const [storyIdx, setStoryIdx] = useState(0);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [replySent, setReplySent] = useState(false);
  const [viewersOpen, setViewersOpen] = useState(false);
  const [viewers, setViewers] = useState([]);
  const [viewersLoading, setViewersLoading] = useState(false);
  const [liveViewCount, setLiveViewCount] = useState(null);
  const touchStartXRef = useRef(null);
  const closedByPopstateRef = useRef(false);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // Trap mobile hardware/browser Back button so pressing Back closes the Story instead of leaving Community
  useEffect(() => {
    closedByPopstateRef.current = false;
    window.history.pushState({ edunexaModal: 'story' }, '');

    const handlePopState = () => {
      closedByPopstateRef.current = true;
      if (onCloseRef.current) onCloseRef.current();
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (!closedByPopstateRef.current && window.history.state?.edunexaModal === 'story') {
        window.history.back();
      }
    };
  }, []);

  const currentAuthorGroup = groups[authorIdx];
  const currentStory = currentAuthorGroup?.stories?.[storyIdx];

  const goNext = () => {
    if (!currentAuthorGroup) {
      onClose();
      return;
    }
    if (storyIdx < currentAuthorGroup.stories.length - 1) {
      setStoryIdx((i) => i + 1);
      setProgress(0);
    } else if (authorIdx < groups.length - 1) {
      setAuthorIdx((a) => a + 1);
      setStoryIdx(0);
      setProgress(0);
    } else {
      onClose();
    }
  };

  const goPrev = () => {
    if (storyIdx > 0) {
      setStoryIdx((i) => i - 1);
      setProgress(0);
    } else if (authorIdx > 0) {
      const prevAuthor = groups[authorIdx - 1];
      setAuthorIdx((a) => a - 1);
      setStoryIdx(Math.max(0, (prevAuthor?.stories?.length || 1) - 1));
      setProgress(0);
    }
  };

  // Reset viewers sheet when switching stories
  useEffect(() => {
    setViewersOpen(false);
    setViewers([]);
    setLiveViewCount(null);
  }, [currentStory?.id]);

  // Mark story viewed
  useEffect(() => {
    if (!currentStory || currentStory.status !== 'APPROVED' || currentStory.isMine) return;
    apiRequest(`/stories/${currentStory.id}/view`, { method: 'POST' })
      .then(() => onViewed && onViewed(currentStory.id))
      .catch(() => {});
  }, [currentStory?.id]);

  const handleOpenViewers = async () => {
    if (!currentStory) return;
    setViewersOpen(true);
    setViewersLoading(true);
    try {
      const res = await apiRequest(`/stories/${currentStory.id}/views`);
      if (res.success && res.data) {
        setViewers(Array.isArray(res.data.viewers) ? res.data.viewers : []);
        if (typeof res.data.count === 'number') {
          setLiveViewCount(res.data.count);
        }
      }
    } catch {
      // non-blocking
    } finally {
      setViewersLoading(false);
    }
  };

  // Smooth 6-second auto-advance progress bar (pauses while typing reply or inspecting viewers)
  useEffect(() => {
    if (!currentStory || paused || viewersOpen) return;
    setProgress(0);
    const DURATION = 6000;
    const STEP = 50;
    let elapsed = 0;

    const timer = setInterval(() => {
      elapsed += STEP;
      const pct = Math.min(100, (elapsed / DURATION) * 100);
      setProgress(pct);
      if (elapsed >= DURATION) {
        clearInterval(timer);
        goNext();
      }
    }, STEP);

    return () => clearInterval(timer);
  }, [authorIdx, storyIdx, paused, viewersOpen]);

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!replyText.trim() || !currentStory || sendingReply) return;
    setSendingReply(true);
    try {
      const res = await apiRequest(`/stories/${currentStory.id}/reply`, {
        method: 'POST',
        body: JSON.stringify({ message: replyText.trim() }),
      });
      if (res.success) {
        setReplyText('');
        setReplySent(true);
        setTimeout(() => setReplySent(false), 2500);
      }
    } catch {
      // ignore
    } finally {
      setSendingReply(false);
    }
  };

  const handleDelete = async () => {
    if (!currentStory || !window.confirm('Delete this story?')) return;
    try {
      const res = await apiRequest(`/stories/${currentStory.id}`, { method: 'DELETE' });
      if (res.success) {
        onStoryDeleted && onStoryDeleted();
        onClose();
      }
    } catch {
      // ignore
    }
  };

  if (!currentAuthorGroup || !currentStory) return null;

  const author = currentAuthorGroup.user;
  const remainingHours = getRemainingHours(currentStory.expiresAt, currentStory.hoursLeft);
  const displayViewCount = liveViewCount ?? currentStory.viewCount ?? 0;
  const storyMediaUrl = currentStory.mediaUrl || currentStory.imageUrl || null;

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/95 flex flex-col items-center justify-center select-none"
      onTouchStart={(e) => {
        touchStartXRef.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        if (touchStartXRef.current === null) return;
        const dx = e.changedTouches[0].clientX - touchStartXRef.current;
        touchStartXRef.current = null;
        if (dx < -45) goNext();
        else if (dx > 45) goPrev();
      }}
    >
      <div className="relative w-full max-w-md h-[100dvh] sm:h-[88vh] sm:rounded-2xl overflow-hidden bg-slate-900 flex flex-col">
        {/* Animated Top Progress Bars */}
        <div className="absolute top-2.5 inset-x-3 z-20 flex items-center gap-1">
          {currentAuthorGroup.stories.map((s, idx) => (
            <div key={s.id} className="h-0.5 flex-1 rounded-full bg-white/25 overflow-hidden">
              <div
                className="h-full bg-white transition-all duration-75"
                style={{
                  width: idx < storyIdx ? '100%' : idx === storyIdx ? `${progress}%` : '0%',
                }}
              />
            </div>
          ))}
        </div>

        {/* Top Sender Header */}
        <div className="absolute top-5 inset-x-3 z-20 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full overflow-hidden bg-emerald-700 text-white font-bold text-xs flex items-center justify-center ring-2 ring-white/30 shrink-0">
              <ProtectedCommunityImage
                url={author?.avatarUrl}
                alt={author?.name}
                className="w-full h-full object-cover"
                fallback={<span>{(author?.name || 'M').charAt(0).toUpperCase()}</span>}
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate">{author?.name}</p>
              <div className="flex items-center gap-1.5 text-[10px] text-white/75">
                {currentStory.status === 'PENDING' ? (
                  <span className="px-1.5 py-0.5 rounded bg-amber-400/25 text-amber-200 font-semibold">
                    Pending Approval
                  </span>
                ) : remainingHours !== null ? (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {remainingHours}h left
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {(currentStory.isMine || canModerate) && (
              <button
                type="button"
                onClick={handleDelete}
                className="p-2 rounded-full text-white/75 hover:text-rose-400 hover:bg-white/10 cursor-pointer"
                title="Delete Story"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
              aria-label="Close Story"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Story Canvas / Tap Zones */}
        <div className="flex-1 min-h-0 relative flex items-center justify-center bg-gradient-to-b from-slate-900 via-slate-950 to-slate-900 overflow-hidden">
          {/* Left / Right Tap Areas */}
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous story"
            className="absolute left-0 top-16 bottom-20 w-1/3 z-10 cursor-pointer"
          />
          <button
            type="button"
            onClick={goNext}
            aria-label="Next story"
            className="absolute right-0 top-16 bottom-20 w-2/3 z-10 cursor-pointer"
          />

          {storyMediaUrl ? (
            <ProtectedCommunityImage
              url={storyMediaUrl}
              alt={currentStory.caption || 'Story'}
              eager
              className="w-full h-full object-contain"
              loadingFallback={
                <div className="flex flex-col items-center justify-center gap-2 text-white/60">
                  <div className="w-7 h-7 border-2 border-white/25 border-t-white rounded-full animate-spin" />
                  <span className="text-[11px]">Loading story...</span>
                </div>
              }
              fallback={
                <div className="text-xs text-white/60 px-6 text-center space-y-1">
                  <p className="font-medium">Story image unavailable</p>
                  <p className="text-[11px] text-white/40">Media may have expired or been removed.</p>
                </div>
              }
            />
          ) : (
            <div className="px-8 text-center">
              <p className="text-xl font-semibold text-white leading-relaxed">
                {currentStory.caption}
              </p>
            </div>
          )}

          {/* Bottom-Anchored Caption Overlay (sits cleanly at bottom / right above reply or views bar) */}
          {storyMediaUrl && currentStory.caption && (
            <div
              className={`pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/45 to-transparent pt-10 px-4 ${
                currentStory.status === 'APPROVED' && !currentStory.isMine
                  ? 'pb-4'
                  : currentStory.isMine
                  ? 'pb-14'
                  : 'pb-[calc(1rem+env(safe-area-inset-bottom))]'
              }`}
            >
              <p className="text-sm text-white text-center leading-relaxed drop-shadow-xs chat-emoji-font">
                {currentStory.caption}
              </p>
            </div>
          )}

          {/* Story Author Views Pill at Bottom-Center */}
          {currentStory.isMine && (
            <div className="absolute inset-x-0 bottom-3 pb-[env(safe-area-inset-bottom)] z-30 flex justify-center pointer-events-none">
              <button
                type="button"
                onClick={handleOpenViewers}
                className="pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-black/65 hover:bg-black/80 border border-white/15 text-white text-xs font-semibold shadow-md transition-all active:scale-95 cursor-pointer"
              >
                <Eye className="w-4 h-4 text-white/90" />
                <span>{displayViewCount}</span>
                <ChevronUp className="w-3.5 h-3.5 text-white/70" />
              </button>
            </div>
          )}
        </div>

        {/* Smooth Slide-Up Story Views Sheet (Author Only) */}
        {viewersOpen && currentStory.isMine && (
          <div
            onClick={() => setViewersOpen(false)}
            className="absolute inset-0 z-40 bg-black/55 flex items-end"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-h-[68%] bg-white rounded-t-2xl shadow-2xl flex flex-col overflow-hidden animate-slide-up-sheet"
            >
              {/* Drag Handle & Header */}
              <div className="shrink-0 pt-2 pb-2.5 px-4 border-b border-slate-100">
                <div className="w-9 h-1 rounded-full bg-slate-300 mx-auto mb-2.5" />
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-slate-900">
                    <Eye className="w-4 h-4 text-emerald-600" />
                    <h4 className="text-sm font-semibold">
                      Viewed by {displayViewCount}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewersOpen(false)}
                    aria-label="Close viewers list"
                    className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Viewers List */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
                {viewersLoading ? (
                  <div className="py-10 flex items-center justify-center">
                    <div className="w-5 h-5 border-2 border-slate-200 border-t-emerald-600 rounded-full animate-spin" />
                  </div>
                ) : viewers.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500">
                    No views yet. Members who view your story will appear here.
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {viewers.map((viewer) => (
                      <li
                        key={viewer.id}
                        className="py-2.5 px-1 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-9 h-9 rounded-full overflow-hidden bg-emerald-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                            <ProtectedCommunityImage
                              url={viewer.avatarUrl}
                              alt={viewer.name}
                              className="w-full h-full object-cover"
                              fallback={<span>{(viewer.name || 'M').charAt(0).toUpperCase()}</span>}
                            />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[13.5px] font-semibold text-slate-900 truncate leading-tight">
                              {viewer.name}
                            </p>
                            {viewer.role && (
                              <p className="text-[10.5px] text-slate-500 uppercase tracking-wide mt-0.5">
                                {viewer.role}
                              </p>
                            )}
                          </div>
                        </div>
                        <span className="text-[11px] text-slate-400 shrink-0 whitespace-nowrap">
                          {formatRelativeViewTime(viewer.viewedAt)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Bottom Direct Story Reply Bar */}
        {currentStory.status === 'APPROVED' && !currentStory.isMine && (
          <form
            onSubmit={handleSendReply}
            className="shrink-0 px-3 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-black/70 border-t border-white/10 flex items-center gap-2 z-20"
          >
            {replySent ? (
              <div className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                <span>Reply sent to {author?.name}</span>
              </div>
            ) : (
              <>
                <input
                  type="text"
                  value={replyText}
                  onFocus={() => setPaused(true)}
                  onBlur={() => setPaused(false)}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`Reply to ${author?.name}'s story...`}
                  className="flex-1 min-w-0 px-4 py-2 rounded-full bg-white/10 border border-white/15 text-xs text-white placeholder:text-white/50 focus:outline-none focus:border-emerald-400"
                />
                <button
                  type="submit"
                  disabled={!replyText.trim() || sendingReply}
                  className="p-2.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-40 cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </>
            )}
          </form>
        )}
      </div>

      {/* Desktop Prev/Next Arrows */}
      <button
        type="button"
        onClick={goPrev}
        className="hidden sm:flex fixed left-6 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center cursor-pointer"
      >
        <ChevronLeft className="w-5 h-5" />
      </button>
      <button
        type="button"
        onClick={goNext}
        className="hidden sm:flex fixed right-6 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white items-center justify-center cursor-pointer"
      >
        <ChevronRight className="w-5 h-5" />
      </button>
    </div>
  );
}

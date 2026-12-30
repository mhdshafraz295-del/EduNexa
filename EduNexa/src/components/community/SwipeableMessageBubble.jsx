import React, { useEffect, useRef, useState } from 'react';
import { Reply, Trash2, Clock, FileText, ImageOff, SmilePlus, Check, CheckCheck, Pin, Play, Pause, Mic, Copy, Edit2, Ban, BarChart2 } from 'lucide-react';
import ProtectedCommunityImage, { useProtectedMediaUrl } from './ProtectedCommunityImage';
import QuizTierAvatar from './QuizTierAvatar';

const EDIT_WINDOW_MS = 15 * 60 * 1000;

function isWithinEditWindow(createdAt) {
  if (!createdAt) return false;
  return Date.now() - new Date(createdAt).getTime() <= EDIT_WINDOW_MS;
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderTextWithMentions(text, memberNames = []) {
  if (!text || typeof text !== 'string') return text;
  const knownNames = (Array.isArray(memberNames) ? memberNames : [])
    .filter((n) => typeof n === 'string' && n.trim().length > 0)
    .sort((a, b) => b.length - a.length);

  const nameAlternation = knownNames.map((n) => escapeRegExp(n.trim())).join('|');
  const pattern = nameAlternation
    ? new RegExp(`(@(?:${nameAlternation}|[\\w.-]+))`, 'gi')
    : /(@[\w.-]+)/g;

  const parts = text.split(pattern);
  if (parts.length <= 1) return text;

  return parts.map((part, idx) =>
    part.startsWith('@') && part.length > 1 ? (
      <span
        key={idx}
        className="font-semibold text-emerald-800 bg-emerald-500/10 px-1 py-[0.5px] rounded"
      >
        {part}
      </span>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

const NO_SELECT_STYLE = {
  WebkitUserSelect: 'none',
  MozUserSelect: 'none',
  msUserSelect: 'none',
  userSelect: 'none',
  WebkitTouchCallout: 'none',
};

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

const SENDER_NAME_COLORS = [
  'text-emerald-700',
  'text-indigo-700',
  'text-amber-700',
  'text-teal-700',
  'text-violet-700',
  'text-sky-700',
];

const AVATAR_BG_COLORS = [
  'bg-emerald-700',
  'bg-indigo-600',
  'bg-amber-600',
  'bg-teal-600',
  'bg-violet-600',
  'bg-slate-700',
];

function getSenderColor(senderId) {
  const idx = Math.abs(Number(senderId) || 0) % SENDER_NAME_COLORS.length;
  return SENDER_NAME_COLORS[idx];
}

function getAvatarBg(senderId) {
  const idx = Math.abs(Number(senderId) || 0) % AVATAR_BG_COLORS.length;
  return AVATAR_BG_COLORS[idx];
}

function formatShortTime(dateStr) {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function getRemainingHours(expiresAt, fallbackHoursLeft = null) {
  if (expiresAt) {
    const diffMs = new Date(expiresAt).getTime() - Date.now();
    if (diffMs <= 0) return null;
    return Math.min(168, Math.max(1, Math.ceil(diffMs / (60 * 60 * 1000))));
  }
  if (typeof fallbackHoursLeft === 'number' && fallbackHoursLeft > 0) {
    return Math.min(168, Math.max(1, Math.ceil(fallbackHoursLeft)));
  }
  return null;
}

export function formatExpiryLabel(hours) {
  if (hours === null || hours === undefined) return null;
  if (hours > 24) {
    return `${Math.ceil(hours / 24)}d left`;
  }
  return `${hours}h left`;
}

function formatAudioSeconds(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

function parseDurationHint(mediaName) {
  if (!mediaName || typeof mediaName !== 'string') return 0;
  const match = mediaName.match(/voice_(\d+)s/i);
  return match ? parseInt(match[1], 10) : 0;
}

export function VoiceMessagePlayer({ url, mediaName, fallbackDuration = 0, isMine, expiryLabel, meta = null }) {
  const { src, expired, loading } = useProtectedMediaUrl(url);
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(() =>
    Number.isFinite(fallbackDuration) && fallbackDuration > 0
      ? fallbackDuration
      : parseDurationHint(mediaName)
  );

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
    setDuration(
      Number.isFinite(fallbackDuration) && fallbackDuration > 0
        ? fallbackDuration
        : parseDurationHint(mediaName)
    );
  }, [url, mediaName, fallbackDuration]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el || !src) return;
    el.volume = 1.0;
    if (playing) {
      el.pause();
    } else {
      el.play().catch(() => {});
    }
  };

  const handleSeek = (e) => {
    const el = audioRef.current;
    if (!el || !Number.isFinite(duration) || duration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    el.currentTime = ratio * duration;
    setCurrentTime(el.currentTime);
  };

  if (expired) {
    return (
      <div className="my-0.5 px-2.5 py-1.5 rounded-md bg-slate-100 border border-slate-200/80 flex items-center gap-1.5 text-[12px] text-slate-500">
        <Mic className="w-3.5 h-3.5 shrink-0 text-slate-400" />
        <span>Voice note expired • Deleted after 7d</span>
      </div>
    );
  }

  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const pct = safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;

  return (
    <div className="w-[228px] sm:w-[260px] max-w-full pt-0.5">
      {src && (
        <audio
          ref={audioRef}
          src={src}
          preload="metadata"
          onLoadedMetadata={(e) => {
            e.currentTarget.volume = 1.0;
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) {
              setDuration(d);
            }
          }}
          onDurationChange={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) {
              setDuration(d);
            }
          }}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onPlay={(e) => {
            e.currentTarget.volume = 1.0;
            setPlaying(true);
          }}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            setPlaying(false);
            setCurrentTime(0);
          }}
        />
      )}

      {/* Play/Pause Button cleanly aligned with Progress Track */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={togglePlay}
          disabled={loading || !src}
          aria-label={playing ? 'Pause voice message' : 'Play voice message'}
          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer disabled:opacity-50 shadow-2xs ${
            isMine
              ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
              : 'bg-emerald-600 hover:bg-emerald-700 text-white'
          }`}
        >
          {loading ? (
            <div className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
          ) : playing ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current translate-x-[1px]" />
          )}
        </button>

        <div className="flex-1 min-w-0">
          <div
            onClick={handleSeek}
            role="slider"
            aria-label="Voice message progress"
            aria-valuenow={Math.round(pct)}
            aria-valuemin={0}
            aria-valuemax={100}
            className="relative h-5 flex items-center cursor-pointer"
          >
            <div className="w-full h-[3px] rounded-full bg-black/15 overflow-hidden">
              <div
                className="h-full bg-emerald-600 rounded-full transition-[width] duration-75"
                style={{ width: `${pct}%` }}
              />
            </div>
            <span
              className="absolute w-2.5 h-2.5 rounded-full bg-emerald-700 shadow-2xs -translate-x-1/2 pointer-events-none"
              style={{ left: `${pct}%` }}
            />
          </div>

          {/* Aligned Bottom Meta Row: Duration + 7d on left, Timestamp + Ticks on right */}
          <div className="flex items-center justify-between gap-2 text-[10.5px] text-[#54656F] leading-none mt-0.5">
            <span className="inline-flex items-center gap-1.5 font-mono">
              <span>
                {playing || currentTime > 0
                  ? formatAudioSeconds(currentTime)
                  : formatAudioSeconds(safeDuration)}
              </span>
              {expiryLabel && (
                <span className="font-sans text-[9.5px] opacity-75">• {expiryLabel}</span>
              )}
            </span>
            {meta}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Minimal WhatsApp-Style Chat Bubble with:
 * - Small circular sender DP beside incoming messages
 * - Smooth Rubber-Band Swipe-to-Reply (Touch & Mouse)
 * - Long-Press (450ms mobile) & Hover SmilePlus (desktop) Quick Emoji Reactions
 * - Compact Reaction Pills under the bubble
 */
export default function SwipeableMessageBubble({
  message,
  isHighlighted = false,
  isSameSenderAsPrev = false,
  canDelete = false,
  isPinned = false,
  memberNames = [],
  onReply,
  onReact,
  onPin,
  onEdit,
  onVotePoll,
  onJumpToReply,
  onOpenImage,
  onDownloadMedia,
  onDelete,
}) {
  const [dragX, setDragX] = useState(0);
  const [reactionBarOpen, setReactionBarOpen] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const startRef = useRef({ x: 0, y: 0, active: false, lockedAxis: null });
  const longPressTimerRef = useRef(null);
  const reactionBarRef = useRef(null);

  const MAX_DRAG = 66;
  const TRIGGER_THRESHOLD = 42;

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (!reactionBarOpen) return;
    const handleOutside = (e) => {
      if (reactionBarRef.current && !reactionBarRef.current.contains(e.target)) {
        setReactionBarOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [reactionBarOpen]);

  useEffect(() => () => clearLongPress(), []);

  const handleCopyContent = () => {
    if (!message.content) return;
    navigator.clipboard?.writeText(message.content).catch(() => {});
    setCopiedText(true);
    setReactionBarOpen(false);
    setTimeout(() => setCopiedText(false), 1500);
  };

  const handleTouchStart = (e) => {
    window.getSelection?.()?.removeAllRanges?.();
    if (message.isDeletedForAll) return;
    const t = e.touches[0];
    startRef.current = { x: t.clientX, y: t.clientY, active: true, lockedAxis: null };

    if (!message.isOptimistic && onReact) {
      clearLongPress();
      longPressTimerRef.current = setTimeout(() => {
        window.getSelection?.()?.removeAllRanges?.();
        setReactionBarOpen(true);
        startRef.current.active = false;
        setDragX(0);
        if (navigator.vibrate) {
          try {
            navigator.vibrate(18);
          } catch {}
        }
      }, 450);
    }
  };

  const handleTouchMove = (e) => {
    if (!startRef.current.active) return;
    const t = e.touches[0];
    const dx = t.clientX - startRef.current.x;
    const dy = t.clientY - startRef.current.y;

    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
      clearLongPress();
    }

    if (!startRef.current.lockedAxis) {
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
        startRef.current.lockedAxis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      }
      return;
    }

    if (startRef.current.lockedAxis === 'x' && dx > 0) {
      const damped = Math.min(MAX_DRAG, dx * 0.65);
      setDragX(damped);
    }
  };

  const handleTouchEnd = () => {
    clearLongPress();
    if (!startRef.current.active) return;
    startRef.current.active = false;
    if (dragX >= TRIGGER_THRESHOLD && onReply) {
      onReply(message);
    }
    setDragX(0);
  };

  const handleSelectReaction = (emoji) => {
    setReactionBarOpen(false);
    if (onReact && !message.isOptimistic) {
      onReact(message, emoji);
    }
  };

  const isMine = message.isMine;
  const isDeleted = Boolean(message.isDeletedForAll);
  const senderQuizScore = Number(message.sender?.dailyQuizScore) || 0;
  const senderQuizStreak = Number(message.sender?.dailyStreak) || 0;
  const isGoldQuizSender = !isDeleted && (senderQuizScore >= 4 || senderQuizStreak >= 7);
  const isEmeraldQuizSender = !isDeleted && !isGoldQuizSender && senderQuizScore === 3;
  const isPollBubble = Boolean(!isDeleted && message.poll);
  const canEdit = Boolean(
    isMine &&
      !isDeleted &&
      !isPollBubble &&
      !message.isOptimistic &&
      message.content &&
      isWithinEditWindow(message.createdAt) &&
      onEdit
  );
  const isImageBubble = Boolean(!isDeleted && message.mediaUrl && !message.mediaExpired && message.mediaType === 'IMAGE');
  const isAudioBubble = Boolean(!isDeleted && message.mediaUrl && !message.mediaExpired && message.mediaType === 'AUDIO');
  const remainingHours = getRemainingHours(message.expiresAt, message.hoursLeft);
  const expiryLabel = formatExpiryLabel(remainingHours);
  const iconOpacity = Math.min(1, dragX / TRIGGER_THRESHOLD);
  const iconScale = 0.7 + 0.3 * iconOpacity;
  const reactions = Array.isArray(message.reactions) ? message.reactions : [];
  const showSenderHeader = !isMine && !isSameSenderAsPrev;
  const spacingClass = isSameSenderAsPrev ? 'mt-1' : 'mt-2.5';

  const renderInlineMeta = (extraClass = '') => (
    <span
      className={`inline-flex items-center gap-1 text-[10.5px] leading-none select-none whitespace-nowrap ${
        isMine ? 'text-[#54656F]' : 'text-[#667781]'
      } ${extraClass}`}
    >
      {message.status === 'PENDING' && (
        <span className="px-1 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold text-[9px]">
          Pending
        </span>
      )}
      {message.status === 'REJECTED' && (
        <span className="px-1 py-0.5 rounded bg-rose-100 text-rose-700 font-semibold text-[9px]">
          Rejected
        </span>
      )}
      {message.isEdited && <span className="italic text-[10px]">edited</span>}
      {isPinned && <Pin className="w-2.5 h-2.5 text-emerald-700 shrink-0" />}
      <span>{message.isOptimistic ? 'Sending' : formatShortTime(message.createdAt)}</span>
      {isMine && (
        <span className="inline-flex items-center">
          {message.isOptimistic ? (
            <Clock className="w-3 h-3 text-[#667781] animate-pulse" />
          ) : message.status === 'READ' ? (
            <CheckCheck className="w-3.5 h-3.5 text-[#53BDEB]" />
          ) : (
            <CheckCheck className="w-3.5 h-3.5 text-[#667781]" />
          )}
        </span>
      )}
    </span>
  );

  return (
    <div
      id={`community-msg-${message.id}`}
      style={NO_SELECT_STYLE}
      onContextMenu={(e) => e.preventDefault()}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className={`relative flex flex-col ${isMine ? 'items-end' : 'items-start'} group transition-colors duration-200 rounded-lg px-0.5 select-none touch-pan-y ${spacingClass} ${
        isHighlighted ? 'bg-amber-100/70' : ''
      } ${reactions.length > 0 ? 'mb-3' : ''}`}
    >
      {/* Circular Reply Indicator revealed behind the bubble during swipe */}
      {dragX > 4 && (
        <div
          style={{
            opacity: iconOpacity,
            transform: `translateY(-50%) scale(${iconScale})`,
          }}
          className="pointer-events-none absolute left-1 top-1/2 w-7 h-7 rounded-full bg-slate-900 text-white flex items-center justify-center shadow-sm"
        >
          <Reply className="w-3.5 h-3.5" />
        </div>
      )}

      {/* Floating WhatsApp-Style Quick Reaction Bar */}
      {reactionBarOpen && (
        <div
          ref={reactionBarRef}
          className={`absolute -top-11 z-30 ${
            isMine ? 'right-1' : 'left-8'
          } flex items-center gap-0.5 px-2 py-1 rounded-full bg-white border border-slate-200 shadow-md`}
        >
          {QUICK_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => handleSelectReaction(emoji)}
              className="w-8 h-8 rounded-full hover:bg-slate-100 active:scale-125 text-lg flex items-center justify-center transition-transform cursor-pointer"
            >
              <span className="emoji-glyph">{emoji}</span>
            </button>
          ))}
          {message.content && (
            <button
              type="button"
              onClick={handleCopyContent}
              title="Copy text"
              className="ml-0.5 pl-1.5 border-l border-slate-200 w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer transition-colors"
            >
              {copiedText ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={() => {
                setReactionBarOpen(false);
                onEdit(message);
              }}
              title="Edit message"
              className="ml-0.5 w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-emerald-700 hover:bg-slate-100 cursor-pointer transition-colors"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          )}
          {onPin && (
            <button
              type="button"
              onClick={() => {
                setReactionBarOpen(false);
                onPin(message);
              }}
              title={isPinned ? 'Unpin message' : 'Pin message'}
              className={`ml-0.5 ${!message.content && !canEdit ? 'pl-1.5 border-l border-slate-200' : ''} w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                isPinned ? 'text-emerald-700 bg-emerald-50' : 'text-slate-500 hover:text-emerald-700 hover:bg-slate-100'
              }`}
            >
              <Pin className="w-3.5 h-3.5" />
            </button>
          )}
          {canDelete && onDelete && (
            <button
              type="button"
              onClick={() => {
                setReactionBarOpen(false);
                onDelete(message);
              }}
              title="Delete for Everyone"
              className="ml-0.5 w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Sliding Row: Optional Circular Sender DP (incoming) + Bubble */}
      <div
        style={{
          transform: dragX > 0 ? `translateX(${dragX}px)` : 'translateX(0px)',
          transition: dragX === 0 ? 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
        }}
        className={`flex items-start gap-1.5 max-w-[88%] md:max-w-[72%] ${isMine ? 'flex-row-reverse' : 'flex-row'}`}
      >
        {/* Compact Circular Sender DP with Daily Quiz Tier Glow Ring */}
        {!isMine &&
          (showSenderHeader ? (
            <QuizTierAvatar
              url={message.sender?.avatarUrl}
              name={message.sender?.name || 'Member'}
              size="xs"
              dailyQuizScore={message.sender?.dailyQuizScore || 0}
              dailyStreak={message.sender?.dailyStreak || 0}
              bgClass={getAvatarBg(message.sender?.id)}
              className="mt-0.5"
            />
          ) : (
            <div className="w-6 shrink-0" aria-hidden="true" />
          ))}

        <div className="relative min-w-0">
          {/* Compact WhatsApp-Style Bubble (with Gold / Emerald Daily Quiz Tier Shimmer) */}
          <div
            className={`relative rounded-lg chat-emoji-font text-[14.5px] leading-[1.35] ${
              isImageBubble ? 'p-1' : 'px-2.5 py-1.5'
            } ${
              isMine
                ? `bg-[#D9FDD3] text-[#111B21] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] ${
                    !isSameSenderAsPrev ? 'rounded-tr-[2px]' : ''
                  }`
                : `bg-white border border-slate-200/75 text-[#111B21] shadow-[0_1px_0.5px_rgba(11,20,26,0.1)] ${
                    !isSameSenderAsPrev ? 'rounded-tl-[2px]' : ''
                  }`
            } ${isGoldQuizSender ? 'quiz-gold-bubble' : isEmeraldQuizSender ? 'quiz-emerald-bubble' : ''} ${
              message.isOptimistic ? 'opacity-75' : ''
            }`}
          >
            {/* Subtle diagonal light shimmer sweep for 4/4 Gold Quiz holders (overflow-hidden so reaction pills aren't clipped) */}
            {isGoldQuizSender && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-lg overflow-hidden quiz-gold-shimmer"
              />
            )}
            {/* Sender Name (shown only on first bubble in a sender burst) */}
            {showSenderHeader && (
              <p
                className={`text-[12px] font-semibold leading-tight ${
                  isImageBubble ? 'px-1.5 pt-0.5 pb-1' : 'mb-0.5'
                } ${getSenderColor(message.sender?.id)}`}
              >
                {message.sender?.name || 'Member'}
              </p>
            )}

            {/* Quoted Reply Block */}
            {message.replyTo && (
              <button
                type="button"
                onClick={() => onJumpToReply && onJumpToReply(message.replyTo.id)}
                className="w-full text-left mb-1 px-2 py-1 rounded-md bg-black/[0.04] border-l-[3px] border-emerald-600 hover:bg-black/[0.07] transition-colors cursor-pointer"
              >
                <p className="text-[11px] font-semibold text-emerald-800 truncate leading-tight">
                  {message.replyTo.senderName}
                </p>
                <p className="text-[12px] text-slate-600 truncate leading-snug">
                  {message.replyTo.content ||
                    (message.replyTo.mediaExpired
                      ? 'Media expired'
                      : message.replyTo.mediaType === 'IMAGE'
                      ? 'Photo'
                      : message.replyTo.mediaType === 'AUDIO'
                      ? 'Voice message'
                      : 'Attachment')}
                </p>
              </button>
            )}

            {/* Media Content or 7-Day Expired Placeholder */}
            {message.mediaExpired ? (
              <div className="my-0.5 px-2.5 py-1.5 rounded-md bg-slate-100 border border-slate-200/80 flex items-center gap-1.5 text-[12px] text-slate-500">
                <ImageOff className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                <span>Media expired • Deleted after 7d</span>
              </div>
            ) : message.mediaUrl ? (
              <div className="my-0.5">
                {message.mediaType === 'IMAGE' ? (
                  <div className="relative rounded-md overflow-hidden bg-slate-100 w-[230px] sm:w-[270px] max-w-full">
                    <ProtectedCommunityImage
                      url={message.mediaUrl}
                      alt={message.mediaName || 'Shared image'}
                      onClick={() => onOpenImage && onOpenImage(message.mediaUrl, message.mediaName)}
                      className="w-full max-h-[260px] sm:max-h-[300px] object-cover cursor-pointer hover:opacity-95 transition-opacity block"
                      loadingFallback={
                        <div className="h-[160px] flex items-center justify-center bg-slate-100">
                          <div className="w-5 h-5 border-2 border-slate-300 border-t-emerald-600 rounded-full animate-spin" />
                        </div>
                      }
                      fallback={
                        <div className="px-3 py-5 text-[11px] text-slate-400 text-center">
                          Media expired • Deleted after 7d
                        </div>
                      }
                    />
                    {expiryLabel && (
                      <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/60 text-white text-[9.5px] font-medium inline-flex items-center gap-0.5">
                        <Clock className="w-2.5 h-2.5" />
                        {expiryLabel}
                      </span>
                    )}
                    {!message.content && (
                      <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/55 text-white text-[10px] leading-none inline-flex items-center gap-1">
                        <span>{message.isOptimistic ? 'Sending' : formatShortTime(message.createdAt)}</span>
                        {isMine && <CheckCheck className="w-3 h-3 text-white/90" />}
                      </span>
                    )}
                  </div>
                ) : message.mediaType === 'AUDIO' ? (
                  <VoiceMessagePlayer
                    url={message.mediaUrl}
                    mediaName={message.mediaName}
                    fallbackDuration={message.duration || 0}
                    isMine={isMine}
                    expiryLabel={expiryLabel}
                    meta={!message.content ? renderInlineMeta() : null}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => onDownloadMedia && onDownloadMedia(message.mediaUrl, message.mediaName)}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-black/[0.04] border border-black/[0.06] hover:bg-black/[0.07] transition-colors text-left cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-rose-600 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[12.5px] font-semibold text-slate-800 truncate leading-tight">
                        {message.mediaName || 'Document'}
                      </p>
                      {expiryLabel && (
                        <p className="text-[10px] text-slate-500">{expiryLabel}</p>
                      )}
                    </div>
                  </button>
                )}
              </div>
            ) : null}

            {/* Text Content (or Interactive Poll Card / Deleted-for-Everyone Bubble) */}
            {isDeleted ? (
              <div
                style={NO_SELECT_STYLE}
                className="flow-root text-[13.5px] italic text-slate-500 select-none"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Ban className="w-3.5 h-3.5 shrink-0 opacity-65" />
                  <span>This message was deleted</span>
                </span>
                {renderInlineMeta('float-right ml-2.5 mt-[3px] -mb-[1px]')}
              </div>
            ) : isPollBubble ? (
              <div className="w-[245px] sm:w-[285px] max-w-full space-y-2 py-0.5">
                <div className="space-y-0.5">
                  <div className="flex items-start gap-1.5">
                    <BarChart2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <p className="text-[14px] font-semibold text-[#111B21] leading-snug break-words">
                      {message.poll.question}
                    </p>
                  </div>
                  <p className="text-[10.5px] text-slate-500 pl-5">
                    {message.poll.allowMultiple ? 'Select one or more' : 'Select one'}
                  </p>
                </div>

                <div className="space-y-1.5">
                  {(message.poll.options || []).map((opt) => {
                    const total = message.poll.totalVotes || 0;
                    const pct = total > 0 ? Math.round((opt.voteCount / total) * 100) : 0;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onTouchStart={(e) => e.stopPropagation()}
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onVotePoll && onVotePoll(message.poll.id, opt.id);
                        }}
                        className={`w-full text-left rounded-lg border px-2.5 py-1.5 transition-all active:scale-[0.985] cursor-pointer relative overflow-hidden ${
                          opt.hasVoted
                            ? 'border-emerald-500/60 bg-emerald-500/[0.08]'
                            : 'border-black/10 bg-black/[0.025] hover:bg-black/[0.05]'
                        }`}
                      >
                        {/* Live animated emerald percentage fill bar */}
                        <div
                          className={`absolute inset-y-0 left-0 transition-[width] duration-150 ease-out pointer-events-none ${
                            opt.hasVoted ? 'bg-emerald-500/20' : 'bg-emerald-500/10'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                        <div className="relative z-10 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                                opt.hasVoted
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'border-slate-400 bg-white'
                              }`}
                            >
                              {opt.hasVoted && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                            </span>
                            <span className="text-[13px] font-medium text-[#111B21] truncate">
                              {opt.text}
                            </span>
                          </div>
                          <span className="text-[11px] font-semibold text-slate-600 shrink-0 tabular-nums">
                            {opt.voteCount} {total > 0 ? `(${pct}%)` : ''}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5 text-[10.5px] text-[#54656F] leading-none">
                  <span>
                    {message.poll.totalVotes || 0}{' '}
                    {(message.poll.totalVotes || 0) === 1 ? 'vote' : 'votes'}
                  </span>
                  {renderInlineMeta()}
                </div>
              </div>
            ) : message.content ? (
              <div
                style={NO_SELECT_STYLE}
                className={`flow-root whitespace-pre-wrap break-words text-[#111B21] select-none ${
                  isImageBubble ? 'px-1.5 pt-1 pb-0.5' : ''
                }`}
              >
                <span>{renderTextWithMentions(message.content, memberNames)}</span>
                {renderInlineMeta('float-right ml-2.5 mt-[4px] -mb-[1px]')}
              </div>
            ) : !isImageBubble && !isAudioBubble ? (
              <div className="mt-0.5 flex justify-end">{renderInlineMeta()}</div>
            ) : null}

            {/* Desktop Hover Actions (React / Reply / Copy / Edit / Pin / Delete) */}
            {!message.isOptimistic && !isDeleted && (
              <div
                className={`hidden md:flex items-center gap-0.5 absolute top-0.5 ${
                  isMine ? 'right-full mr-1.5' : 'left-full ml-1.5'
                } opacity-0 group-hover:opacity-100 transition-opacity`}
              >
                {onReact && (
                  <button
                    type="button"
                    onClick={() => setReactionBarOpen((prev) => !prev)}
                    title="React"
                    className="p-1.5 rounded-full bg-white border border-slate-200 text-slate-500 hover:text-amber-600 hover:border-amber-300 shadow-2xs cursor-pointer"
                  >
                    <SmilePlus className="w-3 h-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onReply && onReply(message)}
                  title="Reply"
                  className="p-1.5 rounded-full bg-white border border-slate-200 text-slate-500 hover:text-emerald-700 hover:border-emerald-300 shadow-2xs cursor-pointer"
                >
                  <Reply className="w-3 h-3" />
                </button>
                {message.content && (
                  <button
                    type="button"
                    onClick={handleCopyContent}
                    title={copiedText ? 'Copied!' : 'Copy text'}
                    className="p-1.5 rounded-full bg-white border border-slate-200 text-slate-500 hover:text-slate-900 hover:border-slate-300 shadow-2xs cursor-pointer"
                  >
                    {copiedText ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  </button>
                )}
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => onEdit(message)}
                    title="Edit message"
                    className="p-1.5 rounded-full bg-white border border-slate-200 text-slate-500 hover:text-emerald-700 hover:border-emerald-300 shadow-2xs cursor-pointer"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>
                )}
                {onPin && (
                  <button
                    type="button"
                    onClick={() => onPin(message)}
                    title={isPinned ? 'Unpin Message' : 'Pin Message'}
                    className={`p-1.5 rounded-full bg-white border shadow-2xs cursor-pointer ${
                      isPinned
                        ? 'border-emerald-300 text-emerald-700 bg-emerald-50'
                        : 'border-slate-200 text-slate-500 hover:text-emerald-700 hover:border-emerald-300'
                    }`}
                  >
                    <Pin className="w-3 h-3" />
                  </button>
                )}
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => onDelete && onDelete(message)}
                    title="Delete for Everyone"
                    className="p-1.5 rounded-full bg-white border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 shadow-2xs cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Compact Floating Reaction Pills tucked tightly at bottom edge */}
          {reactions.length > 0 && (
            <div
              className={`absolute -bottom-2.5 z-10 flex items-center gap-0.5 ${
                isMine ? 'right-1.5' : 'left-1.5'
              }`}
            >
              {reactions.map((r) => (
                <button
                  key={r.emoji}
                  type="button"
                  onClick={() => handleSelectReaction(r.emoji)}
                  className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[12px] leading-none border shadow-sm transition-transform active:scale-95 cursor-pointer ${
                    r.reactedByMe
                      ? 'bg-[#E7FCE3] border-emerald-300 text-emerald-900 font-semibold'
                      : 'bg-white border-slate-200/90 text-slate-700'
                  }`}
                >
                  <span className="emoji-glyph text-[13px]">{r.emoji}</span>
                  {r.count > 1 && <span className="text-[10.5px] font-medium pl-0.5">{r.count}</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { Reply, Trash2, Clock, FileText, ImageOff, SmilePlus } from 'lucide-react';
import ProtectedCommunityImage from './ProtectedCommunityImage';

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
    return Math.min(48, Math.max(1, Math.ceil(diffMs / (60 * 60 * 1000))));
  }
  if (typeof fallbackHoursLeft === 'number' && fallbackHoursLeft > 0) {
    return Math.min(48, Math.max(1, Math.ceil(fallbackHoursLeft)));
  }
  return null;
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
  canDelete = false,
  onReply,
  onReact,
  onJumpToReply,
  onOpenImage,
  onDownloadMedia,
  onDelete,
}) {
  const [dragX, setDragX] = useState(0);
  const [reactionBarOpen, setReactionBarOpen] = useState(false);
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

  const handleTouchStart = (e) => {
    const t = e.touches[0];
    startRef.current = { x: t.clientX, y: t.clientY, active: true, lockedAxis: null };

    if (!message.isOptimistic && onReact) {
      clearLongPress();
      longPressTimerRef.current = setTimeout(() => {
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
  const isImageBubble = Boolean(message.mediaUrl && !message.mediaExpired && message.mediaType === 'IMAGE');
  const remainingHours = getRemainingHours(message.expiresAt, message.hoursLeft);
  const iconOpacity = Math.min(1, dragX / TRIGGER_THRESHOLD);
  const iconScale = 0.7 + 0.3 * iconOpacity;
  const reactions = Array.isArray(message.reactions) ? message.reactions : [];

  return (
    <div
      id={`community-msg-${message.id}`}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className={`relative flex flex-col ${isMine ? 'items-end' : 'items-start'} group transition-colors duration-300 rounded-xl px-1 py-0.5 ${
        isHighlighted ? 'bg-amber-100/70' : ''
      } ${reactions.length > 0 ? 'mb-2.5' : ''}`}
    >
      {/* Circular Reply Indicator revealed behind the bubble during swipe */}
      {dragX > 4 && (
        <div
          style={{
            opacity: iconOpacity,
            transform: `translateY(-50%) scale(${iconScale})`,
          }}
          className="pointer-events-none absolute left-1.5 top-1/2 w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center shadow-sm"
        >
          <Reply className="w-4 h-4" />
        </div>
      )}

      {/* Floating WhatsApp-Style Quick Reaction Bar */}
      {reactionBarOpen && (
        <div
          ref={reactionBarRef}
          className={`absolute -top-11 z-30 ${
            isMine ? 'right-2' : 'left-10'
          } flex items-center gap-1 px-2 py-1 rounded-full bg-white border border-slate-200 shadow-lg`}
        >
          {QUICK_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => handleSelectReaction(emoji)}
              className="w-8 h-8 rounded-full hover:bg-slate-100 active:scale-125 text-lg flex items-center justify-center transition-transform cursor-pointer"
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      {/* Sliding Row: Optional Circular Sender DP (incoming) + Bubble */}
      <div
        style={{
          transform: dragX > 0 ? `translateX(${dragX}px)` : 'translateX(0px)',
          transition: dragX === 0 ? 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
        }}
        className={`flex items-start gap-2 max-w-[90%] md:max-w-[72%] ${isMine ? 'flex-row-reverse' : 'flex-row'}`}
      >
        {/* Small Circular Sender DP top-aligned beside incoming group messages */}
        {!isMine && (
          <div
            className={`mt-0.5 w-7 h-7 rounded-full overflow-hidden shrink-0 flex items-center justify-center text-white text-[11px] font-bold shadow-2xs ${getAvatarBg(
              message.sender?.id
            )}`}
            title={message.sender?.name || 'Member'}
          >
            <ProtectedCommunityImage
              url={message.sender?.avatarUrl}
              alt={message.sender?.name || 'Member'}
              className="w-7 h-7 rounded-full object-cover"
              fallback={<span>{(message.sender?.name || 'M').charAt(0).toUpperCase()}</span>}
            />
          </div>
        )}

        <div className="relative min-w-0">
          {/* Bubble */}
          <div
            className={`relative rounded-2xl text-[13px] leading-relaxed ${
              isImageBubble ? 'p-1.5' : 'px-3.5 py-2'
            } ${
              isMine
                ? 'bg-emerald-50 border border-emerald-200/70 text-slate-900 rounded-tr-sm'
                : 'bg-white border border-slate-200/80 text-slate-900 rounded-tl-sm'
            } ${message.isOptimistic ? 'opacity-75' : ''}`}
          >
            {/* Minimal Sender Name (for incoming messages, subtle color) */}
            {!isMine && (
              <p
                className={`text-[11px] font-semibold ${
                  isImageBubble ? 'px-2 pt-0.5 pb-1' : 'mb-0.5'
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
                className="w-full text-left mb-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900/5 border-l-2 border-emerald-600 hover:bg-slate-900/10 transition-colors cursor-pointer"
              >
                <p className="text-[10px] font-semibold text-emerald-800 truncate">
                  {message.replyTo.senderName}
                </p>
                <p className="text-[11px] text-slate-600 truncate">
                  {message.replyTo.content ||
                    (message.replyTo.mediaExpired
                      ? 'Media expired'
                      : message.replyTo.mediaType === 'IMAGE'
                      ? 'Photo'
                      : 'Attachment')}
                </p>
              </button>
            )}

            {/* Media Content or 48h Expired Placeholder */}
            {message.mediaExpired ? (
              <div className="my-1 px-3 py-2 rounded-xl bg-slate-100 border border-slate-200/80 flex items-center gap-2 text-[11px] text-slate-500">
                <ImageOff className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                <span>Media expired • Deleted after 48h</span>
              </div>
            ) : message.mediaUrl ? (
              <div className="my-1 space-y-1">
                {message.mediaType === 'IMAGE' ? (
                  <div className="relative rounded-xl overflow-hidden bg-slate-100 w-[220px] sm:w-[260px] max-w-full">
                    <ProtectedCommunityImage
                      url={message.mediaUrl}
                      alt={message.mediaName || 'Shared image'}
                      onClick={() => onOpenImage && onOpenImage(message.mediaUrl, message.mediaName)}
                      className="w-full max-h-[260px] sm:max-h-[300px] object-cover cursor-pointer hover:opacity-95 transition-opacity block"
                      fallback={
                        <div className="px-3 py-5 text-[11px] text-slate-400 text-center">
                          Media expired • Deleted after 48h
                        </div>
                      }
                    />
                    {remainingHours !== null && (
                      <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-slate-900/70 text-white text-[9px] font-medium inline-flex items-center gap-0.5">
                        <Clock className="w-2.5 h-2.5" />
                        {remainingHours}h left
                      </span>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => onDownloadMedia && onDownloadMedia(message.mediaUrl, message.mediaName)}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 hover:bg-slate-100 transition-colors text-left cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-rose-600 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-800 truncate">
                        {message.mediaName || 'Document'}
                      </p>
                      {remainingHours !== null && (
                        <p className="text-[10px] text-slate-400">{remainingHours}h left</p>
                      )}
                    </div>
                  </button>
                )}
              </div>
            ) : null}

            {/* Text Content */}
            {message.content && (
              <p
                className={`whitespace-pre-wrap break-words text-slate-900 ${
                  isImageBubble ? 'px-2 pt-1.5' : ''
                }`}
              >
                {message.content}
              </p>
            )}

            {/* Footer: Approval Tag + Time */}
            <div
              className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] text-slate-400 leading-none ${
                isImageBubble ? 'px-2 pb-0.5' : ''
              }`}
            >
              {message.status === 'PENDING' && (
                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold text-[9px]">
                  Pending Approval
                </span>
              )}
              {message.status === 'REJECTED' && (
                <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-semibold text-[9px]">
                  Rejected
                </span>
              )}
              <span>{message.isOptimistic ? 'Sending...' : formatShortTime(message.createdAt)}</span>
            </div>

            {/* Desktop Hover Actions (React / Reply / Delete) */}
            {!message.isOptimistic && (
              <div
                className={`hidden md:flex items-center gap-0.5 absolute top-1 ${
                  isMine ? '-left-[84px]' : '-right-[84px]'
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
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => onDelete && onDelete(message)}
                    title="Delete"
                    className="p-1.5 rounded-full bg-white border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 shadow-2xs cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Reaction Pills directly under bottom corner of bubble */}
          {reactions.length > 0 && (
            <div
              className={`flex flex-wrap items-center gap-1 -mt-2 relative z-10 px-2 ${
                isMine ? 'justify-end' : 'justify-start'
              }`}
            >
              {reactions.map((r) => (
                <button
                  key={r.emoji}
                  type="button"
                  onClick={() => handleSelectReaction(r.emoji)}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[11px] leading-none border shadow-sm transition-transform active:scale-95 cursor-pointer ${
                    r.reactedByMe
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800 font-semibold'
                      : 'bg-white border-slate-200 text-slate-700'
                  }`}
                >
                  <span>{r.emoji}</span>
                  {r.count > 1 && <span className="text-[10px]">{r.count}</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

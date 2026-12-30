import React, { useRef, useState } from 'react';
import { Reply, Trash2, Clock, FileText, ImageOff } from 'lucide-react';
import ProtectedCommunityImage from './ProtectedCommunityImage';

const SENDER_NAME_COLORS = [
  'text-emerald-700',
  'text-indigo-700',
  'text-amber-700',
  'text-teal-700',
  'text-violet-700',
  'text-sky-700',
];

function getSenderColor(senderId) {
  const idx = Math.abs(Number(senderId) || 0) % SENDER_NAME_COLORS.length;
  return SENDER_NAME_COLORS[idx];
}

function formatShortTime(dateStr) {
  if (!dateStr) return '';
  return new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/**
 * Minimal WhatsApp-Style Chat Bubble with Smooth Rubber-Band Swipe-to-Reply (Touch & Mouse).
 * Displays ONLY: Sender Name (subtle color) + Message/Media + Time (no bulky badges).
 */
export default function SwipeableMessageBubble({
  message,
  isHighlighted = false,
  canDelete = false,
  onReply,
  onJumpToReply,
  onOpenImage,
  onDownloadMedia,
  onDelete,
}) {
  const [dragX, setDragX] = useState(0);
  const startRef = useRef({ x: 0, y: 0, active: false, lockedAxis: null });

  const MAX_DRAG = 66;
  const TRIGGER_THRESHOLD = 42;

  const handleTouchStart = (e) => {
    const t = e.touches[0];
    startRef.current = { x: t.clientX, y: t.clientY, active: true, lockedAxis: null };
  };

  const handleTouchMove = (e) => {
    if (!startRef.current.active) return;
    const t = e.touches[0];
    const dx = t.clientX - startRef.current.x;
    const dy = t.clientY - startRef.current.y;

    if (!startRef.current.lockedAxis) {
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
        startRef.current.lockedAxis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      }
      return;
    }

    if (startRef.current.lockedAxis === 'x' && dx > 0) {
      // Smooth rubber-band damping
      const damped = Math.min(MAX_DRAG, dx * 0.65);
      setDragX(damped);
    }
  };

  const handleTouchEnd = () => {
    if (!startRef.current.active) return;
    startRef.current.active = false;
    if (dragX >= TRIGGER_THRESHOLD && onReply) {
      onReply(message);
    }
    setDragX(0);
  };

  const isMine = message.isMine;
  const iconOpacity = Math.min(1, dragX / TRIGGER_THRESHOLD);
  const iconScale = 0.7 + 0.3 * iconOpacity;

  return (
    <div
      id={`community-msg-${message.id}`}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className={`relative flex flex-col ${isMine ? 'items-end' : 'items-start'} group transition-colors duration-300 rounded-xl px-1 py-0.5 ${
        isHighlighted ? 'bg-amber-100/70' : ''
      }`}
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

      {/* Sliding Bubble Container */}
      <div
        style={{
          transform: dragX > 0 ? `translateX(${dragX}px)` : 'translateX(0px)',
          transition: dragX === 0 ? 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
        }}
        className={`relative max-w-[84%] md:max-w-[66%] rounded-2xl px-3.5 py-2 text-[13px] leading-relaxed ${
          isMine
            ? 'bg-emerald-50 border border-emerald-200/70 text-slate-900 rounded-tr-sm'
            : 'bg-white border border-slate-200/80 text-slate-900 rounded-tl-sm'
        }`}
      >
        {/* Minimal Sender Name (for other members only, subtle color) */}
        {!isMine && (
          <p className={`text-[11px] font-semibold mb-0.5 ${getSenderColor(message.sender?.id)}`}>
            {message.sender?.name || 'Member'}
          </p>
        )}

        {/* Quoted Reply Block (click to scroll & highlight original) */}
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
              <div className="relative rounded-xl overflow-hidden bg-slate-100 max-w-[260px]">
                <ProtectedCommunityImage
                  url={message.mediaUrl}
                  alt={message.mediaName || 'Shared image'}
                  onClick={() => onOpenImage && onOpenImage(message.mediaUrl, message.mediaName)}
                  className="w-full max-h-64 object-cover cursor-pointer hover:opacity-95 transition-opacity"
                  fallback={
                    <div className="px-3 py-5 text-[11px] text-slate-400 text-center">
                      Media expired • Deleted after 48h
                    </div>
                  }
                />
                {message.hoursLeft !== null && (
                  <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-slate-900/65 text-white text-[9px] font-medium inline-flex items-center gap-0.5">
                    <Clock className="w-2.5 h-2.5" />
                    {message.hoursLeft}h left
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
                  {message.hoursLeft !== null && (
                    <p className="text-[10px] text-slate-400">{message.hoursLeft}h left</p>
                  )}
                </div>
              </button>
            )}
          </div>
        ) : null}

        {/* Text Content */}
        {message.content && (
          <p className="whitespace-pre-wrap break-words text-slate-900">{message.content}</p>
        )}

        {/* Footer: Approval Tag (if pending/rejected) + Time */}
        <div className="mt-1 flex items-center justify-end gap-1.5 text-[10px] text-slate-400 leading-none">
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
          <span>{formatShortTime(message.createdAt)}</span>
        </div>

        {/* Desktop Subtle Hover Actions (Reply / Delete fallback) */}
        <div
          className={`hidden md:flex items-center gap-0.5 absolute top-1 ${
            isMine ? '-left-14' : '-right-14'
          } opacity-0 group-hover:opacity-100 transition-opacity`}
        >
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
      </div>
    </div>
  );
}

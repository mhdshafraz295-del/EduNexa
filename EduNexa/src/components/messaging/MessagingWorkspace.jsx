import React, { useState, useEffect, useRef, useCallback } from 'react';
import { apiRequest, fetchProtectedAssetBlobUrl, revokeProtectedAssetBlobUrl, downloadAuthenticatedFile } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import GlassCard from '../common/GlassCard';
import StatusBadge from '../common/StatusBadge';
import EmojiPickerPopover from '../common/EmojiPickerPopover';
import { VoiceMessagePlayer, formatExpiryLabel } from '../community/SwipeableMessageBubble';
import {
  MessageSquare,
  MessageSquarePlus,
  Send,
  Paperclip,
  Search,
  Archive,
  ArchiveRestore,
  Trash2,
  Reply,
  Edit2,
  X,
  Check,
  CheckCheck,
  FileText,
  Image as ImageIcon,
  Download,
  AlertCircle,
  RefreshCw,
  User,
  GraduationCap,
  Users,
  ShieldCheck,
  ChevronLeft,
  ChevronDown,
  Eye,
  Megaphone,
  Radio,
  BarChart2,
  CheckCircle2,
  AlertTriangle,
  Building,
  ArrowDown,
  Clock,
  Smile,
  Mic,
  Pin,
  Copy,
  Ban,
} from 'lucide-react';

const DM_EDIT_WINDOW_MS = 15 * 60 * 1000;
function isWithinDmEditWindow(createdAt) {
  if (!createdAt) return false;
  return Date.now() - new Date(createdAt).getTime() <= DM_EDIT_WINDOW_MS;
}

const NO_SELECT_STYLE = {
  WebkitUserSelect: 'none',
  MozUserSelect: 'none',
  msUserSelect: 'none',
  userSelect: 'none',
  WebkitTouchCallout: 'none',
};

/**
 * Parse story-reply prefix `[Replied to story: "..."]\n...` cleanly into structured data.
 */
function parseStoryReply(body) {
  if (!body || typeof body !== 'string') return null;
  const quoted = body.match(/^\[Replied to story:\s*"([^"]*)"\]\s*\n?([\s\S]*)$/i);
  if (quoted) {
    return {
      storyTitle: quoted[1].trim() || 'Status update',
      replyText: quoted[2].trim(),
    };
  }
  const unquoted = body.match(/^\[Replied to story:\s*([^\]]+)\]\s*\n?([\s\S]*)$/i);
  if (unquoted) {
    return {
      storyTitle: unquoted[1].trim() || 'Status update',
      replyText: unquoted[2].trim(),
    };
  }
  const bare = body.match(/^\[Replied to story\]\s*\n?([\s\S]*)$/i);
  if (bare) {
    return {
      storyTitle: 'Status update',
      replyText: bare[1].trim(),
    };
  }
  return null;
}

/**
 * Smooth rubber-band swipe-right & mobile long-press wrapper for Direct Message bubbles (touch & mouse pointer).
 */
function SwipeableDmBubbleWrapper({
  message,
  isMine,
  isHighlighted,
  isPinned = false,
  canEdit = false,
  canDelete = false,
  spacingClass,
  onSwipeReply,
  onPin,
  onEdit,
  onDelete,
  children,
}) {
  const [dragX, setDragX] = useState(0);
  const [actionBarOpen, setActionBarOpen] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const startRef = useRef({ x: 0, y: 0, active: false, axis: null });
  const longPressTimerRef = useRef(null);
  const actionBarRef = useRef(null);
  const MAX_DRAG = 66;
  const TRIGGER_THRESHOLD = 42;

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (!actionBarOpen) return;
    const handleOutside = (e) => {
      if (actionBarRef.current && !actionBarRef.current.contains(e.target)) {
        setActionBarOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [actionBarOpen]);

  useEffect(() => () => clearLongPress(), []);

  const handleCopyBody = () => {
    if (!message.body || message.isDeleted) return;
    navigator.clipboard?.writeText(message.body).catch(() => {});
    setCopiedText(true);
    setActionBarOpen(false);
    setTimeout(() => setCopiedText(false), 1500);
  };

  const beginDrag = (x, y, enableLongPress = false) => {
    if (enableLongPress) {
      window.getSelection?.()?.removeAllRanges?.();
    }
    startRef.current = { x, y, active: true, axis: null };
    if (enableLongPress && !message.isDeleted && !message.isOptimistic) {
      clearLongPress();
      longPressTimerRef.current = setTimeout(() => {
        window.getSelection?.()?.removeAllRanges?.();
        setActionBarOpen(true);
        startRef.current.active = false;
        setDragX(0);
        if (navigator.vibrate) {
          try { navigator.vibrate(18); } catch {}
        }
      }, 450);
    }
  };

  const moveDrag = (x, y) => {
    if (!startRef.current.active) return;
    const dx = x - startRef.current.x;
    const dy = y - startRef.current.y;
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
      clearLongPress();
    }
    if (!startRef.current.axis) {
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
        startRef.current.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      }
      return;
    }
    if (startRef.current.axis === 'x' && dx > 0) {
      setDragX(Math.min(MAX_DRAG, dx * 0.65));
    }
  };

  const endDrag = () => {
    clearLongPress();
    if (!startRef.current.active) return;
    startRef.current.active = false;
    if (dragX >= TRIGGER_THRESHOLD && onSwipeReply && !message.isDeleted) {
      onSwipeReply(message);
    }
    setDragX(0);
  };

  const iconOpacity = Math.min(1, dragX / TRIGGER_THRESHOLD);
  const iconScale = 0.7 + 0.3 * iconOpacity;

  return (
    <div
      id={`dm-msg-${message.id}`}
      style={NO_SELECT_STYLE}
      onContextMenu={(e) => e.preventDefault()}
      onTouchStart={(e) => beginDrag(e.touches[0].clientX, e.touches[0].clientY, true)}
      onTouchMove={(e) => moveDrag(e.touches[0].clientX, e.touches[0].clientY)}
      onTouchEnd={endDrag}
      onTouchCancel={endDrag}
      onMouseDown={(e) => {
        if (e.button === 0 && !e.target.closest('button, a, input, textarea, audio')) {
          beginDrag(e.clientX, e.clientY, false);
        }
      }}
      onMouseMove={(e) => {
        if (startRef.current.active) moveDrag(e.clientX, e.clientY);
      }}
      onMouseUp={endDrag}
      onMouseLeave={endDrag}
      className={`relative flex flex-col ${isMine ? 'items-end' : 'items-start'} group rounded-lg px-0.5 select-none touch-pan-y transition-colors duration-200 ${spacingClass} ${
        isHighlighted ? 'bg-amber-100/80' : ''
      }`}
    >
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

      {/* Mobile Long-Press Action Bar (Reply / Pin) */}
      {actionBarOpen && !message.isDeleted && !message.isOptimistic && (
        <div
          ref={actionBarRef}
          className={`absolute -top-10 z-30 ${
            isMine ? 'right-1' : 'left-1'
          } flex items-center gap-1 px-2 py-1 rounded-full bg-white border border-slate-200 shadow-md`}
        >
          {onSwipeReply && (
            <button
              type="button"
              onClick={() => {
                setActionBarOpen(false);
                onSwipeReply(message);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <Reply className="w-3.5 h-3.5 text-emerald-700" />
              <span>Reply</span>
            </button>
          )}
          {message.body && !message.isDeleted && (
            <button
              type="button"
              onClick={handleCopyBody}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              {copiedText ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-600" />}
              <span>{copiedText ? 'Copied' : 'Copy'}</span>
            </button>
          )}
          {canEdit && onEdit && (
            <button
              type="button"
              onClick={() => {
                setActionBarOpen(false);
                onEdit(message);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <Edit2 className="w-3.5 h-3.5 text-emerald-700" />
              <span>Edit</span>
            </button>
          )}
          {onPin && (
            <button
              type="button"
              onClick={() => {
                setActionBarOpen(false);
                onPin(message);
              }}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                isPinned
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Pin className="w-3.5 h-3.5" />
              <span>{isPinned ? 'Unpin' : 'Pin'}</span>
            </button>
          )}
          {canDelete && onDelete && (
            <button
              type="button"
              onClick={() => {
                setActionBarOpen(false);
                onDelete(message);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          )}
        </div>
      )}

      <div
        style={{
          transform: dragX > 0 ? `translateX(${dragX}px)` : 'translateX(0px)',
          transition: dragX === 0 ? 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none',
        }}
        className={`w-full flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
      >
        {children}
      </div>
    </div>
  );
}

export default function MessagingWorkspace({ portalRole = 'ADMIN', fillParent = false }) {
  const { user } = useAuth();
  const isAdmin = portalRole === 'ADMIN' || user?.role === 'ADMIN';

  // Navigation Mode: 'DIRECT' | 'BROADCAST'
  const [workspaceMode, setWorkspaceMode] = useState('DIRECT');

  // =========================================================================
  // DIRECT MESSAGING STATE
  // =========================================================================
  const [conversations, setConversations] = useState([]);
  const [selectedConvId, setSelectedConvId] = useState(null);
  const [activeThread, setActiveThread] = useState(null);
  const [threadLoading, setThreadLoading] = useState(false);
  const [listLoading, setListLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState('all'); // 'all' | 'unread' | 'archived'
  const [searchQuery, setSearchQuery] = useState('');
  const [globalUnreadCount, setGlobalUnreadCount] = useState(0);
  const [directUnreadCount, setDirectUnreadCount] = useState(0);
  const [broadcastUnreadCount, setBroadcastUnreadCount] = useState(0);

  // Direct Composer State
  const [messageText, setMessageText] = useState('');
  const [attachedFile, setAttachedFile] = useState(null);
  const [replyToMessage, setReplyToMessage] = useState(null);
  const [sending, setSending] = useState(false);
  const [composerError, setComposerError] = useState('');
  const [dmEmojiOpen, setDmEmojiOpen] = useState(false);
  const dmInputRef = useRef(null);
  const lastDmTypingPingRef = useRef(0);

  // Voice Note Recording State (Compact WhatsApp-Style, Web Audio 100Hz HPF + 1.45x Gain + Limiter, 128kbps)
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef(null);
  const recordChunksRef = useRef([]);
  const recordStreamRef = useRef(null);
  const recordAudioCtxRef = useRef(null);
  const recordTimerRef = useRef(null);
  const recordActionRef = useRef('cancel');
  const recordSecondsRef = useRef(0);

  const stopRecordingResources = useCallback(() => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (recordStreamRef.current) {
      recordStreamRef.current.getTracks().forEach((t) => {
        try { t.stop(); } catch {}
      });
      recordStreamRef.current = null;
    }
    if (recordAudioCtxRef.current) {
      try { recordAudioCtxRef.current.close(); } catch {}
      recordAudioCtxRef.current = null;
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
    setRecordSeconds(0);
  }, []);

  useEffect(() => () => stopRecordingResources(), [stopRecordingResources]);

  const handleInsertDmEmoji = (emoji) => {
    const el = dmInputRef.current;
    if (el && typeof el.selectionStart === 'number') {
      const start = el.selectionStart;
      const end = el.selectionEnd ?? start;
      const next = messageText.slice(0, start) + emoji + messageText.slice(end);
      setMessageText(next);
      requestAnimationFrame(() => {
        el.focus();
        const pos = start + emoji.length;
        el.setSelectionRange(pos, pos);
      });
    } else {
      setMessageText((prev) => prev + emoji);
    }
  };

  // Edit Message State
  const [editingDmMessage, setEditingDmMessage] = useState(null);

  // New Direct Message Modal State
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [recipients, setRecipients] = useState([]);
  const [recipientsLoading, setRecipientsLoading] = useState(false);
  const [recipientSearch, setRecipientSearch] = useState('');
  const [recipientRoleFilter, setRecipientRoleFilter] = useState('');
  const [selectedRecipient, setSelectedRecipient] = useState(null);
  const [newSubject, setNewSubject] = useState('');
  const [newBody, setNewBody] = useState('');
  const [newFile, setNewFile] = useState(null);
  const [newModalError, setNewModalError] = useState('');

  // =========================================================================
  // BROADCAST MESSAGING STATE
  // =========================================================================
  const [broadcasts, setBroadcasts] = useState([]);
  const [selectedBroadcastId, setSelectedBroadcastId] = useState(null);
  const [activeBroadcast, setActiveBroadcast] = useState(null);
  const [broadcastLoading, setBroadcastLoading] = useState(false);
  const [broadcastFilter, setBroadcastFilter] = useState('all'); // 'all' | 'unread' | 'archived' (or 'sent' | 'withdrawn' for Admin)
  const [broadcastSearch, setBroadcastSearch] = useState('');

  // Admin Broadcast Composer Modal
  const [isBroadcastModalOpen, setIsBroadcastModalOpen] = useState(false);
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastBody, setBroadcastBody] = useState('');
  const [audienceType, setAudienceType] = useState('ALL_STUDENTS');
  const [selectedClassId, setSelectedClassId] = useState('');
  const [allowReplies, setAllowReplies] = useState(false);
  const [broadcastFile, setBroadcastFile] = useState(null);
  const [previewStats, setPreviewStats] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [showSendConfirmation, setShowSendConfirmation] = useState(false);
  const [broadcastModalError, setBroadcastModalError] = useState('');
  const [classesList, setClassesList] = useState([]);

  // Shared Image Preview Modal
  const [previewImage, setPreviewImage] = useState(null);
  const [imageLoadingId, setImageLoadingId] = useState(null);

  // Refs
  const fileInputRef = useRef(null);
  const newFileInputRef = useRef(null);
  const broadcastFileInputRef = useRef(null);
  const pollingTimerRef = useRef(null);
  const messageListRef = useRef(null);
  const shouldScrollToBottomRef = useRef(false);
  const prevMsgCountRef = useRef(0);
  const [mobileViewportStyle, setMobileViewportStyle] = useState(null);
  const [hasNewMessagePill, setHasNewMessagePill] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [unreadDivider, setUnreadDivider] = useState({ count: 0, firstMessageId: null });
  const [highlightedMsgId, setHighlightedMsgId] = useState(null);

  const isNearBottom = useCallback(() => {
    const el = messageListRef.current;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight <= 120;
  }, []);

  const handleJumpToReply = (targetId) => {
    if (!targetId) return;
    const el = document.getElementById(`dm-msg-${targetId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMsgId(targetId);
      setTimeout(() => setHighlightedMsgId(null), 1600);
    }
  };

  // Whether a conversation thread or broadcast detail is currently open (triggers full-screen mode on mobile < 768px)
  const isMobileActiveView =
    (workspaceMode === 'DIRECT' && Boolean(selectedConvId)) ||
    (workspaceMode === 'BROADCAST' && Boolean(selectedBroadcastId));

  // Lock background scroll & hide mobile chrome/bottom nav while inside an active chat on mobile (< 768px)
  useEffect(() => {
    if (!isMobileActiveView) {
      document.documentElement.classList.remove('mobile-chat-active');
      return;
    }
    document.documentElement.classList.add('mobile-chat-active');
    return () => {
      document.documentElement.classList.remove('mobile-chat-active');
    };
  }, [isMobileActiveView]);

  // Inner-only scroll to latest message (never scrolls the outer window/page)
  const scrollMessagesToBottom = useCallback((smooth = false) => {
    const el = messageListRef.current;
    if (!el) return;
    if (smooth && typeof el.scrollTo === 'function') {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    } else {
      el.scrollTop = el.scrollHeight;
    }
  }, []);

  // Auto-scroll inner message list when opening a thread, sending a message, or receiving a new message while near bottom
  useEffect(() => {
    const msgs = activeThread?.messages || [];
    if (!selectedConvId) {
      prevMsgCountRef.current = 0;
      setHasNewMessagePill(false);
      setUnreadDivider({ count: 0, firstMessageId: null });
      return;
    }

    if (shouldScrollToBottomRef.current) {
      shouldScrollToBottomRef.current = false;
      prevMsgCountRef.current = msgs.length;
      setHasNewMessagePill(false);
      requestAnimationFrame(() => {
        if (unreadDivider.count > 0 && unreadDivider.firstMessageId) {
          const dividerEl = document.getElementById('dm-unread-divider');
          if (dividerEl) {
            dividerEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
            return;
          }
        }
        scrollMessagesToBottom(false);
      });
      return;
    }

    if (msgs.length > prevMsgCountRef.current) {
      const lastMsg = msgs[msgs.length - 1];
      if (lastMsg?.isMine || isNearBottom()) {
        setHasNewMessagePill(false);
        requestAnimationFrame(() => scrollMessagesToBottom(true));
      } else {
        setHasNewMessagePill(true);
      }
    }
    prevMsgCountRef.current = msgs.length;
  }, [selectedConvId, activeThread?.messages?.length, scrollMessagesToBottom, isNearBottom, unreadDivider.count, unreadDivider.firstMessageId]);

  // Lock active mobile chat container to window.visualViewport so the virtual keyboard never pushes the header off-screen
  useEffect(() => {
    if (!isMobileActiveView) {
      setMobileViewportStyle(null);
      return;
    }

    const syncViewport = () => {
      if (window.innerWidth >= 768) {
        setMobileViewportStyle(null);
        return;
      }
      const vv = window.visualViewport;
      if (vv) {
        setMobileViewportStyle({
          height: `${Math.round(vv.height)}px`,
          top: `${Math.round(vv.offsetTop)}px`,
        });
      } else {
        setMobileViewportStyle({
          height: `${window.innerHeight}px`,
          top: '0px',
        });
      }
    };

    const handleVvResize = () => {
      syncViewport();
      if (window.innerWidth < 768) {
        requestAnimationFrame(() => scrollMessagesToBottom(false));
      }
    };

    syncViewport();

    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', handleVvResize);
      vv.addEventListener('scroll', syncViewport);
    }
    window.addEventListener('resize', syncViewport);

    return () => {
      if (vv) {
        vv.removeEventListener('resize', handleVvResize);
        vv.removeEventListener('scroll', syncViewport);
      }
      window.removeEventListener('resize', syncViewport);
    };
  }, [isMobileActiveView, scrollMessagesToBottom]);

  // Fetch Global Unread Count
  const fetchGlobalUnread = async () => {
    try {
      const res = await apiRequest('/messages/unread-count');
      if (res.success) {
        setGlobalUnreadCount(res.unreadCount || 0);
        setDirectUnreadCount(res.directUnreadCount || 0);
        setBroadcastUnreadCount(res.broadcastUnreadCount || 0);
      }
    } catch (err) {
      // non-blocking
    }
  };

  // Fetch Direct Conversations List
  const fetchConversations = async (silent = false) => {
    if (!silent) setListLoading(true);
    try {
      const queryParams = new URLSearchParams({
        filter: activeFilter,
        search: searchQuery,
      });
      const res = await apiRequest(`/messages/conversations?${queryParams.toString()}`);
      if (res.success) {
        setConversations(res.conversations || []);
      }
    } catch (err) {
      console.warn('Failed to load conversations:', err.message);
    } finally {
      if (!silent) setListLoading(false);
    }
  };

  // Fetch Active Thread
  const fetchThread = async (convId, silent = false) => {
    if (!convId) return;
    if (!silent) setThreadLoading(true);
    try {
      const res = await apiRequest(`/messages/conversations/${convId}`);
      if (res.success) {
        setActiveThread(res);
        if (!silent) {
          setUnreadDivider({
            count: res.unreadCount || 0,
            firstMessageId: res.firstUnreadMessageId || null,
          });
        }
        setConversations((prev) =>
          prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c))
        );
        fetchGlobalUnread();
      }
    } catch (err) {
      console.warn('Failed to fetch thread:', err.message);
    } finally {
      if (!silent) setThreadLoading(false);
    }
  };

  // Fetch Broadcasts List
  const fetchBroadcasts = async (silent = false) => {
    if (!silent) setListLoading(true);
    try {
      const endpoint = isAdmin ? '/messages/broadcasts/admin' : '/messages/broadcasts';
      const queryParams = new URLSearchParams({
        filter: broadcastFilter,
        search: broadcastSearch,
      });
      const res = await apiRequest(`${endpoint}?${queryParams.toString()}`);
      if (res.success) {
        setBroadcasts(res.broadcasts || []);
      }
    } catch (err) {
      console.warn('Failed to fetch broadcasts:', err.message);
    } finally {
      if (!silent) setListLoading(false);
    }
  };

  // Fetch Single Broadcast Detail
  const fetchBroadcastDetail = async (bId, silent = false) => {
    if (!bId) return;
    if (!silent) setBroadcastLoading(true);
    try {
      const res = await apiRequest(`/messages/broadcasts/${bId}`);
      if (res.success) {
        setActiveBroadcast(res.broadcast);
        if (!isAdmin) {
          setBroadcasts((prev) =>
            prev.map((b) => (b.broadcastId === bId ? { ...b, isRead: true } : b))
          );
          fetchGlobalUnread();
        }
      }
    } catch (err) {
      console.warn('Failed to load broadcast detail:', err.message);
    } finally {
      if (!silent) setBroadcastLoading(false);
    }
  };

  // Fetch Classes for Broadcast composer
  const fetchClasses = async () => {
    try {
      const res = await apiRequest('/academic/classes');
      if (res.success && res.data) {
        setClassesList(res.data);
      }
    } catch (err) {
      // non-blocking
    }
  };

  // Live Audience Preview Counter
  const fetchAudiencePreview = async () => {
    setPreviewLoading(true);
    try {
      const res = await apiRequest('/messages/broadcasts/preview', {
        method: 'POST',
        body: JSON.stringify({
          audienceType,
          classId: selectedClassId || undefined,
        }),
      });
      if (res.success) {
        setPreviewStats(res);
      }
    } catch (err) {
      setPreviewStats(null);
    } finally {
      setPreviewLoading(false);
    }
  };

  // Effects
  useEffect(() => {
    fetchGlobalUnread();
    if (workspaceMode === 'DIRECT') {
      fetchConversations();
    } else {
      fetchBroadcasts();
    }
  }, [workspaceMode, activeFilter, searchQuery, broadcastFilter, broadcastSearch]);

  useEffect(() => {
    if (isBroadcastModalOpen) {
      fetchClasses();
      fetchAudiencePreview();
    }
  }, [isBroadcastModalOpen, audienceType, selectedClassId]);

  // Fast Live Sync Polling (2.8s while a DM chat is actively open & tab visible, 12s on inbox list)
  useEffect(() => {
    const isFastDmActive = workspaceMode === 'DIRECT' && Boolean(selectedConvId);
    const intervalMs = isFastDmActive ? 2800 : 12000;

    const poll = () => {
      if (document.visibilityState === 'visible') {
        if (workspaceMode === 'DIRECT') {
          if (selectedConvId) fetchThread(selectedConvId, true);
          fetchConversations(true);
        } else {
          fetchBroadcasts(true);
          if (selectedBroadcastId) fetchBroadcastDetail(selectedBroadcastId, true);
        }
        fetchGlobalUnread();
      }
    };

    pollingTimerRef.current = setInterval(poll, intervalMs);
    return () => {
      if (pollingTimerRef.current) clearInterval(pollingTimerRef.current);
    };
  }, [workspaceMode, selectedConvId, selectedBroadcastId, activeFilter, broadcastFilter]);

  // Allowed Recipients for Direct Message Modal
  const fetchRecipients = async () => {
    setRecipientsLoading(true);
    setNewModalError('');
    try {
      const queryParams = new URLSearchParams();
      if (recipientSearch) queryParams.set('search', recipientSearch);
      if (recipientRoleFilter) queryParams.set('role', recipientRoleFilter);
      queryParams.set('limit', '50');

      const res = await apiRequest(`/messages/recipients?${queryParams.toString()}`);
      if (res.success) {
        setRecipients(res.recipients || []);
      }
    } catch (err) {
      setNewModalError(err.message || 'Unable to load allowed recipients.');
    } finally {
      setRecipientsLoading(false);
    }
  };

  useEffect(() => {
    if (isNewModalOpen) {
      fetchRecipients();
    }
  }, [isNewModalOpen, recipientSearch, recipientRoleFilter]);

  // Send Direct Reply or Save Edited DM Message
  const handleSendReply = async (e) => {
    if (e) e.preventDefault();
    const trimmedBody = messageText.trim();
    const fileToSend = attachedFile;
    const replySnapshot = replyToMessage;

    if (editingDmMessage) {
      if (!trimmedBody || sending) return;
      const targetMsg = editingDmMessage;
      setSending(true);
      setComposerError('');
      try {
        const res = await apiRequest(`/messages/messages/${targetMsg.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ body: trimmedBody }),
        });
        if (res.success) {
          setActiveThread((prev) =>
            prev
              ? {
                  ...prev,
                  messages: (prev.messages || []).map((m) =>
                    m.id === targetMsg.id
                      ? { ...m, body: res.body || trimmedBody, editedAt: res.editedAt || new Date().toISOString(), isEdited: true }
                      : m
                  ),
                }
              : prev
          );
          setEditingDmMessage(null);
          setMessageText('');
          fetchConversations(true);
        } else {
          throw new Error(res.message || 'Failed to edit message.');
        }
      } catch (err) {
        setComposerError(err.message || 'Failed to edit message.');
      } finally {
        setSending(false);
      }
      return;
    }

    if ((!trimmedBody && !fileToSend) || sending || !selectedConvId) return;

    const optimisticId = `opt-${Date.now()}`;
    const optimisticMessage = {
      id: optimisticId,
      body: trimmedBody || (fileToSend ? `Sending ${fileToSend.name}...` : ''),
      isMine: true,
      isOptimistic: true,
      status: 'SENDING',
      createdAt: new Date().toISOString(),
      replyTo: replySnapshot
        ? {
            id: replySnapshot.id,
            senderName: replySnapshot.sender?.displayName || replySnapshot.sender?.username || 'Message',
            body: replySnapshot.body,
          }
        : null,
      attachments: [],
    };

    // Instant UI update
    setMessageText('');
    setAttachedFile(null);
    setReplyToMessage(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    setComposerError('');
    setSending(true);

    setActiveThread((prev) =>
      prev ? { ...prev, messages: [...(prev.messages || []), optimisticMessage] } : prev
    );
    requestAnimationFrame(() => scrollMessagesToBottom(true));

    try {
      const formData = new FormData();
      if (trimmedBody) formData.append('body', trimmedBody);
      if (replySnapshot) formData.append('replyToMessageId', replySnapshot.id);
      if (fileToSend) formData.append('file', fileToSend);

      const res = await apiRequest(`/messages/conversations/${selectedConvId}/messages`, {
        method: 'POST',
        body: formData,
      });

      if (res.success) {
        shouldScrollToBottomRef.current = true;
        await fetchThread(selectedConvId, true);
        fetchConversations(true);
      } else {
        throw new Error(res.message || 'Failed to send message.');
      }
    } catch (err) {
      // Roll back optimistic bubble & restore input
      setActiveThread((prev) =>
        prev
          ? { ...prev, messages: (prev.messages || []).filter((m) => m.id !== optimisticId) }
          : prev
      );
      setMessageText(trimmedBody);
      setReplyToMessage(replySnapshot);
      setComposerError(err.message || 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleTriggerDmReply = useCallback((msg) => {
    setEditingDmMessage(null);
    setReplyToMessage(msg);
    const focusInput = () => {
      const el = dmInputRef.current;
      if (el) {
        el.focus();
      }
    };
    focusInput();
    requestAnimationFrame(focusInput);
    setTimeout(focusInput, 0);
  }, []);

  const handleStartEditDmMessage = useCallback((msg) => {
    if (!msg?.id || !msg.body || msg.isDeleted) return;
    setReplyToMessage(null);
    setAttachedFile(null);
    setEditingDmMessage(msg);
    setMessageText(msg.body);
    setComposerError('');
    const focusInput = () => {
      const el = dmInputRef.current;
      if (el) {
        el.focus();
        const len = msg.body.length;
        try { el.setSelectionRange(len, len); } catch {}
      }
    };
    focusInput();
    requestAnimationFrame(focusInput);
    setTimeout(focusInput, 0);
  }, []);

  const handleDeleteDmMessage = async (msg) => {
    if (!msg?.id || !window.confirm('Delete this message for everyone?')) return;
    try {
      const res = await apiRequest(`/messages/messages/${msg.id}`, { method: 'DELETE' });
      if (res.success) {
        setActiveThread((prev) => {
          if (!prev) return prev;
          const wasPinned = prev.conversation?.pinnedMessage?.id === msg.id;
          return {
            ...prev,
            conversation: wasPinned
              ? { ...prev.conversation, pinnedMessageId: null, pinnedMessage: null }
              : prev.conversation,
            messages: (prev.messages || []).map((m) =>
              m.id === msg.id
                ? { ...m, isDeleted: true, body: 'This message was deleted', attachments: [] }
                : m
            ),
          };
        });
        if (editingDmMessage?.id === msg.id) {
          setEditingDmMessage(null);
          setMessageText('');
        }
        fetchConversations(true);
      }
    } catch (err) {
      setComposerError(err.message || 'Failed to delete message.');
    }
  };

  // Pin / Unpin DM Message (Available to both participants)
  const handlePinDmMessage = async (msg) => {
    if (!selectedConvId) return;
    const targetId = msg && activeThread?.conversation?.pinnedMessage?.id !== msg.id ? msg.id : null;
    try {
      const res = await apiRequest(`/messages/conversations/${selectedConvId}/pin`, {
        method: 'PATCH',
        body: JSON.stringify({ messageId: targetId }),
      });
      if (res.success && res.data) {
        setActiveThread((prev) =>
          prev
            ? {
                ...prev,
                conversation: {
                  ...prev.conversation,
                  pinnedMessageId: res.data.pinnedMessageId,
                  pinnedMessage: res.data.pinnedMessage,
                },
              }
            : prev
        );
      }
    } catch {
      // non-blocking
    }
  };

  // Send Recorded Voice Note in DM
  const sendDmVoiceBlob = async (blob, mimeType, durationSec) => {
    if (!blob || !selectedConvId) return;
    const ext = mimeType.includes('mp4') ? 'mp4' : mimeType.includes('ogg') ? 'ogg' : 'webm';
    const safeSec = Math.max(1, Math.min(60, Math.round(durationSec || 1)));
    const voiceFile = new File([blob], `voice_${safeSec}s.${ext}`, { type: mimeType });
    const replySnapshot = replyToMessage;

    const optimisticId = `opt-voice-${Date.now()}`;
    const optimisticMessage = {
      id: optimisticId,
      body: '',
      isMine: true,
      isOptimistic: true,
      status: 'SENDING',
      createdAt: new Date().toISOString(),
      replyTo: replySnapshot
        ? {
            id: replySnapshot.id,
            senderName: replySnapshot.sender?.displayName || replySnapshot.sender?.username || 'Message',
            body: replySnapshot.body,
          }
        : null,
      attachments: [
        {
          id: optimisticId,
          originalName: voiceFile.name,
          mimeType,
          isAudio: true,
          isImage: false,
          contentUrl: null,
          hoursLeft: 168,
          isExpired: false,
        },
      ],
    };

    setReplyToMessage(null);
    setComposerError('');
    setSending(true);
    setActiveThread((prev) =>
      prev ? { ...prev, messages: [...(prev.messages || []), optimisticMessage] } : prev
    );
    requestAnimationFrame(() => scrollMessagesToBottom(true));

    try {
      const formData = new FormData();
      formData.append('file', voiceFile);
      if (replySnapshot) formData.append('replyToMessageId', String(replySnapshot.id));
      const res = await apiRequest(`/messages/conversations/${selectedConvId}/messages`, {
        method: 'POST',
        body: formData,
      });
      if (res.success) {
        shouldScrollToBottomRef.current = true;
        await fetchThread(selectedConvId, true);
        fetchConversations(true);
      } else {
        throw new Error(res.message || 'Failed to send voice note.');
      }
    } catch (err) {
      setActiveThread((prev) =>
        prev
          ? { ...prev, messages: (prev.messages || []).filter((m) => m.id !== optimisticId) }
          : prev
      );
      setComposerError(err.message || 'Failed to send voice note.');
    } finally {
      setSending(false);
    }
  };

  const handleStartDmRecording = async () => {
    if (isRecording || sending || !selectedConvId) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setComposerError('Voice recording is not supported on this browser.');
      return;
    }
    setComposerError('');
    setDmEmojiOpen(false);
    try {
      const rawStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1,
          sampleRate: 48000,
        },
      });

      let streamToRecord = rawStream;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx({ sampleRate: 48000 });
          if (ctx.state === 'suspended') await ctx.resume();
          const source = ctx.createMediaStreamSource(rawStream);

          const highPass = ctx.createBiquadFilter();
          highPass.type = 'highpass';
          highPass.frequency.value = 100;
          highPass.Q.value = 0.7;

          const gainNode = ctx.createGain();
          gainNode.gain.value = 1.45;

          const limiter = ctx.createDynamicsCompressor();
          limiter.threshold.value = -6;
          limiter.knee.value = 12;
          limiter.ratio.value = 6;
          limiter.attack.value = 0.005;
          limiter.release.value = 0.1;

          const destination = ctx.createMediaStreamDestination();
          source.connect(highPass);
          highPass.connect(gainNode);
          gainNode.connect(limiter);
          limiter.connect(destination);

          recordAudioCtxRef.current = ctx;
          streamToRecord = destination.stream;
        }
      } catch {
        streamToRecord = rawStream;
      }

      const preferredMimes = [
        'audio/mp4;codecs=mp4a.40.2',
        'audio/mp4',
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
      ];
      const chosenMime =
        preferredMimes.find(
          (m) => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(m)
        ) || '';
      const recorderOptions = chosenMime
        ? { mimeType: chosenMime, audioBitsPerSecond: 128000 }
        : { audioBitsPerSecond: 128000 };
      const recorder = new MediaRecorder(streamToRecord, recorderOptions);

      recordStreamRef.current = rawStream;
      mediaRecorderRef.current = recorder;
      recordChunksRef.current = [];
      recordActionRef.current = 'cancel';
      recordSecondsRef.current = 0;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        const action = recordActionRef.current;
        const chunks = recordChunksRef.current;
        const finalMime = recorder.mimeType || chosenMime || 'audio/webm';
        const finalSec = recordSecondsRef.current;
        stopRecordingResources();
        if (action === 'send' && chunks.length > 0) {
          const blob = new Blob(chunks, { type: finalMime });
          sendDmVoiceBlob(blob, finalMime, finalSec);
        }
      };

      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);

      recordTimerRef.current = setInterval(() => {
        recordSecondsRef.current += 1;
        setRecordSeconds(recordSecondsRef.current);
        if (recordSecondsRef.current >= 60) {
          recordActionRef.current = 'send';
          if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
          }
        }
      }, 1000);
    } catch {
      stopRecordingResources();
      setComposerError('Microphone permission denied. Please allow mic access to record voice notes.');
    }
  };

  const handleStopDmRecording = (action = 'send') => {
    recordActionRef.current = action;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      stopRecordingResources();
    }
  };

  const handleCloseNewModal = () => {
    setIsNewModalOpen(false);
    setSelectedRecipient(null);
    setNewSubject('');
    setNewBody('');
    setNewFile(null);
    setRecipientSearch('');
    setRecipientRoleFilter('');
    setNewModalError('');
    if (newFileInputRef.current) newFileInputRef.current.value = '';
  };

  // Submit New Direct Conversation
  const handleCreateNewConversation = async (e) => {
    if (e) e.preventDefault();
    if (!selectedRecipient) {
      setNewModalError('Please select a recipient.');
      return;
    }
    if (!newBody.trim() && !newFile) {
      setNewModalError('Please enter a message or attach a file.');
      return;
    }

    setSending(true);
    setNewModalError('');

    try {
      const formData = new FormData();
      formData.append('recipientId', selectedRecipient.id);
      if (newSubject.trim()) formData.append('subject', newSubject.trim());
      if (newBody.trim()) formData.append('body', newBody.trim());
      if (newFile) formData.append('file', newFile);

      const res = await apiRequest('/messages/conversations', {
        method: 'POST',
        body: formData,
      });

      if (res.success && res.conversationId) {
        handleCloseNewModal();

        shouldScrollToBottomRef.current = true;
        setWorkspaceMode('DIRECT');
        setSelectedConvId(res.conversationId);
        fetchConversations();
        fetchThread(res.conversationId);
        fetchGlobalUnread();
      }
    } catch (err) {
      setNewModalError(err.message || 'Failed to create conversation.');
    } finally {
      setSending(false);
    }
  };

  // Submit New Broadcast (Admin Only)
  const handleSendBroadcast = async (e) => {
    if (e) e.preventDefault();
    if (!broadcastTitle.trim()) {
      setBroadcastModalError('Broadcast title is required.');
      return;
    }
    if (!broadcastBody.trim()) {
      setBroadcastModalError('Broadcast message body is required.');
      return;
    }
    if (audienceType.startsWith('CLASS_') && !selectedClassId) {
      setBroadcastModalError('Please select a specific class for this audience.');
      return;
    }

    setSending(true);
    setBroadcastModalError('');

    try {
      const formData = new FormData();
      formData.append('title', broadcastTitle.trim());
      formData.append('body', broadcastBody.trim());
      formData.append('audienceType', audienceType);
      if (selectedClassId) formData.append('classId', selectedClassId);
      formData.append('allowReplies', allowReplies ? 'true' : 'false');
      if (broadcastFile) formData.append('file', broadcastFile);

      const res = await apiRequest('/messages/broadcasts', {
        method: 'POST',
        body: formData,
      });

      if (res.success && res.broadcastId) {
        setIsBroadcastModalOpen(false);
        setShowSendConfirmation(false);
        setBroadcastTitle('');
        setBroadcastBody('');
        setBroadcastFile(null);
        setAllowReplies(false);
        setSelectedClassId('');
        if (broadcastFileInputRef.current) broadcastFileInputRef.current.value = '';

        setWorkspaceMode('BROADCAST');
        setSelectedBroadcastId(res.broadcastId);
        fetchBroadcasts();
        fetchBroadcastDetail(res.broadcastId);
        fetchGlobalUnread();
      }
    } catch (err) {
      setBroadcastModalError(err.message || 'Failed to send broadcast.');
      setShowSendConfirmation(false);
    } finally {
      setSending(false);
    }
  };

  // Admin Withdraw Broadcast
  const handleWithdrawBroadcast = async (bId) => {
    if (!window.confirm('Are you sure you want to withdraw this broadcast? Recipients will no longer be able to view it.')) return;
    try {
      const res = await apiRequest(`/messages/broadcasts/${bId}`, {
        method: 'DELETE',
      });
      if (res.success) {
        fetchBroadcasts(true);
        if (selectedBroadcastId === bId) {
          fetchBroadcastDetail(bId, true);
        }
      }
    } catch (err) {
      alert(err.message || 'Failed to withdraw broadcast.');
    }
  };

  // Recipient Reply to Admin privately (when allowReplies = true)
  const handleReplyPrivatelyToAdmin = (broadcast) => {
    setWorkspaceMode('DIRECT');
    setIsNewModalOpen(true);
    setNewSubject(`Re: ${broadcast.title}`);
    setNewBody('');
    if (broadcast.senderAdminId) {
      setSelectedRecipient({
        id: broadcast.senderAdminId,
        displayName: 'Institute Administration',
        role: 'ADMIN',
        context: 'Institute Administrator',
      });
    }
  };

  // Image Preview Handler
  const handlePreviewImage = async (attachment, isBroadcast = false) => {
    try {
      setImageLoadingId(attachment.id);
      const url = isBroadcast
        ? `/messages/broadcasts/attachments/${attachment.id}/content`
        : `/messages/attachments/${attachment.id}/content`;
      const blobUrl = await fetchProtectedAssetBlobUrl(url);
      setPreviewImage({ blobUrl, name: attachment.originalName });
    } catch (err) {
      alert('Unable to load image preview.');
    } finally {
      setImageLoadingId(null);
    }
  };

  const handleCloseImagePreview = () => {
    if (previewImage?.blobUrl) {
      revokeProtectedAssetBlobUrl(previewImage.blobUrl);
    }
    setPreviewImage(null);
  };

  // File Download Handler
  const handleDownloadFile = async (attachment, isBroadcast = false) => {
    try {
      const url = isBroadcast
        ? `/messages/broadcasts/attachments/${attachment.id}/content?download=1`
        : `/messages/attachments/${attachment.id}/content?download=1`;
      await downloadAuthenticatedFile(url, attachment.originalName);
    } catch (err) {
      alert(`Download failed: ${err.message}`);
    }
  };

  // Timestamp Formatter
  const formatTime = (dateStr) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();

    const yesterday = new Date();
    yesterday.setDate(now.getDate() - 1);
    const isYesterday = date.toDateString() === yesterday.toDateString();

    if (isToday) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    if (isYesterday) {
      return `Yesterday ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    }
    return date.toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  // Bubble-only Time Formatter (e.g. 12:31 PM)
  const formatBubbleTime = (dateStr) => {
    if (!dateStr) return '';
    return new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  // Date Divider Formatter (Today / Yesterday / Dec 28, 2026)
  const formatDateDivider = (dateStr) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const now = new Date();
    if (date.toDateString() === now.toDateString()) return 'Today';
    const yesterday = new Date();
    yesterday.setDate(now.getDate() - 1);
    if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
    return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
  };

  // Last Seen Formatter for WhatsApp-style DM presence header
  const formatLastSeen = (dateStr) => {
    if (!dateStr) return null;
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return null;
    const now = new Date();
    const timeStr = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    if (d.toDateString() === now.toDateString()) return `Last seen today at ${timeStr}`;
    const yesterday = new Date();
    yesterday.setDate(now.getDate() - 1);
    if (d.toDateString() === yesterday.toDateString()) return `Last seen yesterday at ${timeStr}`;
    const datePart = d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    return `Last seen ${datePart} at ${timeStr}`;
  };

  // Role-based Circular Avatar Color Helper
  const getAvatarColor = (role) => {
    switch ((role || '').toUpperCase()) {
      case 'ADMIN':
      case 'SUPER_ADMIN':
        return 'bg-emerald-700 text-white';
      case 'TEACHER':
        return 'bg-teal-600 text-white';
      case 'PARENT':
        return 'bg-indigo-600 text-white';
      default:
        return 'bg-slate-700 text-white';
    }
  };

  return (
    <div
      className={`flex flex-col overflow-hidden bg-white md:rounded-2xl md:border md:border-slate-200 md:shadow-xs ${
        fillParent
          ? 'flex-1 min-h-0'
          : 'md:h-[calc(100dvh-160px)] md:min-h-[520px]'
      } ${isMobileActiveView ? 'min-h-0' : fillParent ? 'min-h-0' : 'min-h-[calc(100dvh-132px)] md:min-h-0'}`}
    >
      {/* Top Workspace Mode Selector (Chats vs Broadcasts) — hidden on mobile when inside an active chat */}
      <div
        className={`shrink-0 bg-white border-b border-slate-100 md:border-slate-200 px-3 sm:px-4 py-2.5 items-center justify-between gap-2 ${
          isMobileActiveView ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-full md:w-auto">
          <button
            type="button"
            onClick={() => {
              setWorkspaceMode('DIRECT');
              setSelectedBroadcastId(null);
              setActiveBroadcast(null);
            }}
            className={`flex-1 md:flex-none flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
              workspaceMode === 'DIRECT'
                ? 'bg-white text-emerald-700 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5 shrink-0" />
            <span>Chats</span>
            {directUnreadCount > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] leading-none font-bold bg-emerald-600 text-white rounded-full">
                {directUnreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setWorkspaceMode('BROADCAST');
              setSelectedConvId(null);
              setActiveThread(null);
            }}
            className={`flex-1 md:flex-none flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
              workspaceMode === 'BROADCAST'
                ? 'bg-white text-emerald-700 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Megaphone className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>Broadcasts</span>
            {broadcastUnreadCount > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] leading-none font-bold bg-amber-500 text-white rounded-full">
                {broadcastUnreadCount}
              </span>
            )}
          </button>
        </div>

        {/* Desktop Global Actions (Mobile uses WhatsApp-style FAB) */}
        <div className="hidden md:flex items-center gap-2 shrink-0">
          {workspaceMode === 'DIRECT' ? (
            <button
              type="button"
              onClick={() => setIsNewModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 text-white rounded-xl text-xs font-semibold hover:bg-emerald-700 active:scale-95 transition-all shadow-xs"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>New Message</span>
            </button>
          ) : (
            isAdmin && (
              <button
                type="button"
                onClick={() => setIsBroadcastModalOpen(true)}
                className="flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-500 text-slate-950 rounded-xl text-xs font-bold hover:bg-amber-400 active:scale-95 transition-all shadow-xs"
              >
                <Radio className="w-3.5 h-3.5" />
                <span>+ New Broadcast</span>
              </button>
            )
          )}
        </div>
      </div>

      {/* Main Split-View Workspace */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* ========================================================================= */}
        {/* LEFT COLUMN: LIST (DIRECT CONVERSATIONS OR BROADCASTS)                   */}
        {/* ========================================================================= */}
        <aside
          className={`w-full md:w-80 lg:w-96 flex-shrink-0 flex flex-col min-h-0 md:border-r md:border-slate-200 bg-white ${
            (workspaceMode === 'DIRECT' && selectedConvId) || (workspaceMode === 'BROADCAST' && selectedBroadcastId)
              ? 'hidden md:flex'
              : 'flex'
          }`}
        >
          {/* List Search & Filter Header */}
          <div className="shrink-0 px-3.5 pt-3 pb-2.5 border-b border-slate-100 bg-white space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder={workspaceMode === 'DIRECT' ? 'Search chats...' : 'Search broadcasts...'}
                value={workspaceMode === 'DIRECT' ? searchQuery : broadcastSearch}
                onChange={(e) =>
                  workspaceMode === 'DIRECT' ? setSearchQuery(e.target.value) : setBroadcastSearch(e.target.value)
                }
                className="w-full pl-10 pr-4 py-2 text-xs rounded-full bg-slate-100 border-0 focus:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 text-slate-800 placeholder:text-slate-400 transition-all"
              />
            </div>

            {/* Filter Pills */}
            <div className="flex items-center gap-1.5 text-xs">
              {(workspaceMode === 'DIRECT'
                ? [
                    { key: 'all', label: 'All' },
                    { key: 'unread', label: 'Unread' },
                    { key: 'archived', label: 'Archived' },
                  ]
                : isAdmin
                ? [
                    { key: 'all', label: 'All Sent' },
                    { key: 'sent', label: 'Active' },
                    { key: 'withdrawn', label: 'Withdrawn' },
                  ]
                : [
                    { key: 'all', label: 'All' },
                    { key: 'unread', label: 'Unread' },
                    { key: 'archived', label: 'Archived' },
                  ]
              ).map((f) => {
                const isActive = (workspaceMode === 'DIRECT' ? activeFilter : broadcastFilter) === f.key;
                return (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() =>
                      workspaceMode === 'DIRECT' ? setActiveFilter(f.key) : setBroadcastFilter(f.key)
                    }
                    className={`px-3 py-1 rounded-full transition-all text-xs ${
                      isActive
                        ? 'bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200/80'
                        : 'bg-slate-100/80 text-slate-600 font-medium hover:bg-slate-200/70'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* List Scroll Area (Independent Scroll) */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-white pb-20 md:pb-2">
            {workspaceMode === 'DIRECT' ? (
              /* WhatsApp-Style Direct Conversation Rows */
              conversations.length === 0 ? (
                <div className="p-8 text-center text-slate-400 space-y-3">
                  <MessageSquare className="w-9 h-9 mx-auto text-slate-300 stroke-[1.5]" />
                  <div>
                    <p className="text-sm font-semibold text-slate-700">No conversations yet</p>
                    <p className="text-xs text-slate-400 mt-0.5">Tap the button below to start a private chat.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsNewModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 text-white rounded-full text-xs font-semibold hover:bg-emerald-700 transition-all shadow-xs cursor-pointer"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    <span>New Message</span>
                  </button>
                </div>
              ) : (
                conversations.map((conv) => {
                  const isSelected = selectedConvId === conv.id;
                  const other = conv.otherParticipant;
                  return (
                    <div
                      key={conv.id}
                      onClick={() => {
                        if (isRecording) handleStopDmRecording('cancel');
                        shouldScrollToBottomRef.current = true;
                        setSelectedConvId(conv.id);
                        fetchThread(conv.id);
                      }}
                      className={`pl-3.5 cursor-pointer transition-colors flex items-center gap-3 hover:bg-slate-50 active:bg-slate-100/80 ${
                        isSelected ? 'bg-amber-50/70 border-l-4 border-amber-500 pl-2.5' : ''
                      }`}
                    >
                      <div
                        className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 font-bold text-base shadow-2xs ${getAvatarColor(
                          other?.role
                        )}`}
                      >
                        {other?.displayName ? other.displayName.charAt(0).toUpperCase() : <User className="w-5 h-5" />}
                      </div>

                      <div className="flex-1 min-w-0 py-3 pr-3.5 border-b border-slate-100">
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <h4 className="text-sm font-semibold text-slate-900 truncate">
                              {other?.displayName || other?.username || 'User'}
                            </h4>
                            {other?.role && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 uppercase shrink-0">
                                {other.role}
                              </span>
                            )}
                          </div>
                          <span
                            className={`text-[11px] flex-shrink-0 ${
                              conv.unreadCount > 0 ? 'font-semibold text-emerald-600' : 'text-slate-400'
                            }`}
                          >
                            {formatTime(conv.lastMessageAt)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          {(() => {
                            const sr = parseStoryReply(conv.lastMessage?.body);
                            const previewText = sr
                              ? `Replied to story: ${sr.replyText || sr.storyTitle}`
                              : conv.lastMessage?.body || conv.subject || 'No messages yet';
                            return (
                              <p
                                className={`text-sm truncate ${
                                  conv.unreadCount > 0 ? 'font-medium text-slate-800' : 'text-slate-500'
                                }`}
                              >
                                {conv.lastMessage?.hasAttachment && (
                                  <Paperclip className="w-3.5 h-3.5 inline mr-1 text-slate-400" />
                                )}
                                {previewText}
                              </p>
                            );
                          })()}
                          {conv.unreadCount > 0 && (
                            <span className="min-w-[20px] h-5 px-1.5 inline-flex items-center justify-center text-[11px] font-bold bg-emerald-500 text-white rounded-full flex-shrink-0">
                              {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )
            ) : (
              /* Broadcast Rows */
              broadcasts.length === 0 ? (
                <div className="p-8 text-center text-slate-400 space-y-2">
                  <Megaphone className="w-9 h-9 mx-auto text-amber-300 stroke-[1.5]" />
                  <p className="text-sm font-semibold text-slate-700">No broadcasts found</p>
                  <p className="text-xs text-slate-400">
                    {isAdmin ? 'Tap the button below to send a campus announcement.' : 'No active institute announcements.'}
                  </p>
                </div>
              ) : (
                broadcasts.map((b) => {
                  const bId = b.broadcastId || b.id;
                  const isSelected = selectedBroadcastId === bId;
                  const isUnread = !b.isRead && !isAdmin;

                  return (
                    <div
                      key={bId}
                      onClick={() => {
                        setSelectedBroadcastId(bId);
                        fetchBroadcastDetail(bId);
                      }}
                      className={`pl-3.5 cursor-pointer transition-colors flex items-center gap-3 hover:bg-amber-50/40 active:bg-amber-50/70 ${
                        isSelected ? 'bg-amber-50/70 border-l-4 border-amber-500 pl-2.5' : ''
                      }`}
                    >
                      <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center flex-shrink-0 font-bold border border-amber-200/80">
                        <Megaphone className="w-5 h-5 text-amber-700" />
                      </div>

                      <div className="flex-1 min-w-0 py-3 pr-3.5 border-b border-slate-100">
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <h4 className={`text-sm truncate ${isUnread ? 'font-bold text-slate-900' : 'font-semibold text-slate-800'}`}>
                            {b.title}
                          </h4>
                          <span className="text-[11px] text-slate-400 flex-shrink-0">
                            {formatTime(b.createdAt)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm text-slate-500 truncate">{b.body}</p>
                          {isAdmin ? (
                            <span className="text-[10px] text-slate-500 font-mono flex-shrink-0">
                              {b.readCount}/{b.recipientCount}
                            </span>
                          ) : (
                            isUnread && (
                              <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-500 text-white rounded-full flex-shrink-0">
                                NEW
                              </span>
                            )
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )
            )}
          </div>
        </aside>

        {/* ========================================================================= */}
        {/* RIGHT COLUMN: DETAIL VIEW (ACTIVE CONVERSATION OR BROADCAST)              */}
        {/* ========================================================================= */}
        <main
          style={isMobileActiveView && mobileViewportStyle ? mobileViewportStyle : undefined}
          className={
            isMobileActiveView
              ? 'fixed inset-x-0 top-0 z-[60] flex flex-col h-[100dvh] overflow-hidden bg-slate-50 md:static md:inset-auto md:z-auto md:h-auto md:flex-1 md:min-w-0 md:min-h-0 md:bg-white'
              : 'hidden md:flex md:flex-1 md:min-w-0 md:min-h-0 md:flex-col md:bg-white'
          }
        >
          {workspaceMode === 'DIRECT' ? (
            /* DIRECT CONVERSATION THREAD */
            selectedConvId ? (
              <>
                {/* Active Header (Sticky / Pinned Top) */}
                <div className="shrink-0 px-3 sm:px-4 py-2.5 sm:py-3 border-b border-slate-200 bg-white flex items-center justify-between gap-2 z-10">
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedConvId(null);
                        setActiveThread(null);
                        setReplyToMessage(null);
                      }}
                      aria-label="Back to conversations"
                      className="md:hidden p-2 -ml-1 rounded-xl text-slate-700 hover:bg-slate-100 active:scale-95 transition-all shrink-0"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm shrink-0 ${getAvatarColor(
                        activeThread?.conversation?.otherParticipant?.role
                      )}`}
                    >
                      {activeThread?.conversation?.otherParticipant?.displayName?.charAt(0).toUpperCase() || <User className="w-4 h-4" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 truncate">
                          {activeThread?.conversation?.otherParticipant?.displayName || 'Conversation'}
                        </h3>
                        {activeThread?.conversation?.otherParticipant?.role && (
                          <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 uppercase shrink-0">
                            {activeThread.conversation.otherParticipant.role}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] truncate">
                        {activeThread?.isTyping ? (
                          <span className="font-semibold text-emerald-600 inline-flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            <span>typing...</span>
                          </span>
                        ) : activeThread?.conversation?.otherParticipant?.isOnline ? (
                          <span className="font-semibold text-emerald-600 inline-flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            <span>Online</span>
                          </span>
                        ) : activeThread?.conversation?.otherParticipant?.lastSeenAt ? (
                          <span className="text-slate-500">
                            {formatLastSeen(activeThread.conversation.otherParticipant.lastSeenAt)}
                          </span>
                        ) : (
                          <span className="text-slate-500">
                            {activeThread?.conversation?.otherParticipant?.context ||
                              activeThread?.conversation?.subject ||
                              'Direct Message'}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Slim Pinned Message Banner (DM - Both Participants) */}
                {activeThread?.conversation?.pinnedMessage && (
                  <div className="shrink-0 px-3 sm:px-4 py-1.5 bg-white border-b border-slate-200/80 flex items-center justify-between gap-2 z-10">
                    <button
                      type="button"
                      onClick={() => handleJumpToReply(activeThread.conversation.pinnedMessage.id)}
                      className="flex-1 min-w-0 flex items-center gap-2 text-left group cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-[10.5px] font-semibold shrink-0">
                        <Pin className="w-3 h-3" />
                        <span>Pinned</span>
                      </span>
                      <span className="text-[12.5px] text-slate-700 group-hover:text-slate-950 truncate chat-emoji-font">
                        {activeThread.conversation.pinnedMessage.body ||
                          (activeThread.conversation.pinnedMessage.attachmentType === 'AUDIO'
                            ? 'Voice Message'
                            : activeThread.conversation.pinnedMessage.attachmentType === 'IMAGE'
                            ? 'Shared Photo'
                            : activeThread.conversation.pinnedMessage.attachmentName || 'Attachment')}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePinDmMessage(null)}
                      title="Unpin message"
                      aria-label="Unpin message"
                      className="p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0 cursor-pointer transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Message Stream Wrapper (Independent scroll + Floating Scroll-to-Bottom button) */}
                <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden bg-[#EFEAE2]/75">
                <div
                  ref={messageListRef}
                  onScroll={(e) => {
                    const el = e.currentTarget;
                    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
                    setShowScrollBottom(distFromBottom > 180);
                    if (hasNewMessagePill && distFromBottom <= 120) {
                      setHasNewMessagePill(false);
                    }
                  }}
                  className="flex-1 min-h-0 overflow-y-auto px-2.5 sm:px-4 py-2.5 overscroll-contain"
                >
                  {threadLoading && !activeThread ? (
                    <div className="h-full flex items-center justify-center">
                      <RefreshCw className="w-5 h-5 animate-spin text-slate-400" />
                    </div>
                  ) : (
                    activeThread?.messages?.map((msg, index) => {
                      const isMine = msg.isMine;
                      const prevMsg = index > 0 ? activeThread.messages[index - 1] : null;
                      const currDateKey = msg.createdAt ? new Date(msg.createdAt).toDateString() : '';
                      const prevDateKey = prevMsg?.createdAt ? new Date(prevMsg.createdAt).toDateString() : '';
                      const showDateDivider = currDateKey && currDateKey !== prevDateKey;
                      const showUnreadDivider = Boolean(
                        unreadDivider.count > 0 && unreadDivider.firstMessageId === msg.id
                      );
                      const isSameSenderAsPrev =
                        !showDateDivider && !showUnreadDivider && prevMsg && prevMsg.isMine === msg.isMine;
                      const spacingClass =
                        index === 0 || showDateDivider || showUnreadDivider
                          ? ''
                          : isSameSenderAsPrev
                          ? 'mt-1'
                          : 'mt-2.5';

                      const isPinnedMsg = activeThread?.conversation?.pinnedMessage?.id === msg.id;
                      const canEditDm = Boolean(
                        isMine &&
                          !msg.isDeleted &&
                          !msg.isOptimistic &&
                          msg.body &&
                          isWithinDmEditWindow(msg.createdAt)
                      );
                      const canDeleteDm = Boolean(isMine && !msg.isDeleted && !msg.isOptimistic);
                      const audioAtt = !msg.isDeleted ? msg.attachments?.find((a) => a.isAudio) : null;
                      const nonAudioAttachments = !msg.isDeleted
                        ? (msg.attachments || []).filter((a) => !a.isAudio)
                        : [];

                      const renderDmInlineMeta = (extraClass = '') => (
                        <span
                          className={`inline-flex items-center gap-1 text-[10.5px] leading-none select-none whitespace-nowrap ${
                            isMine ? 'text-[#54656F]' : 'text-[#667781]'
                          } ${extraClass}`}
                        >
                          {msg.isEdited && <span className="italic text-[10px]">edited</span>}
                          {isPinnedMsg && <Pin className="w-2.5 h-2.5 text-emerald-700 shrink-0" />}
                          <span>{msg.isOptimistic ? 'Sending' : formatBubbleTime(msg.createdAt)}</span>
                          {isMine && !msg.isDeleted && (
                            <span className="inline-flex items-center">
                              {msg.isOptimistic ? (
                                <Clock className="w-3 h-3 animate-pulse text-[#667781]" />
                              ) : msg.status === 'READ' ? (
                                <CheckCheck className="w-3.5 h-3.5 text-[#53BDEB]" />
                              ) : (
                                <Check className="w-3.5 h-3.5 text-[#667781]" />
                              )}
                            </span>
                          )}
                        </span>
                      );

                      return (
                        <React.Fragment key={msg.id}>
                          {showDateDivider && (
                            <div className="my-2.5 flex justify-center">
                              <span className="bg-white/90 text-slate-600 text-[11px] font-medium px-2.5 py-0.5 rounded-md shadow-sm border border-slate-200/70">
                                {formatDateDivider(msg.createdAt)}
                              </span>
                            </div>
                          )}

                          {showUnreadDivider && (
                            <div
                              id="dm-unread-divider"
                              className="my-3 flex items-center gap-2.5 scroll-mt-2"
                            >
                              <div className="flex-1 h-px bg-emerald-500/25" />
                              <span className="px-3 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/80 text-[11px] font-semibold shadow-2xs">
                                {unreadDivider.count} Unread {unreadDivider.count === 1 ? 'Message' : 'Messages'}
                              </span>
                              <div className="flex-1 h-px bg-emerald-500/25" />
                            </div>
                          )}

                          <SwipeableDmBubbleWrapper
                            message={msg}
                            isMine={isMine}
                            isHighlighted={highlightedMsgId === msg.id}
                            isPinned={isPinnedMsg}
                            canEdit={canEditDm}
                            canDelete={canDeleteDm}
                            spacingClass={spacingClass}
                            onSwipeReply={handleTriggerDmReply}
                            onPin={handlePinDmMessage}
                            onEdit={handleStartEditDmMessage}
                            onDelete={handleDeleteDmMessage}
                          >
                            <div className="relative max-w-[85%] md:max-w-[70%]">
                              <div
                                className={`rounded-lg px-2.5 py-1.5 chat-emoji-font text-[14.5px] leading-[1.35] relative ${
                                  isMine
                                    ? `bg-[#D9FDD3] text-[#111B21] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] ${
                                        !isSameSenderAsPrev ? 'rounded-tr-[2px]' : ''
                                      }`
                                    : `bg-white border border-slate-200/75 text-[#111B21] shadow-[0_1px_0.5px_rgba(11,20,26,0.1)] ${
                                        !isSameSenderAsPrev ? 'rounded-tl-[2px]' : ''
                                      }`
                                } ${msg.isOptimistic ? 'opacity-80' : ''}`}
                              >
                                {msg.replyTo && (
                                  <button
                                    type="button"
                                    onClick={() => handleJumpToReply(msg.replyTo.id)}
                                    className="w-full text-left mb-1 px-2 py-1 rounded-md text-[12px] border-l-[3px] border-emerald-600 bg-black/[0.04] hover:bg-black/[0.07] cursor-pointer transition-colors"
                                  >
                                    <p className="font-semibold text-[11px] text-emerald-800 leading-tight">{msg.replyTo.senderName}</p>
                                    <p className="truncate text-slate-600 leading-snug">{msg.replyTo.body || 'Attachment'}</p>
                                  </button>
                                )}

                                {/* Compact WhatsApp-Style Voice Message Player */}
                                {audioAtt && (
                                  <VoiceMessagePlayer
                                    url={audioAtt.contentUrl}
                                    mediaName={audioAtt.originalName}
                                    isMine={isMine}
                                    expiryLabel={formatExpiryLabel(audioAtt.hoursLeft)}
                                    meta={!msg.body ? renderDmInlineMeta() : null}
                                  />
                                )}

                                {msg.isDeleted ? (
                                  <div
                                    style={NO_SELECT_STYLE}
                                    className="flow-root text-[13.5px] italic text-slate-500 select-none"
                                  >
                                    <span className="inline-flex items-center gap-1.5">
                                      <Ban className="w-3.5 h-3.5 shrink-0 opacity-65" />
                                      <span>This message was deleted</span>
                                    </span>
                                    {renderDmInlineMeta('float-right ml-2.5 mt-[3px] -mb-[1px]')}
                                  </div>
                                ) : (
                                  msg.body &&
                                  (() => {
                                    const storyReply = parseStoryReply(msg.body);
                                    if (storyReply) {
                                      return (
                                        <div>
                                          <div className="border-l-[3px] border-emerald-600 rounded-md px-2 py-1 mb-1 bg-black/[0.04]">
                                            <p className="text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                                              Story
                                            </p>
                                            <p className="text-[12px] truncate text-slate-600">
                                              {storyReply.storyTitle}
                                            </p>
                                          </div>
                                          {storyReply.replyText ? (
                                            <div className="flow-root whitespace-pre-wrap break-words">
                                              <span>{storyReply.replyText}</span>
                                              {renderDmInlineMeta('float-right ml-2.5 mt-[4px] -mb-[1px]')}
                                            </div>
                                          ) : (
                                            <div className="mt-0.5 flex justify-end">{renderDmInlineMeta()}</div>
                                          )}
                                        </div>
                                      );
                                    }
                                    return (
                                      <div
                                        style={NO_SELECT_STYLE}
                                        className="flow-root whitespace-pre-wrap break-words select-none"
                                      >
                                        <span>{msg.body}</span>
                                        {renderDmInlineMeta('float-right ml-2.5 mt-[4px] -mb-[1px]')}
                                      </div>
                                    );
                                  })()
                                )}

                                {nonAudioAttachments.map((att) => (
                                  <div
                                    key={att.id}
                                    className="mt-1.5 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border bg-black/[0.04] border-black/[0.06]"
                                  >
                                    {att.isExpired ? (
                                      <span className="text-[11.5px] text-slate-500">
                                        Media expired • Deleted after 7d
                                      </span>
                                    ) : (
                                      <>
                                        <div className="flex items-center gap-2 min-w-0">
                                          {att.isImage ? (
                                            <ImageIcon className="w-4 h-4 text-amber-600 shrink-0" />
                                          ) : (
                                            <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                                          )}
                                          <div className="min-w-0">
                                            <p className="text-[12px] font-semibold truncate text-slate-800 leading-tight">
                                              {att.originalName}
                                            </p>
                                            {att.hoursLeft !== null && att.hoursLeft !== undefined && (
                                              <p className="text-[10px] text-slate-500 leading-none mt-0.5">
                                                {formatExpiryLabel(att.hoursLeft)}
                                              </p>
                                            )}
                                          </div>
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                          {att.isImage && (
                                            <button
                                              type="button"
                                              onClick={() => handlePreviewImage(att, false)}
                                              className="p-1 hover:bg-black/10 rounded text-slate-600 cursor-pointer"
                                            >
                                              <Eye className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() => handleDownloadFile(att, false)}
                                            className="p-1 hover:bg-black/10 rounded text-slate-600 cursor-pointer"
                                          >
                                            <Download className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      </>
                                    )}
                                  </div>
                                ))}

                                {!msg.body && !audioAtt && (
                                  <div className="mt-0.5 flex justify-end">{renderDmInlineMeta()}</div>
                                )}

                                {/* Desktop Hover Actions (Reply / Copy / Edit / Pin / Delete) */}
                                {!msg.isDeleted && !msg.isOptimistic && (
                                  <div
                                    className={`hidden md:flex items-center gap-0.5 absolute top-0.5 ${
                                      isMine ? 'right-full mr-1.5' : 'left-full ml-1.5'
                                    } opacity-0 group-hover:opacity-100 transition-opacity`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => handleTriggerDmReply(msg)}
                                      title="Reply"
                                      className="p-1.5 rounded-full bg-white border border-slate-200 text-slate-500 hover:text-emerald-700 hover:border-emerald-300 shadow-2xs cursor-pointer"
                                    >
                                      <Reply className="w-3 h-3" />
                                    </button>
                                    {msg.body && (
                                      <button
                                        type="button"
                                        onClick={() => navigator.clipboard?.writeText(msg.body).catch(() => {})}
                                        title="Copy text"
                                        className="p-1.5 rounded-full bg-white border border-slate-200 text-slate-500 hover:text-slate-900 hover:border-slate-300 shadow-2xs cursor-pointer"
                                      >
                                        <Copy className="w-3 h-3" />
                                      </button>
                                    )}
                                    {canEditDm && (
                                      <button
                                        type="button"
                                        onClick={() => handleStartEditDmMessage(msg)}
                                        title="Edit message"
                                        className="p-1.5 rounded-full bg-white border border-slate-200 text-slate-500 hover:text-emerald-700 hover:border-emerald-300 shadow-2xs cursor-pointer"
                                      >
                                        <Edit2 className="w-3 h-3" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => handlePinDmMessage(msg)}
                                      title={isPinnedMsg ? 'Unpin Message' : 'Pin Message'}
                                      className={`p-1.5 rounded-full bg-white border shadow-2xs cursor-pointer ${
                                        isPinnedMsg
                                          ? 'border-emerald-300 text-emerald-700 bg-emerald-50'
                                          : 'border-slate-200 text-slate-500 hover:text-emerald-700 hover:border-emerald-300'
                                      }`}
                                    >
                                      <Pin className="w-3 h-3" />
                                    </button>
                                    {canDeleteDm && (
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteDmMessage(msg)}
                                        title="Delete for Everyone"
                                        className="p-1.5 rounded-full bg-white border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 shadow-2xs cursor-pointer"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          </SwipeableDmBubbleWrapper>
                        </React.Fragment>
                      );
                    })
                  )}
                </div>

                {/* Floating Scroll-to-Bottom (v) Pill Button when scrolled up */}
                {(showScrollBottom || hasNewMessagePill) && (
                  <button
                    type="button"
                    onClick={() => {
                      setHasNewMessagePill(false);
                      setShowScrollBottom(false);
                      scrollMessagesToBottom(true);
                    }}
                    aria-label="Scroll to bottom"
                    className={`absolute bottom-3 right-3 z-20 inline-flex items-center justify-center gap-1 rounded-full shadow-md border transition-all active:scale-95 cursor-pointer ${
                      hasNewMessagePill
                        ? 'px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700/20 text-xs font-semibold'
                        : 'w-9 h-9 bg-white hover:bg-slate-50 text-slate-600 border-slate-200/90'
                    }`}
                  >
                    <ChevronDown className="w-4 h-4" />
                    {hasNewMessagePill && <span>New</span>}
                  </button>
                )}
                </div>

                {/* Compact WhatsApp-Style Composer (Pinned Bottom with Safe-Area Inset) */}
                <div className="shrink-0 px-2.5 py-1.5 pb-[calc(0.45rem+env(safe-area-inset-bottom))] border-t border-slate-200/80 bg-[#F0F2F5] space-y-1.5">
                  {composerError && (
                    <div className="flex items-center justify-between gap-2 px-3 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px]">
                      <span className="truncate">{composerError}</span>
                      <button type="button" onClick={() => setComposerError('')}>
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  {editingDmMessage && (
                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-amber-50 border-l-[3px] border-amber-500 text-xs shadow-2xs">
                      <div className="min-w-0 flex items-center gap-1.5">
                        <Edit2 className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-amber-800 leading-tight">
                            Editing message
                          </p>
                          <p className="text-[12px] text-slate-600 truncate">
                            {editingDmMessage.body}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDmMessage(null);
                          setMessageText('');
                        }}
                        className="shrink-0 text-slate-500 hover:text-slate-800 cursor-pointer"
                        aria-label="Cancel editing"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  {replyToMessage && (
                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border-l-[3px] border-emerald-600 text-xs shadow-2xs">
                      <span className="font-semibold text-emerald-700 truncate">
                        Replying to {replyToMessage.sender?.displayName || 'message'}:{' '}
                        <span className="font-normal text-slate-600">{replyToMessage.body}</span>
                      </span>
                      <button type="button" onClick={() => setReplyToMessage(null)} className="shrink-0 text-slate-500 hover:text-slate-800">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  {attachedFile && (
                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-xs text-emerald-900 border border-emerald-200">
                      <span className="truncate font-medium">
                        {attachedFile.name} <span className="text-[10px] text-emerald-700">(Auto-deletes after 7d)</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAttachedFile(null);
                          if (fileInputRef.current) fileInputRef.current.value = '';
                        }}
                        className="shrink-0 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                  {isRecording ? (
                    <div className="flex items-center gap-1.5">
                      <div className="flex-1 min-w-0 flex items-center justify-between gap-2 bg-white border border-rose-200 rounded-full px-3 py-2 shadow-2xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse shrink-0" />
                          <span className="text-xs font-mono font-semibold text-slate-800">
                            {`${Math.floor(recordSeconds / 60)}:${String(recordSeconds % 60).padStart(2, '0')}`}
                          </span>
                          <span className="text-[11px] text-slate-500 truncate">Recording voice note...</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleStopDmRecording('cancel')}
                          aria-label="Cancel voice recording"
                          className="p-1 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0 transition-colors"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleStopDmRecording('send')}
                        aria-label="Send voice message"
                        className="w-10 h-10 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shrink-0 shadow-xs active:scale-95 transition-all cursor-pointer"
                      >
                        <Send className="w-4 h-4 translate-x-[0.5px]" />
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleSendReply} className="relative flex items-center gap-1.5">
                      <EmojiPickerPopover
                        open={dmEmojiOpen}
                        onSelect={handleInsertDmEmoji}
                        onClose={() => setDmEmojiOpen(false)}
                      />
                      <input
                        type="file"
                        ref={fileInputRef}
                        accept="image/*,application/pdf,.doc,.docx,audio/*"
                        onChange={(e) => setAttachedFile(e.target.files?.[0] || null)}
                        className="hidden"
                      />
                      <div className="flex-1 min-w-0 flex items-center gap-1 bg-white border border-slate-200/90 rounded-full px-1.5 py-1 shadow-2xs focus-within:border-emerald-500/60">
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => setDmEmojiOpen((prev) => !prev)}
                          aria-label="Insert emoji"
                          className={`p-1.5 rounded-full shrink-0 cursor-pointer transition-colors ${
                            dmEmojiOpen
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700'
                          }`}
                        >
                          <Smile className="w-5 h-5" />
                        </button>
                        <textarea
                          ref={dmInputRef}
                          rows={1}
                          value={messageText}
                          onChange={(e) => {
                            const val = e.target.value;
                            setMessageText(val);
                            if (val.trim() && selectedConvId && !editingDmMessage) {
                              const now = Date.now();
                              if (now - lastDmTypingPingRef.current >= 2000) {
                                lastDmTypingPingRef.current = now;
                                apiRequest(`/messages/conversations/${selectedConvId}/typing`, {
                                  method: 'POST',
                                }).catch(() => {});
                              }
                            }
                          }}
                          onFocus={() => {
                            if (window.innerWidth < 768) {
                              setTimeout(() => scrollMessagesToBottom(false), 120);
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey && window.innerWidth >= 768) {
                              e.preventDefault();
                              handleSendReply();
                            }
                          }}
                          placeholder="Type a message..."
                          className="flex-1 min-w-0 px-1.5 py-1 text-[14.5px] leading-snug chat-emoji-font bg-transparent text-[#111B21] placeholder:text-slate-400 focus:outline-none resize-none max-h-24"
                        />
                        {!editingDmMessage && (
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            aria-label="Attach file"
                            className="p-1.5 rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-700 shrink-0 cursor-pointer transition-colors"
                          >
                            <Paperclip className="w-5 h-5" />
                          </button>
                        )}
                      </div>
                      {messageText.trim() || attachedFile || editingDmMessage ? (
                        <button
                          type="submit"
                          disabled={sending || (editingDmMessage && !messageText.trim())}
                          aria-label={editingDmMessage ? 'Save edited message' : 'Send message'}
                          className="w-10 h-10 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-45 flex items-center justify-center shrink-0 shadow-xs active:scale-95 transition-all cursor-pointer"
                        >
                          {editingDmMessage ? <Check className="w-4 h-4" /> : <Send className="w-4 h-4 translate-x-[0.5px]" />}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleStartDmRecording}
                          disabled={sending}
                          aria-label="Record voice message"
                          title="Record voice message"
                          className="w-10 h-10 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-45 flex items-center justify-center shrink-0 shadow-xs active:scale-95 transition-all cursor-pointer"
                        >
                          <Mic className="w-4 h-4" />
                        </button>
                      )}
                    </form>
                  )}
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400 space-y-3">
                <MessageSquare className="w-12 h-12 stroke-[1.5] text-slate-300" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-slate-700">Select a conversation</p>
                  <p className="text-xs text-slate-500">Or start a new direct message with allowed campus members.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsNewModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold hover:bg-slate-800 transition-all shadow-xs cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>+ New Message</span>
                </button>
              </div>
            )
          ) : (
            /* BROADCAST DETAIL VIEW */
            selectedBroadcastId && activeBroadcast ? (
              <div className="flex-1 min-h-0 flex flex-col">
                {/* Broadcast Detail Header */}
                <div className="shrink-0 p-4 sm:p-5 border-b border-slate-200 bg-white z-10 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBroadcastId(null);
                          setActiveBroadcast(null);
                        }}
                        aria-label="Back to announcements"
                        className="md:hidden p-2 -ml-1 rounded-xl text-slate-700 hover:bg-slate-100 active:scale-95 transition-all shrink-0"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-900 flex items-center justify-center font-black shrink-0">
                        <Megaphone className="w-5 h-5 text-amber-700" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="text-sm md:text-base font-black text-slate-900 truncate">{activeBroadcast.title}</h2>
                          <span className="text-[9px] font-black px-2 py-0.5 rounded bg-amber-500 text-slate-950 uppercase shrink-0">
                            Official Broadcast
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 truncate">
                          From: {activeBroadcast.senderAdminName || 'Institute Administration'} • {formatTime(activeBroadcast.createdAt)}
                        </p>
                      </div>
                    </div>

                    {/* Admin Action: Withdraw */}
                    {isAdmin && activeBroadcast.status === 'SENT' && (
                      <button
                        onClick={() => handleWithdrawBroadcast(activeBroadcast.id)}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold hover:bg-rose-100 transition-all shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Withdraw</span>
                      </button>
                    )}
                  </div>

                  {/* Admin Stats Banner */}
                  {isAdmin && (
                    <div className="grid grid-cols-3 gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200 text-center">
                      <div>
                        <p className="text-[10px] font-bold uppercase text-slate-400">Audience</p>
                        <p className="text-xs font-bold text-slate-800">{activeBroadcast.audienceType?.replace('_', ' ')}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase text-slate-400">Total Delivered</p>
                        <p className="text-xs font-black text-slate-900">{activeBroadcast.recipientCount}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase text-slate-400">Read Status</p>
                        <p className="text-xs font-black text-emerald-600">
                          {activeBroadcast.readCount} Read <span className="text-slate-400 font-normal">({activeBroadcast.unreadCount} Unread)</span>
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Broadcast Content Body */}
                <div className="p-4 sm:p-6 space-y-6 flex-1 min-h-0 overflow-y-auto overscroll-contain bg-slate-50/40 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
                  <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-4">
                    <p className="text-xs md:text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
                      {activeBroadcast.body}
                    </p>

                    {/* Attachments */}
                    {activeBroadcast.attachments?.length > 0 && (
                      <div className="pt-4 border-t border-slate-100 space-y-2">
                        <p className="text-xs font-bold text-slate-700">Attached Documents & Media:</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {activeBroadcast.attachments.map((att) => (
                            <div
                              key={att.id}
                              className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-2 truncate">
                                {att.isImage ? <ImageIcon className="w-4 h-4 text-amber-600" /> : <FileText className="w-4 h-4 text-blue-500" />}
                                <span className="text-xs font-semibold truncate">{att.originalName}</span>
                              </div>
                              <div className="flex items-center gap-1">
                                {att.isImage && (
                                  <button
                                    onClick={() => handlePreviewImage(att, true)}
                                    className="p-1.5 text-slate-600 hover:bg-slate-200 rounded-lg text-xs"
                                    title="Preview Image"
                                  >
                                    <Eye className="w-4 h-4" />
                                  </button>
                                )}
                                <button
                                  onClick={() => handleDownloadFile(att, true)}
                                  className="p-1.5 text-slate-600 hover:bg-slate-200 rounded-lg text-xs"
                                  title="Download File"
                                >
                                  <Download className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Replies Policy Banner */}
                  {!isAdmin && (
                    <div className="p-4 rounded-2xl bg-white border border-slate-200 flex items-center justify-between gap-4 flex-wrap">
                      {activeBroadcast.allowReplies ? (
                        <div className="flex items-center justify-between w-full gap-2">
                          <div>
                            <p className="text-xs font-bold text-emerald-800 flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                              <span>Direct Replies Allowed</span>
                            </p>
                            <p className="text-[11px] text-slate-500">
                              You can send a private response directly to Institute Administration.
                            </p>
                          </div>
                          <button
                            onClick={() => handleReplyPrivatelyToAdmin(activeBroadcast)}
                            className="px-3.5 py-2 rounded-xl bg-slate-900 text-white font-bold text-xs hover:bg-slate-800 transition-all flex items-center gap-1.5 shadow-xs flex-shrink-0"
                          >
                            <Reply className="w-3.5 h-3.5" />
                            <span>Reply Privately to Admin</span>
                          </button>
                        </div>
                      ) : (
                        <div className="text-xs text-slate-500 italic flex items-center gap-2">
                          <AlertTriangle className="w-4 h-4 text-slate-400" />
                          <span>This is an official announcement. Replies are disabled.</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400 space-y-2">
                <Megaphone className="w-12 h-12 stroke-[1.5] text-amber-300" />
                <p className="text-sm font-bold text-slate-700">Select an announcement</p>
                <p className="text-xs text-slate-500">
                  {isAdmin
                    ? 'Select a broadcast from the list or send a new one to the campus.'
                    : 'Select an announcement from the list to view its full details.'}
                </p>
              </div>
            )
          )}
        </main>
      </div>

      {/* ========================================================================= */}
      {/* ADMIN BROADCAST COMPOSER MODAL                                            */}
      {/* ========================================================================= */}
      {isBroadcastModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden">
          <div className="relative w-full max-w-2xl max-h-[90vh] flex flex-col bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
            <div className="shrink-0 px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white">
              <h3 className="text-base font-semibold text-slate-900 tracking-tight flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-amber-600" />
                <span>Compose Institute Broadcast</span>
              </h3>
              <button type="button" onClick={() => setIsBroadcastModalOpen(false)} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => { e.preventDefault(); setShowSendConfirmation(true); }} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
                {broadcastModalError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    <span>{broadcastModalError}</span>
                  </div>
                )}

                {/* Target Audience Selector */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700">Target Audience *</label>
                  <select
                    value={audienceType}
                    onChange={(e) => setAudienceType(e.target.value)}
                    className="w-full p-2.5 text-xs rounded-xl bg-slate-100 border border-slate-200 focus:border-slate-900 focus:ring-1 focus:ring-slate-900 font-medium"
                  >
                    <option value="ALL_STUDENTS">All Students (Active)</option>
                    <option value="ALL_TEACHERS">All Faculty & Teachers (Active)</option>
                    <option value="ALL_PARENTS">All Parents / Guardians (Active)</option>
                    <option value="ALL_USERS">All Institute Members (Admins, Teachers, Students, Parents)</option>
                    <option value="CLASS_STUDENTS">Students of Specific Class</option>
                    <option value="CLASS_TEACHERS">Teachers assigned to Specific Class</option>
                    <option value="CLASS_PARENTS">Parents of Students in Specific Class</option>
                  </select>
                </div>

                {/* Specific Class Selector if CLASS_* selected */}
                {audienceType.startsWith('CLASS_') && (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-700">Select Academic Class *</label>
                    <select
                      value={selectedClassId}
                      onChange={(e) => setSelectedClassId(e.target.value)}
                      className="w-full p-2.5 text-xs rounded-xl bg-slate-100 border border-slate-200 focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                    >
                      <option value="">-- Choose Class --</option>
                      {classesList.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} {c.section ? `(${c.section})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Live Audience Preview Counter Badge */}
                <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200/80 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-amber-700" />
                    <span className="font-bold text-slate-800">Estimated Delivery:</span>
                  </div>
                  <div className="font-black text-amber-900 font-mono">
                    {previewLoading ? 'Calculating...' : `${previewStats?.recipientCount || 0} Recipients`}
                  </div>
                </div>

                {/* Broadcast Title */}
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">Broadcast Title *</label>
                  <input
                    type="text"
                    placeholder="e.g. Mid-Term Assessment Schedule & Guidelines"
                    value={broadcastTitle}
                    onChange={(e) => setBroadcastTitle(e.target.value)}
                    className="w-full p-2.5 text-xs rounded-xl bg-slate-100 border border-slate-200 focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                  />
                </div>

                {/* Broadcast Message Body */}
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">Message Content *</label>
                  <textarea
                    rows={4}
                    placeholder="Write the official announcement message here..."
                    value={broadcastBody}
                    onChange={(e) => setBroadcastBody(e.target.value)}
                    className="w-full p-2.5 text-xs rounded-xl bg-slate-100 border border-slate-200 focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                  />
                </div>

                {/* Attachment */}
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700">Attachment (Optional)</label>
                  <input
                    type="file"
                    ref={broadcastFileInputRef}
                    onChange={(e) => setBroadcastFile(e.target.files?.[0] || null)}
                    accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                    className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-slate-900 file:text-white hover:file:bg-slate-800"
                  />
                  <p className="text-[10px] text-slate-400">Accepted: PDF, JPG, PNG, WEBP, DOC, DOCX (Max 10MB)</p>
                </div>

                {/* Allow Direct Replies Toggle */}
                <div className="flex items-center gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <input
                    type="checkbox"
                    id="allowRepliesCheck"
                    checked={allowReplies}
                    onChange={(e) => setAllowReplies(e.target.checked)}
                    className="rounded text-amber-500 focus:ring-amber-400"
                  />
                  <label htmlFor="allowRepliesCheck" className="text-xs text-slate-700 font-medium cursor-pointer">
                    Allow recipients to reply privately to Institute Administration
                  </label>
                </div>
              </div>

              {/* Modal Footer (Sticky / Always Visible at Bottom) */}
              <div className="shrink-0 px-6 py-4 border-t border-slate-100 bg-white flex flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsBroadcastModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 border border-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!broadcastTitle.trim() || !broadcastBody.trim() || (previewStats && previewStats.recipientCount === 0)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#FFD978] hover:bg-[#F5CC64] text-slate-900 border border-amber-300/80 disabled:opacity-50 flex items-center gap-1.5 transition-all duration-150 ease-out active:scale-[0.98] cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Review & Send</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {showSendConfirmation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden">
          <div className="relative w-full max-w-sm max-h-[90vh] flex flex-col bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 text-center space-y-4">
              <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
                <Megaphone className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900 tracking-tight">Confirm Broadcast Delivery</h3>
                <p className="text-xs text-slate-600 mt-1">
                  You are about to deliver this announcement to <span className="font-semibold text-slate-900">{previewStats?.recipientCount || 0} eligible recipients</span>.
                </p>
              </div>
            </div>
            <div className="shrink-0 px-6 py-4 border-t border-slate-100 bg-white flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowSendConfirmation(false)}
                className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 border border-slate-200 cursor-pointer"
              >
                Go Back
              </button>
              <button
                type="button"
                onClick={handleSendBroadcast}
                disabled={sending}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#FFD978] hover:bg-[#F5CC64] text-slate-900 border border-amber-300/80 flex items-center gap-1.5 cursor-pointer"
              >
                {sending ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>{sending ? 'Sending...' : 'Confirm & Send'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* NEW DIRECT MESSAGE MODAL                                                  */}
      {/* ========================================================================= */}
      {isNewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/40 overflow-hidden">
          <div className="relative w-full max-w-xl max-h-[90vh] flex flex-col bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
            {/* Modal Header */}
            <div className="shrink-0 px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-white">
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 text-amber-600" />
                <h3 className="text-base font-semibold text-slate-900 tracking-tight">New Direct Message</h3>
              </div>
              <button
                type="button"
                onClick={handleCloseNewModal}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleCreateNewConversation} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
              {/* Error Banner */}
              {newModalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{newModalError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={fetchRecipients}
                    className="px-2 py-0.5 bg-rose-600 text-white font-bold rounded text-[10px] shrink-0"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* Step 1: Recipient Selection */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700">
                  Recipient <span className="text-rose-500">*</span>
                </label>

                {selectedRecipient ? (
                  /* Selected Recipient Card */
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-slate-900 text-white font-bold text-xs flex items-center justify-center shrink-0">
                        {selectedRecipient.displayName?.charAt(0)?.toUpperCase() || 'U'}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-xs font-bold text-slate-900">{selectedRecipient.displayName}</h4>
                          <span
                            className={`px-2 py-0.2 rounded text-[10px] font-black uppercase ${
                              selectedRecipient.role === 'ADMIN'
                                ? 'bg-indigo-100 text-indigo-800'
                                : selectedRecipient.role === 'TEACHER'
                                ? 'bg-emerald-100 text-emerald-800'
                                : selectedRecipient.role === 'STUDENT'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-purple-100 text-purple-800'
                            }`}
                          >
                            {selectedRecipient.role}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          {selectedRecipient.context || selectedRecipient.email}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedRecipient(null)}
                      className="text-xs font-bold text-slate-500 hover:text-rose-600 px-2 py-1 rounded-lg hover:bg-white/60 transition-colors"
                    >
                      Change
                    </button>
                  </div>
                ) : (
                  /* Recipient Directory Picker */
                  <div className="space-y-2">
                    {/* Search and Role Filter */}
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                          type="text"
                          placeholder="Search by name, email, or ID..."
                          value={recipientSearch}
                          onChange={(e) => setRecipientSearch(e.target.value)}
                          className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-slate-100 border border-slate-200 focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                        />
                      </div>
                      {isAdmin && (
                        <select
                          value={recipientRoleFilter}
                          onChange={(e) => setRecipientRoleFilter(e.target.value)}
                          className="p-2 text-xs rounded-xl bg-slate-100 border border-slate-200 focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                        >
                          <option value="">All Roles</option>
                          <option value="TEACHER">Faculty</option>
                          <option value="STUDENT">Students</option>
                          <option value="PARENT">Parents</option>
                          <option value="ADMIN">Admins</option>
                        </select>
                      )}
                    </div>

                    {/* Recipient Results Dropdown / List */}
                    <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 divide-y divide-slate-100">
                      {recipientsLoading ? (
                        <div className="p-4 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                          <RefreshCw className="w-4 h-4 animate-spin text-slate-400" />
                          <span>Loading eligible recipients...</span>
                        </div>
                      ) : recipients.length === 0 ? (
                        <div className="p-4 text-center text-xs text-slate-400">
                          No eligible recipients found matching your search.
                        </div>
                      ) : (
                        recipients.map((r) => (
                          <div
                            key={r.id}
                            onClick={() => setSelectedRecipient(r)}
                            className="p-2.5 hover:bg-white cursor-pointer transition-colors flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2.5 truncate">
                              <div className="w-7 h-7 rounded-lg bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0">
                                {r.displayName?.charAt(0)?.toUpperCase() || 'U'}
                              </div>
                              <div className="truncate">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-bold text-slate-900 truncate">{r.displayName}</span>
                                  <span
                                    className={`px-1.5 py-0.2 rounded text-[9px] font-black uppercase ${
                                      r.role === 'ADMIN'
                                        ? 'bg-indigo-100 text-indigo-800'
                                        : r.role === 'TEACHER'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : r.role === 'STUDENT'
                                        ? 'bg-blue-100 text-blue-800'
                                        : 'bg-purple-100 text-purple-800'
                                    }`}
                                  >
                                    {r.role}
                                  </span>
                                </div>
                                <p className="text-[10px] text-slate-500 truncate">{r.context || r.email}</p>
                              </div>
                            </div>
                            <span className="text-[10px] font-bold text-amber-700 hover:underline shrink-0">
                              Select
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Step 2: Subject (Optional) */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  Subject <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Question regarding semester timetable"
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  className="w-full p-2.5 text-xs rounded-xl bg-slate-100 border border-slate-200 focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                />
              </div>

              {/* Step 3: Message Body (Required) */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  Message <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={4}
                  placeholder="Type your message here..."
                  value={newBody}
                  onChange={(e) => setNewBody(e.target.value)}
                  className="w-full p-2.5 text-xs rounded-xl bg-slate-100 border border-slate-200 focus:border-slate-900 focus:ring-1 focus:ring-slate-900"
                  required={!newFile}
                />
              </div>

              {/* Step 4: Attachment (Optional) */}
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  Attachment <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="file"
                    ref={newFileInputRef}
                    onChange={(e) => setNewFile(e.target.files?.[0] || null)}
                    accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
                    className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-slate-900 file:text-white hover:file:bg-slate-800"
                  />
                  {newFile && (
                    <button
                      type="button"
                      onClick={() => {
                        setNewFile(null);
                        if (newFileInputRef.current) newFileInputRef.current.value = '';
                      }}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                      title="Remove Attachment"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <p className="text-[10px] text-slate-400">Accepted: PDF, JPG, PNG, WEBP, DOC, DOCX (Max 10MB)</p>
              </div>

              </div>

              {/* Modal Footer */}
              <div className="shrink-0 px-6 py-4 border-t border-slate-100 bg-white flex flex-wrap items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={handleCloseNewModal}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 border border-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!selectedRecipient || (!newBody.trim() && !newFile) || sending}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 flex items-center gap-1.5 transition-all duration-150 ease-out active:scale-[0.98] cursor-pointer"
                >
                  {sending ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Sending...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      <span>Send Message</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* WhatsApp-Style Mobile Floating Action Button (FAB) */}
      {!isMobileActiveView && (workspaceMode === 'DIRECT' || isAdmin) && (
        <button
          type="button"
          onClick={() =>
            workspaceMode === 'DIRECT'
              ? setIsNewModalOpen(true)
              : setIsBroadcastModalOpen(true)
          }
          aria-label={workspaceMode === 'DIRECT' ? 'New Message' : 'New Broadcast'}
          className="md:hidden fixed bottom-20 right-4 z-30 w-14 h-14 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg flex items-center justify-center active:scale-95 transition-all cursor-pointer"
        >
          {workspaceMode === 'DIRECT' ? (
            <MessageSquarePlus className="w-6 h-6" />
          ) : (
            <Radio className="w-6 h-6" />
          )}
        </button>
      )}

      {/* Shared Image Preview Modal */}
      {previewImage && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/80">
          <div className="relative max-w-3xl max-h-[90vh] bg-slate-900 rounded-2xl overflow-hidden border border-slate-700 flex flex-col">
            <div className="p-3 bg-slate-800 text-white flex items-center justify-between">
              <span className="text-xs font-bold truncate max-w-xs">{previewImage.name}</span>
              <button onClick={handleCloseImagePreview} className="p-1 rounded-lg text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-2 overflow-auto flex items-center justify-center">
              <img src={previewImage.blobUrl} alt={previewImage.name} className="max-h-[75vh] object-contain rounded-lg" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

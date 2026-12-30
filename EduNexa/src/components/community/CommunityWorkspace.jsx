import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Users,
  Plus,
  Send,
  Paperclip,
  ChevronLeft,
  X,
  Camera,
  Check,
  CheckCircle2,
  XCircle,
  Clock,
  Megaphone,
  GraduationCap,
  ShieldCheck,
  RefreshCw,
  Trash2,
  Edit2,
  Search,
  Image as ImageIcon,
  FileText,
  ArrowDown,
  ChevronDown,
  UserPlus,
  Smile,
  Pin,
  Mic,
  BarChart2,
  Flame,
} from 'lucide-react';
import { apiRequest, downloadAuthenticatedFile } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import ProtectedCommunityImage from './ProtectedCommunityImage';
import QuizTierAvatar from './QuizTierAvatar';
import DailyQuizModal from './DailyQuizModal';
import CircularAvatarCropModal from './CircularAvatarCropModal';
import StoryViewerModal from './StoryViewerModal';
import SwipeableMessageBubble from './SwipeableMessageBubble';
import EmojiPickerPopover from '../common/EmojiPickerPopover';

const GROUP_TYPE_META = {
  NOTICEBOARD: { label: 'Noticeboard', icon: Megaphone, bg: 'bg-amber-600' },
  BATCH: { label: 'Batch Group', icon: Users, bg: 'bg-emerald-700' },
  ALUMNI: { label: 'Old Boys / Alumni', icon: GraduationCap, bg: 'bg-indigo-700' },
};

function formatListTime(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function formatDateDivider(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return 'Today';
  const yesterday = new Date();
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function CommunityWorkspace({ portalRole = 'STUDENT', fillParent = false }) {
  const { user, updateUserContext, refreshUser } = useAuth();
  const isAdmin = portalRole === 'ADMIN' || user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  const isModerator = isAdmin || portalRole === 'TEACHER' || user?.role === 'TEACHER';

  // Top mode: 'GROUPS' | 'APPROVALS'
  const [activeView, setActiveView] = useState('GROUPS');

  // Groups & Messages State
  const [groups, setGroups] = useState([]);
  const [groupsLoading, setGroupsLoading] = useState(true);
  const [groupSearch, setGroupSearch] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState(null);
  const [activeGroup, setActiveGroup] = useState(null);
  const [messages, setMessages] = useState([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [nextCursor, setNextCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);

  // Composer State
  const [text, setText] = useState('');
  const [mediaFile, setMediaFile] = useState(null);
  const [replyTo, setReplyTo] = useState(null);
  const [editingMessage, setEditingMessage] = useState(null);
  const [sending, setSending] = useState(false);
  const [composerNotice, setComposerNotice] = useState('');
  const [highlightedMsgId, setHighlightedMsgId] = useState(null);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const composerInputRef = useRef(null);

  // @Mentions State (Tenant-Scoped Active Group Members)
  const [groupMembers, setGroupMembers] = useState([]);
  const [mentionQuery, setMentionQuery] = useState(null); // null when closed, string when active
  const [mentionStartIdx, setMentionStartIdx] = useState(-1);
  const [mentionActiveIdx, setMentionActiveIdx] = useState(0);

  // Group Moderation Controls (Admin-Only Mode + Slow Mode Cooldown)
  const [moderationMenuOpen, setModerationMenuOpen] = useState(false);
  const [savingModeration, setSavingModeration] = useState(false);
  const [slowModeCooldown, setSlowModeCooldown] = useState(0);
  const moderationMenuRef = useRef(null);

  // Live Typing Indicator & Quick Group Polls State
  const [typingUsers, setTypingUsers] = useState([]);
  const lastTypingPingRef = useRef(0);
  const inFlightPollVotesRef = useRef(new Map()); // pollId -> { seq }
  const pollVoteLockUntilRef = useRef(new Map()); // pollId -> timestampMs (blocks stale silent polls)
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const [pollModalOpen, setPollModalOpen] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [pollAllowMultiple, setPollAllowMultiple] = useState(false);
  const [pollSubmitting, setPollSubmitting] = useState(false);

  // Daily Quiz + Streak Challenge State
  const [dailyQuizOpen, setDailyQuizOpen] = useState(false);
  const [myQuizStats, setMyQuizStats] = useState({ score: 0, streak: 0, completed: false });

  useEffect(() => {
    apiRequest('/community/daily-challenge')
      .then((res) => {
        if (res?.success && res.data) {
          setMyQuizStats({
            score: res.data.attempt?.score || 0,
            streak: res.data.dailyStreak || 0,
            completed: Boolean(res.data.attempt?.completedAt),
          });
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!moderationMenuOpen) return;
    const handleOutside = (e) => {
      if (moderationMenuRef.current && !moderationMenuRef.current.contains(e.target)) {
        setModerationMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [moderationMenuOpen]);

  useEffect(() => {
    if (slowModeCooldown <= 0) return;
    const timer = setInterval(() => {
      setSlowModeCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [slowModeCooldown > 0]);

  // Voice Note Recording State (Compact WhatsApp-Style, max 60s)
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef(null);
  const recordChunksRef = useRef([]);
  const recordStreamRef = useRef(null);
  const recordAudioCtxRef = useRef(null);
  const recordTimerRef = useRef(null);
  const recordActionRef = useRef('cancel'); // 'send' | 'cancel'
  const recordSecondsRef = useRef(0);

  const handleInsertEmoji = (emoji) => {
    const inputEl = composerInputRef.current;
    if (inputEl && typeof inputEl.selectionStart === 'number') {
      const start = inputEl.selectionStart;
      const end = inputEl.selectionEnd ?? start;
      const next = text.slice(0, start) + emoji + text.slice(end);
      setText(next);
      requestAnimationFrame(() => {
        inputEl.focus();
        const pos = start + emoji.length;
        inputEl.setSelectionRange(pos, pos);
      });
    } else {
      setText((prev) => prev + emoji);
    }
  };

  // Stories State
  const [storyGroups, setStoryGroups] = useState([]);
  const [viewerAuthorIdx, setViewerAuthorIdx] = useState(null);
  const [storyModalOpen, setStoryModalOpen] = useState(false);
  const [storyCaption, setStoryCaption] = useState('');
  const [storyFile, setStoryFile] = useState(null);
  const [storySubmitting, setStorySubmitting] = useState(false);

  // Approvals State (Admin / Teacher)
  const [approvals, setApprovals] = useState({ messages: [], stories: [], totalPending: 0 });
  const [approvalsLoading, setApprovalsLoading] = useState(false);

  // Modals: Create/Edit Group, Circular DP Cropper, Dark Glass Lightbox
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState(null);
  const [groupForm, setGroupForm] = useState({
    name: '',
    type: 'BATCH',
    description: '',
    classId: '',
    subjectId: '',
    requireApproval: false,
    allowReplies: true,
  });
  const [savingGroup, setSavingGroup] = useState(false);
  const [pendingGroupAvatarFile, setPendingGroupAvatarFile] = useState(null);
  const [pendingGroupAvatarPreview, setPendingGroupAvatarPreview] = useState(null);
  const [syncingMembers, setSyncingMembers] = useState(false);
  const [classesList, setClassesList] = useState([]);
  const [subjectsList, setSubjectsList] = useState([]);
  const [dpCropModal, setDpCropModal] = useState({ open: false, mode: 'USER', groupId: null, title: '' });
  const [myAvatarUrl, setMyAvatarUrl] = useState(user?.avatarUrl || null);

  // Refs to prevent infinite loops & preserve scroll/spinner stability
  const hasRefreshedUserRef = useRef(false);
  const hasLoadedGroupsRef = useRef(false);
  const prevMsgCountRef = useRef(0);
  const [hasNewMessagePill, setHasNewMessagePill] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [unreadDivider, setUnreadDivider] = useState({ count: 0, firstMessageId: null });

  // Sync myAvatarUrl whenever AuthContext user hydrates or changes
  useEffect(() => {
    if (user?.avatarUrl && user.avatarUrl !== myAvatarUrl) {
      setMyAvatarUrl(user.avatarUrl);
    }
  }, [user?.avatarUrl, myAvatarUrl]);

  // Fetch fresh user profile AT MOST ONCE on mount so permanent circular DP persists after logout/re-login
  useEffect(() => {
    if (hasRefreshedUserRef.current) return;
    hasRefreshedUserRef.current = true;
    if (typeof refreshUser === 'function') {
      refreshUser()
        .then((fresh) => {
          if (fresh?.avatarUrl) setMyAvatarUrl(fresh.avatarUrl);
        })
        .catch(() => {});
    }
  }, [refreshUser]);

  // Fetch Institute Classes & Subjects once for Admin/Teacher auto-enroll dropdowns
  useEffect(() => {
    if (!isModerator) return;
    Promise.all([
      apiRequest('/academic/classes').catch(() => null),
      apiRequest('/academic/subjects').catch(() => null),
    ]).then(([cRes, sRes]) => {
      if (cRes?.success && Array.isArray(cRes.data)) setClassesList(cRes.data);
      if (sRes?.success && Array.isArray(sRes.data)) setSubjectsList(sRes.data);
    });
  }, [isModerator]);
  const [lightbox, setLightbox] = useState(null);
  const [toast, setToast] = useState('');

  // Mobile VisualViewport lock
  const [mobileViewportStyle, setMobileViewportStyle] = useState(null);
  const messageListRef = useRef(null);
  const mediaInputRef = useRef(null);
  const shouldScrollBottomRef = useRef(false);

  const isMobileActiveChat = activeView === 'GROUPS' && Boolean(selectedGroupId);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  // Sync mobile full-screen active chat class & visualViewport
  useEffect(() => {
    if (!isMobileActiveChat) {
      document.documentElement.classList.remove('mobile-chat-active');
      setMobileViewportStyle(null);
      return;
    }
    document.documentElement.classList.add('mobile-chat-active');

    const syncVv = () => {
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
      }
    };

    syncVv();
    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', syncVv);
      vv.addEventListener('scroll', syncVv);
    }
    window.addEventListener('resize', syncVv);

    return () => {
      document.documentElement.classList.remove('mobile-chat-active');
      if (vv) {
        vv.removeEventListener('resize', syncVv);
        vv.removeEventListener('scroll', syncVv);
      }
      window.removeEventListener('resize', syncVv);
    };
  }, [isMobileActiveChat]);

  // Trap mobile Back button while a group chat is open so Back returns to the Groups list instead of leaving Community
  useEffect(() => {
    if (!isMobileActiveChat || window.innerWidth >= 768) return;

    let closedByPopstate = false;
    window.history.pushState({ edunexaModal: 'community-group' }, '');

    const handlePopState = () => {
      // Ignore if returning from a Story modal opened above the group
      if (window.history.state?.edunexaModal === 'community-group') return;
      closedByPopstate = true;
      setSelectedGroupId(null);
      setActiveGroup(null);
      setReplyTo(null);
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      if (!closedByPopstate && window.history.state?.edunexaModal === 'community-group') {
        window.history.back();
      }
    };
  }, [isMobileActiveChat]);

  const scrollToBottom = useCallback((smooth = false) => {
    const el = messageListRef.current;
    if (!el) return;
    if (smooth && typeof el.scrollTo === 'function') {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    } else {
      el.scrollTop = el.scrollHeight;
    }
  }, []);

  const isNearBottom = useCallback(() => {
    const el = messageListRef.current;
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight <= 120;
  }, []);

  useEffect(() => {
    if (!selectedGroupId) {
      prevMsgCountRef.current = 0;
      setHasNewMessagePill(false);
      setUnreadDivider({ count: 0, firstMessageId: null });
      return;
    }
    if (shouldScrollBottomRef.current && messages.length > 0) {
      shouldScrollBottomRef.current = false;
      prevMsgCountRef.current = messages.length;
      setHasNewMessagePill(false);
      requestAnimationFrame(() => {
        if (unreadDivider.count > 0 && unreadDivider.firstMessageId) {
          const dividerEl = document.getElementById('community-unread-divider');
          if (dividerEl) {
            dividerEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
            return;
          }
        }
        scrollToBottom(false);
      });
      return;
    }
    if (messages.length > prevMsgCountRef.current) {
      const lastMsg = messages[messages.length - 1];
      if (lastMsg?.isMine || isNearBottom()) {
        setHasNewMessagePill(false);
        requestAnimationFrame(() => scrollToBottom(true));
      } else {
        setHasNewMessagePill(true);
      }
    }
    prevMsgCountRef.current = messages.length;
  }, [selectedGroupId, messages.length, scrollToBottom, isNearBottom, unreadDivider.count, unreadDivider.firstMessageId]);

  // Close fullscreen lightbox on Escape key
  useEffect(() => {
    if (!lightbox) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setLightbox(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightbox]);

  const handlePinMessage = async (msg) => {
    if (!selectedGroupId) return;
    const targetId = msg && activeGroup?.pinnedMessage?.id !== msg.id ? msg.id : null;
    try {
      const res = await apiRequest(`/groups/${selectedGroupId}/pin`, {
        method: 'PATCH',
        body: JSON.stringify({ messageId: targetId }),
      });
      if (res.success && res.data) {
        setActiveGroup((prev) =>
          prev
            ? {
                ...prev,
                pinnedMessageId: res.data.pinnedMessageId,
                pinnedMessage: res.data.pinnedMessage,
              }
            : prev
        );
        setToast(targetId ? 'Announcement pinned' : 'Announcement unpinned');
        setTimeout(() => setToast(''), 2200);
      }
    } catch {
      // ignore
    }
  };

  // --- DATA FETCHERS (Spinner ONLY on initial load; never loops) ---
  const broadcastCommunityUnread = useCallback((total) => {
    const safeTotal = Math.max(0, Number(total) || 0);
    window.dispatchEvent(
      new CustomEvent('edunexa:community-unread', { detail: { totalUnread: safeTotal } })
    );
  }, []);

  const fetchGroups = useCallback(async (silent = false) => {
    const showSpinner = !silent && !hasLoadedGroupsRef.current;
    if (showSpinner) setGroupsLoading(true);
    try {
      const res = await apiRequest('/groups');
      if (res.success) {
        const list = res.data || [];
        setGroups(list);
        hasLoadedGroupsRef.current = true;
        const total =
          typeof res.totalUnread === 'number'
            ? res.totalUnread
            : list.reduce((sum, g) => sum + (g.unreadCount || 0), 0);
        broadcastCommunityUnread(total);
      }
    } catch {
      // non-blocking
    } finally {
      setGroupsLoading(false);
    }
  }, [broadcastCommunityUnread]);

  const fetchStories = useCallback(async () => {
    try {
      const res = await apiRequest('/stories');
      if (res.success) setStoryGroups(res.data || []);
    } catch {
      // non-blocking
    }
  }, []);

  const fetchApprovals = useCallback(async (silent = false) => {
    if (!isModerator) return;
    if (!silent) setApprovalsLoading(true);
    try {
      const res = await apiRequest('/community/approvals');
      if (res.success && res.data) setApprovals(res.data);
    } catch {
      // non-blocking
    } finally {
      if (!silent) setApprovalsLoading(false);
    }
  }, [isModerator]);

  const fetchMessages = useCallback(async (groupId, silent = false) => {
    if (!groupId) return;
    const fetchStartedAt = Date.now();
    if (!silent) setMessagesLoading(true);
    try {
      const res = await apiRequest(`/groups/${groupId}/messages?limit=40`);
      if (res.success && res.data) {
        setActiveGroup(res.data.group);
        setTypingUsers(Array.isArray(res.data.typingUsers) ? res.data.typingUsers : []);
        const incoming = res.data.messages || [];

        if (!silent) {
          setMessages(incoming);
          setNextCursor(res.data.nextCursor || null);
          setHasMore(Boolean(res.data.hasMore));
          setUnreadDivider({
            count: res.data.unreadCount || 0,
            firstMessageId: res.data.firstUnreadMessageId || null,
          });
        } else {
          // Smoothly merge latest messages without flickering, discarding older messages, or overwriting in-flight optimistic poll votes
          setMessages((prev) => {
            const prevById = new Map(prev.map((m) => [m.id, m]));
            const reconciledIncoming = incoming.map((m) => {
              if (!m.poll?.id) return m;
              const prevMatch = prevById.get(m.id);
              if (!prevMatch?.poll) return m;
              const isInFlight = inFlightPollVotesRef.current.has(m.poll.id);
              const lockedUntil = pollVoteLockUntilRef.current.get(m.poll.id) || 0;
              if (isInFlight || fetchStartedAt < lockedUntil) {
                return { ...m, poll: prevMatch.poll };
              }
              return m;
            });

            const incomingIds = new Set(reconciledIncoming.map((m) => m.id));
            const olderKept = prev.filter(
              (m) => !m.isOptimistic && !incomingIds.has(m.id) && reconciledIncoming.length > 0 && m.id < reconciledIncoming[0].id
            );
            const pendingOptimistic = prev.filter((m) => m.isOptimistic);
            const merged = [...olderKept, ...reconciledIncoming, ...pendingOptimistic];
            if (
              merged.length === prev.length &&
              merged.every(
                (m, i) =>
                  m.id === prev[i]?.id &&
                  m.status === prev[i]?.status &&
                  m.content === prev[i]?.content &&
                  m.editedAt === prev[i]?.editedAt &&
                  Boolean(m.isDeletedForAll) === Boolean(prev[i]?.isDeletedForAll) &&
                  JSON.stringify(m.reactions || []) === JSON.stringify(prev[i]?.reactions || []) &&
                  JSON.stringify(m.poll || null) === JSON.stringify(prev[i]?.poll || null)
              )
            ) {
              return prev;
            }
            return merged;
          });
        }
        setGroups((prev) => prev.map((g) => (g.id === groupId ? { ...g, unreadCount: 0 } : g)));
      }
    } catch {
      // non-blocking
    } finally {
      if (!silent) setMessagesLoading(false);
    }
  }, []);

  // Fast 2.5s Live Polling while a group chat is open & tab is visible
  useEffect(() => {
    if (activeView !== 'GROUPS' || !selectedGroupId) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchMessages(selectedGroupId, true);
      }
    }, 2500);
    return () => clearInterval(timer);
  }, [activeView, selectedGroupId, fetchMessages]);

  // Lightweight background refresh for group list & approvals (every 12s when visible)
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchGroups(true);
        if (isModerator) fetchApprovals(true);
      }
    }, 12000);
    return () => clearInterval(timer);
  }, [fetchGroups, fetchApprovals, isModerator]);

  const loadOlderMessages = async () => {
    if (!selectedGroupId || !nextCursor || loadingOlder) return;
    setLoadingOlder(true);
    const el = messageListRef.current;
    const prevHeight = el ? el.scrollHeight : 0;
    try {
      const res = await apiRequest(`/groups/${selectedGroupId}/messages?limit=40&cursor=${nextCursor}`);
      if (res.success && res.data) {
        setMessages((prev) => [...(res.data.messages || []), ...prev]);
        setNextCursor(res.data.nextCursor || null);
        setHasMore(Boolean(res.data.hasMore));
        requestAnimationFrame(() => {
          if (el) el.scrollTop = el.scrollHeight - prevHeight;
        });
      }
    } finally {
      setLoadingOlder(false);
    }
  };

  useEffect(() => {
    fetchGroups();
    fetchStories();
    if (isModerator) fetchApprovals();
  }, [fetchGroups, fetchStories, fetchApprovals, isModerator]);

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

  const sendVoiceBlob = async (blob, mimeType, durationSec) => {
    if (!blob || !selectedGroupId) return;
    const ext = mimeType.includes('mp4') ? 'mp4' : mimeType.includes('ogg') ? 'ogg' : 'webm';
    const safeSec = Math.max(1, Math.min(60, Math.round(durationSec || 1)));
    const voiceFile = new File([blob], `voice_${safeSec}s.${ext}`, { type: mimeType });
    const replySnapshot = replyTo;

    const optimisticId = `opt-voice-${Date.now()}`;
    const optimisticMsg = {
      id: optimisticId,
      groupId: selectedGroupId,
      content: null,
      mediaUrl: null,
      mediaType: 'AUDIO',
      mediaName: voiceFile.name,
      mediaExpired: false,
      status: 'APPROVED',
      createdAt: new Date().toISOString(),
      isMine: true,
      isOptimistic: true,
      sender: { id: user?.id, name: user?.name || user?.username || 'Me', avatarUrl: myAvatarUrl },
      replyTo: replySnapshot
        ? {
            id: replySnapshot.id,
            content: replySnapshot.content,
            senderName: replySnapshot.sender?.name || 'Member',
          }
        : null,
    };

    setReplyTo(null);
    setComposerNotice('');
    setSending(true);
    setMessages((prev) => [...prev, optimisticMsg]);
    requestAnimationFrame(() => scrollToBottom(true));

    try {
      const formData = new FormData();
      formData.append('media', voiceFile);
      if (replySnapshot) formData.append('replyToId', String(replySnapshot.id));
      const res = await apiRequest(`/groups/${selectedGroupId}/messages`, {
        method: 'POST',
        body: formData,
      });
      if (res.success && res.data) {
        setMessages((prev) => prev.map((m) => (m.id === optimisticId ? res.data : m)));
        if (!isModerator && (activeGroup?.slowModeSeconds || 0) > 0) {
          setSlowModeCooldown(activeGroup.slowModeSeconds);
        }
        fetchGroups(true);
      } else {
        throw new Error(res.message || 'Failed to send voice note.');
      }
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      const waitMatch = String(err?.message || '').match(/wait\s+(\d+)\s+second/i);
      if (waitMatch) setSlowModeCooldown(parseInt(waitMatch[1], 10));
      setComposerNotice(err.message || 'Failed to send voice note.');
    } finally {
      setSending(false);
    }
  };

  const handleStartRecording = async () => {
    if (isRecording || sending || !selectedGroupId) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setComposerNotice('Voice recording is not supported on this browser.');
      return;
    }
    setComposerNotice('');
    setEmojiPickerOpen(false);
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

      // Clean Web Audio processing chain: 100Hz high-pass (removes room rumble/fan hum) + crisp Gain + soft limiter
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

      // Prefer hardware AAC (mp4) on mobile/Safari, falling back to high-bitrate Opus WebM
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
          sendVoiceBlob(blob, finalMime, finalSec);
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
      setComposerNotice('Microphone permission denied. Please allow mic access to record voice notes.');
    }
  };

  const handleStopRecording = (action = 'send') => {
    recordActionRef.current = action;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      stopRecordingResources();
    }
  };

  // --- ACTIONS ---
  const handleTriggerReply = useCallback((msg) => {
    setEditingMessage(null);
    setReplyTo(msg);
    const focusInput = () => {
      const el = composerInputRef.current;
      if (el) {
        el.focus();
      }
    };
    focusInput();
    requestAnimationFrame(focusInput);
    setTimeout(focusInput, 0);
  }, []);

  const handleStartEditMessage = useCallback((msg) => {
    if (!msg?.id || !msg.content) return;
    setReplyTo(null);
    setMediaFile(null);
    setEditingMessage(msg);
    setText(msg.content);
    setComposerNotice('');
    const focusInput = () => {
      const el = composerInputRef.current;
      if (el) {
        el.focus();
        const len = msg.content.length;
        try { el.setSelectionRange(len, len); } catch {}
      }
    };
    focusInput();
    requestAnimationFrame(focusInput);
    setTimeout(focusInput, 0);
  }, []);

  const fetchGroupMembers = useCallback(async (groupId) => {
    if (!groupId) {
      setGroupMembers([]);
      return;
    }
    try {
      const res = await apiRequest(`/groups/${groupId}/members`);
      if (res.success && Array.isArray(res.data)) {
        setGroupMembers(res.data);
      }
    } catch {
      // non-blocking
    }
  }, []);

  const filteredMentionMembers = React.useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.trim().toLowerCase();
    return groupMembers
      .filter((m) => !q || String(m.name || '').toLowerCase().includes(q))
      .slice(0, 8);
  }, [groupMembers, mentionQuery]);

  const groupMemberNames = React.useMemo(
    () => groupMembers.map((m) => m.name).filter(Boolean),
    [groupMembers]
  );

  const handleComposerTextChange = (e) => {
    const val = e.target.value;
    const cursorPos = e.target.selectionStart ?? val.length;
    setText(val);

    // Throttled live typing ping (~2s)
    if (val.trim() && selectedGroupId && !editingMessage) {
      const now = Date.now();
      if (now - lastTypingPingRef.current >= 2000) {
        lastTypingPingRef.current = now;
        apiRequest(`/groups/${selectedGroupId}/typing`, { method: 'POST' }).catch(() => {});
      }
    }

    const beforeCursor = val.slice(0, cursorPos);
    const match = beforeCursor.match(/(?:^|\s)@([^\s@]{0,30})$/);
    if (match) {
      setMentionQuery(match[1]);
      setMentionStartIdx(beforeCursor.lastIndexOf('@'));
      setMentionActiveIdx(0);
    } else {
      setMentionQuery(null);
      setMentionStartIdx(-1);
    }
  };

  const handleSelectMention = (member) => {
    if (!member?.name || mentionStartIdx < 0) return;
    const inputEl = composerInputRef.current;
    const cursorPos = inputEl?.selectionStart ?? text.length;
    const insert = `@${member.name} `;
    const next = text.slice(0, mentionStartIdx) + insert + text.slice(cursorPos);
    const nextPos = mentionStartIdx + insert.length;
    setText(next);
    setMentionQuery(null);
    setMentionStartIdx(-1);
    setMentionActiveIdx(0);
    requestAnimationFrame(() => {
      if (inputEl) {
        inputEl.focus();
        try { inputEl.setSelectionRange(nextPos, nextPos); } catch {}
      }
    });
  };

  const handleUpdateGroupSettings = async (patch) => {
    if (!activeGroup?.id || !isModerator || savingModeration) return;
    setSavingModeration(true);
    try {
      const res = await apiRequest(`/groups/${activeGroup.id}/settings`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      if (res.success && res.data) {
        setActiveGroup((prev) =>
          prev
            ? {
                ...prev,
                isAdminOnly: res.data.isAdminOnly,
                slowModeSeconds: res.data.slowModeSeconds,
              }
            : prev
        );
        setGroups((prev) =>
          prev.map((g) =>
            g.id === activeGroup.id
              ? {
                  ...g,
                  isAdminOnly: res.data.isAdminOnly,
                  slowModeSeconds: res.data.slowModeSeconds,
                }
              : g
          )
        );
        setToast('Group moderation settings updated');
        setTimeout(() => setToast(''), 2000);
      }
    } catch (err) {
      setComposerNotice(err.message || 'Failed to update group settings.');
    } finally {
      setSavingModeration(false);
    }
  };

  const handleCreatePoll = async (e) => {
    e.preventDefault();
    if (!selectedGroupId || pollSubmitting) return;
    const cleanQ = pollQuestion.trim();
    const cleanOpts = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!cleanQ || cleanOpts.length < 2) {
      setComposerNotice('Enter a question and at least 2 options.');
      return;
    }
    setPollSubmitting(true);
    try {
      const res = await apiRequest(`/groups/${selectedGroupId}/polls`, {
        method: 'POST',
        body: JSON.stringify({
          question: cleanQ,
          options: cleanOpts,
          allowMultiple: pollAllowMultiple,
        }),
      });
      if (res.success && res.data) {
        setMessages((prev) => [...prev, res.data]);
        setPollModalOpen(false);
        setPollQuestion('');
        setPollOptions(['', '']);
        setPollAllowMultiple(false);
        if (!isModerator && (activeGroup?.slowModeSeconds || 0) > 0) {
          setSlowModeCooldown(activeGroup.slowModeSeconds);
        }
        requestAnimationFrame(() => scrollToBottom(true));
        fetchGroups(true);
      } else {
        throw new Error(res.message || 'Failed to create poll.');
      }
    } catch (err) {
      setComposerNotice(err?.message || 'Failed to create poll.');
    } finally {
      setPollSubmitting(false);
    }
  };

  const handleVotePoll = async (pollId, optionId) => {
    if (!selectedGroupId || !pollId || !optionId) return;

    const targetPollId = Number(pollId);
    const targetOptionId = Number(optionId);

    // Track per-poll sequence & lock stale silent fetches started before this click
    const prevSeq = inFlightPollVotesRef.current.get(targetPollId)?.seq || 0;
    const mySeq = prevSeq + 1;
    inFlightPollVotesRef.current.set(targetPollId, { seq: mySeq });
    pollVoteLockUntilRef.current.set(targetPollId, Date.now() + 5000);

    // Synchronously snapshot previous poll state from ref for clean rollback
    const snapshotMsg = messagesRef.current.find((m) => Number(m.poll?.id) === targetPollId);
    const previousPoll = snapshotMsg?.poll || null;

    // 0ms synchronous optimistic update BEFORE network request
    setMessages((prev) =>
      prev.map((m) => {
        if (Number(m.poll?.id) !== targetPollId) return m;
        const currentPoll = m.poll;
        const clickedOpt = (currentPoll.options || []).find((o) => Number(o.id) === targetOptionId);
        if (!clickedOpt) return m;

        const nextOptions = (currentPoll.options || []).map((opt) => {
          const isClicked = Number(opt.id) === targetOptionId;
          if (currentPoll.allowMultiple) {
            if (!isClicked) return opt;
            const nextVoted = !opt.hasVoted;
            return {
              ...opt,
              hasVoted: nextVoted,
              voteCount: Math.max(0, (opt.voteCount || 0) + (nextVoted ? 1 : -1)),
            };
          } else {
            if (isClicked) {
              const nextVoted = !opt.hasVoted;
              return {
                ...opt,
                hasVoted: nextVoted,
                voteCount: Math.max(0, (opt.voteCount || 0) + (nextVoted ? 1 : -1)),
              };
            }
            if (opt.hasVoted) {
              return {
                ...opt,
                hasVoted: false,
                voteCount: Math.max(0, (opt.voteCount || 0) - 1),
              };
            }
            return opt;
          }
        });

        const nextTotalVotes = nextOptions.reduce((sum, o) => sum + (o.voteCount || 0), 0);
        const nextSelectedIds = nextOptions.filter((o) => o.hasVoted).map((o) => o.id);

        return {
          ...m,
          poll: {
            ...currentPoll,
            options: nextOptions,
            totalVotes: nextTotalVotes,
            selectedOptionIds: nextSelectedIds,
          },
        };
      })
    );

    try {
      const res = await apiRequest(`/groups/${selectedGroupId}/polls/${targetPollId}/vote`, {
        method: 'POST',
        body: JSON.stringify({ optionId: targetOptionId }),
      });
      // Ignore stale responses if the user clicked again while this request was in flight
      if (inFlightPollVotesRef.current.get(targetPollId)?.seq !== mySeq) return;

      if (res.success && res.data?.poll) {
        inFlightPollVotesRef.current.delete(targetPollId);
        pollVoteLockUntilRef.current.set(targetPollId, Date.now());
        setMessages((prev) =>
          prev.map((m) =>
            m.id === res.data.messageId || Number(m.poll?.id) === targetPollId
              ? { ...m, poll: res.data.poll }
              : m
          )
        );
      } else {
        throw new Error(res.message || 'Vote failed.');
      }
    } catch {
      if (inFlightPollVotesRef.current.get(targetPollId)?.seq !== mySeq) return;
      inFlightPollVotesRef.current.delete(targetPollId);
      pollVoteLockUntilRef.current.delete(targetPollId);
      if (previousPoll) {
        setMessages((prev) =>
          prev.map((m) => (Number(m.poll?.id) === targetPollId ? { ...m, poll: previousPoll } : m))
        );
      }
      setToast('Could not save vote. Please try again.');
      setTimeout(() => setToast(''), 2400);
    }
  };

  const handleSelectGroup = (g) => {
    if (isRecording) handleStopRecording('cancel');
    shouldScrollBottomRef.current = true;
    setSelectedGroupId(g.id);
    setReplyTo(null);
    setEditingMessage(null);
    setMentionQuery(null);
    setTypingUsers([]);
    setModerationMenuOpen(false);
    setSlowModeCooldown(0);
    setComposerNotice('');
    // Immediately clear unread badge locally & notify sidebar/bottom nav
    setGroups((prev) => {
      const next = prev.map((item) => (item.id === g.id ? { ...item, unreadCount: 0 } : item));
      const total = next.reduce((sum, item) => sum + (item.unreadCount || 0), 0);
      broadcastCommunityUnread(total);
      return next;
    });
    apiRequest(`/groups/${g.id}/read`, { method: 'POST' }).catch(() => {});
    fetchMessages(g.id);
    fetchGroupMembers(g.id);
  };

  // 0ms Optimistic Send / Edit for Community Group Messages
  const handleSendMessage = async (e) => {
    e.preventDefault();
    const trimmedText = text.trim();
    const fileToSend = mediaFile;
    const replySnapshot = replyTo;

    if (editingMessage) {
      if (!trimmedText || !selectedGroupId || sending) return;
      const targetMsg = editingMessage;
      setSending(true);
      setComposerNotice('');
      try {
        const res = await apiRequest(`/groups/${selectedGroupId}/messages/${targetMsg.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ content: trimmedText }),
        });
        if (res.success && res.data) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === targetMsg.id
                ? { ...m, content: res.data.content, editedAt: res.data.editedAt, isEdited: true }
                : m
            )
          );
          setEditingMessage(null);
          setText('');
          setMentionQuery(null);
          setToast('Message edited');
          setTimeout(() => setToast(''), 2000);
        } else {
          throw new Error(res.message || 'Failed to edit message.');
        }
      } catch (err) {
        setComposerNotice(err.message || 'Failed to edit message.');
      } finally {
        setSending(false);
      }
      return;
    }

    if ((!trimmedText && !fileToSend) || !selectedGroupId || sending) return;
    setMentionQuery(null);

    const optimisticId = `opt-${Date.now()}`;
    const optimisticMsg = {
      id: optimisticId,
      groupId: selectedGroupId,
      content: trimmedText || (fileToSend ? `Uploading ${fileToSend.name}...` : ''),
      mediaUrl: null,
      mediaType: fileToSend ? 'FILE' : null,
      mediaName: fileToSend?.name || null,
      mediaExpired: false,
      status: 'APPROVED',
      createdAt: new Date().toISOString(),
      isMine: true,
      isOptimistic: true,
      sender: { id: user?.id, name: user?.name || user?.username || 'Me', avatarUrl: myAvatarUrl },
      replyTo: replySnapshot
        ? {
            id: replySnapshot.id,
            content: replySnapshot.content,
            senderName: replySnapshot.sender?.name || 'Member',
          }
        : null,
    };

    // Instant UI update
    setText('');
    setMediaFile(null);
    setReplyTo(null);
    if (mediaInputRef.current) mediaInputRef.current.value = '';
    setComposerNotice('');
    setSending(true);
    setMessages((prev) => [...prev, optimisticMsg]);
    requestAnimationFrame(() => scrollToBottom(true));

    try {
      const formData = new FormData();
      if (trimmedText) formData.append('content', trimmedText);
      if (replySnapshot) formData.append('replyToId', String(replySnapshot.id));
      if (fileToSend) formData.append('media', fileToSend);

      const res = await apiRequest(`/groups/${selectedGroupId}/messages`, {
        method: 'POST',
        body: formData,
      });

      if (res.success && res.data) {
        setMessages((prev) => prev.map((m) => (m.id === optimisticId ? res.data : m)));
        if (!isModerator && (activeGroup?.slowModeSeconds || 0) > 0) {
          setSlowModeCooldown(activeGroup.slowModeSeconds);
        }
        fetchGroups(true);
      } else {
        throw new Error(res.message || 'Failed to send message.');
      }
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      setText(trimmedText);
      setReplyTo(replySnapshot);
      const waitMatch = String(err?.message || '').match(/wait\s+(\d+)\s+second/i);
      if (waitMatch) setSlowModeCooldown(parseInt(waitMatch[1], 10));
      setComposerNotice(err?.message || 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleDeleteMessage = async (msg) => {
    if (!window.confirm('Delete this message for everyone?')) return;
    try {
      const res = await apiRequest(`/groups/${msg.groupId}/messages/${msg.id}`, { method: 'DELETE' });
      if (res.success) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msg.id
              ? {
                  ...m,
                  isDeletedForAll: true,
                  content: 'This message was deleted',
                  mediaUrl: null,
                  mediaType: null,
                  mediaName: null,
                  reactions: [],
                }
              : m
          )
        );
        if (activeGroup?.pinnedMessage?.id === msg.id) {
          setActiveGroup((prev) => (prev ? { ...prev, pinnedMessageId: null, pinnedMessage: null } : prev));
        }
        if (editingMessage?.id === msg.id) {
          setEditingMessage(null);
          setText('');
        }
        fetchGroups(true);
      }
    } catch {}
  };

  const handleReactToMessage = async (msg, emoji) => {
    if (!selectedGroupId || !msg?.id) return;
    // Optimistic toggle
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== msg.id) return m;
        const current = Array.isArray(m.reactions) ? [...m.reactions] : [];
        const myPrevIdx = current.findIndex((r) => r.reactedByMe);
        const alreadySame = myPrevIdx !== -1 && current[myPrevIdx].emoji === emoji;

        if (myPrevIdx !== -1) {
          if (current[myPrevIdx].count <= 1) current.splice(myPrevIdx, 1);
          else current[myPrevIdx] = { ...current[myPrevIdx], count: current[myPrevIdx].count - 1, reactedByMe: false };
        }
        if (!alreadySame) {
          const targetIdx = current.findIndex((r) => r.emoji === emoji);
          if (targetIdx !== -1) {
            current[targetIdx] = { ...current[targetIdx], count: current[targetIdx].count + 1, reactedByMe: true };
          } else {
            current.push({ emoji, count: 1, reactedByMe: true });
          }
        }
        return { ...m, reactions: current };
      })
    );

    try {
      const res = await apiRequest(`/groups/${selectedGroupId}/messages/${msg.id}/react`, {
        method: 'POST',
        body: JSON.stringify({ emoji }),
      });
      if (res.success && res.data?.reactions) {
        setMessages((prev) =>
          prev.map((m) => (m.id === msg.id ? { ...m, reactions: res.data.reactions } : m))
        );
      }
    } catch {
      fetchMessages(selectedGroupId, true);
    }
  };

  const handleJumpToReply = (targetId) => {
    const el = document.getElementById(`community-msg-${targetId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlightedMsgId(targetId);
      setTimeout(() => setHighlightedMsgId(null), 1600);
    }
  };

  const openCreateGroupModal = () => {
    setEditingGroupId(null);
    setPendingGroupAvatarFile(null);
    setPendingGroupAvatarPreview(null);
    setGroupForm({
      name: '',
      type: 'BATCH',
      description: '',
      classId: '',
      subjectId: '',
      requireApproval: false,
      allowReplies: true,
    });
    setCreateGroupOpen(true);
  };

  const openEditGroupModal = (grp) => {
    if (!grp) return;
    setEditingGroupId(grp.id);
    setPendingGroupAvatarFile(null);
    setPendingGroupAvatarPreview(grp.avatarUrl || null);
    setGroupForm({
      name: grp.name || '',
      type: grp.type || 'BATCH',
      description: grp.description || '',
      classId: grp.classId ? String(grp.classId) : '',
      subjectId: grp.subjectId ? String(grp.subjectId) : '',
      requireApproval: grp.requireApproval === true,
      allowReplies: grp.allowReplies !== false,
    });
    setCreateGroupOpen(true);
  };

  const handleRemoveGroupDp = async (groupId) => {
    try {
      const res = await apiRequest(`/groups/${groupId}/avatar`, { method: 'DELETE' });
      if (res.success) {
        setPendingGroupAvatarPreview(null);
        setGroups((prev) => prev.map((g) => (g.id === groupId ? { ...g, avatarUrl: null } : g)));
        if (selectedGroupId === groupId) {
          setActiveGroup((prev) => (prev ? { ...prev, avatarUrl: null } : prev));
        }
        showToast('Group DP removed.');
      }
    } catch (err) {
      showToast(err?.message || 'Failed to remove group DP.');
    }
  };

  const handleSyncGroupMembers = async (groupId) => {
    if (!groupId || syncingMembers) return;
    setSyncingMembers(true);
    try {
      const res = await apiRequest(`/groups/${groupId}/sync-members`, { method: 'POST' });
      if (res.success) {
        showToast(res.message || 'Members synced!');
        fetchGroups(true);
      }
    } catch (err) {
      showToast(err?.message || 'Failed to sync members.');
    } finally {
      setSyncingMembers(false);
    }
  };

  const handleCreateOrUpdateGroup = async (e) => {
    e.preventDefault();
    if (!groupForm.name.trim() || savingGroup) return;
    setSavingGroup(true);
    try {
      const isEditing = Boolean(editingGroupId);
      const res = await apiRequest(isEditing ? `/groups/${editingGroupId}` : '/groups', {
        method: isEditing ? 'PATCH' : 'POST',
        body: JSON.stringify({
          ...groupForm,
          classId: groupForm.classId || null,
          subjectId: groupForm.subjectId || null,
        }),
      });
      if (res.success) {
        const savedGroupId = res.data?.id || editingGroupId;
        let uploadedAvatarUrl = res.data?.avatarUrl || null;

        // If a Group DP was cropped during Create/Edit, upload it immediately
        if (pendingGroupAvatarFile && savedGroupId) {
          const avForm = new FormData();
          avForm.append('avatar', pendingGroupAvatarFile);
          const avRes = await apiRequest(`/groups/${savedGroupId}/avatar`, {
            method: 'POST',
            body: avForm,
          }).catch(() => null);
          if (avRes?.success && avRes.data?.avatarUrl) {
            uploadedAvatarUrl = avRes.data.avatarUrl;
          }
        }

        setCreateGroupOpen(false);
        setEditingGroupId(null);
        setPendingGroupAvatarFile(null);
        setPendingGroupAvatarPreview(null);
        setGroupForm({
          name: '',
          type: 'BATCH',
          description: '',
          classId: '',
          subjectId: '',
          requireApproval: false,
          allowReplies: true,
        });
        if (isEditing && res.data) {
          const merged = { ...res.data, ...(uploadedAvatarUrl ? { avatarUrl: uploadedAvatarUrl } : {}) };
          setActiveGroup((prev) => (prev && prev.id === merged.id ? { ...prev, ...merged } : prev));
          setGroups((prev) => prev.map((g) => (g.id === merged.id ? { ...g, ...merged } : g)));
        }
        showToast(res.message || (isEditing ? 'Group updated!' : 'Group created!'));
        fetchGroups(true);
      }
    } catch (err) {
      showToast(err?.message || 'Failed to save group.');
    } finally {
      setSavingGroup(false);
    }
  };

  const handleDeleteGroup = async (groupId) => {
    if (!window.confirm('Delete this group and all its messages?')) return;
    try {
      const res = await apiRequest(`/groups/${groupId}`, { method: 'DELETE' });
      if (res.success) {
        if (selectedGroupId === groupId) {
          setSelectedGroupId(null);
          setActiveGroup(null);
          setMessages([]);
        }
        showToast('Group deleted.');
        fetchGroups();
      }
    } catch {}
  };

  const handleCreateStory = async (e) => {
    e.preventDefault();
    if (!storyFile && !storyCaption.trim()) return;
    setStorySubmitting(true);
    try {
      const formData = new FormData();
      if (storyFile) formData.append('media', storyFile);
      if (storyCaption.trim()) formData.append('caption', storyCaption.trim());

      const res = await apiRequest('/stories', { method: 'POST', body: formData });
      if (res.success) {
        setStoryModalOpen(false);
        setStoryCaption('');
        setStoryFile(null);
        showToast(res.message || 'Story submitted!');
        fetchStories();
        if (isModerator) fetchApprovals();
      }
    } catch (err) {
      showToast(err?.message || 'Failed to post story.');
    } finally {
      setStorySubmitting(false);
    }
  };

  const handleUploadCroppedDp = async (file) => {
    if (dpCropModal.mode === 'GROUP_DRAFT') {
      setPendingGroupAvatarFile(file);
      const reader = new FileReader();
      reader.onload = () => setPendingGroupAvatarPreview(reader.result);
      reader.readAsDataURL(file);
      return;
    }

    const formData = new FormData();
    formData.append('avatar', file);
    if (dpCropModal.mode === 'GROUP' && dpCropModal.groupId) {
      const res = await apiRequest(`/groups/${dpCropModal.groupId}/avatar`, {
        method: 'POST',
        body: formData,
      });
      if (res.success) {
        const newUrl = res.data.avatarUrl;
        showToast('Group DP updated!');
        setGroups((prev) =>
          prev.map((g) => (g.id === dpCropModal.groupId ? { ...g, avatarUrl: newUrl } : g))
        );
        if (selectedGroupId === dpCropModal.groupId) {
          setActiveGroup((prev) => (prev ? { ...prev, avatarUrl: newUrl } : prev));
        }
        if (editingGroupId === dpCropModal.groupId) {
          setPendingGroupAvatarPreview(newUrl);
        }
      }
    } else {
      const res = await apiRequest('/users/me/avatar', {
        method: 'POST',
        body: formData,
      });
      if (res.success) {
        setMyAvatarUrl(res.data.avatarUrl);
        if (typeof updateUserContext === 'function') {
          updateUserContext({ avatarUrl: res.data.avatarUrl });
        }
        showToast('Profile picture updated!');
        fetchStories();
        if (typeof refreshUser === 'function') refreshUser().catch(() => {});
      }
    }
  };

  const handleReviewApproval = async (type, id, action) => {
    let rejectionReason = '';
    if (action === 'reject') {
      rejectionReason = window.prompt('Optional rejection reason:') || '';
    }
    try {
      const endpoint =
        type === 'story'
          ? `/community/approvals/stories/${id}`
          : `/community/approvals/messages/${id}`;
      const res = await apiRequest(endpoint, {
        method: 'PATCH',
        body: JSON.stringify({ action, rejectionReason }),
      });
      if (res.success) {
        showToast(res.message || `Item ${action}d.`);
        fetchApprovals();
        fetchStories();
        fetchGroups(true);
        if (selectedGroupId) fetchMessages(selectedGroupId, true);
      }
    } catch (err) {
      showToast(err?.message || 'Action failed.');
    }
  };

  const filteredGroups = groups.filter((g) =>
    g.name.toLowerCase().includes(groupSearch.trim().toLowerCase())
  );

  const canPostInActiveGroup =
    activeGroup &&
    (!activeGroup.isAdminOnly || isModerator) &&
    (activeGroup.type !== 'NOTICEBOARD' || isModerator || (activeGroup.allowReplies && Boolean(replyTo)));

  return (
    <div
      className={`flex flex-col overflow-hidden bg-white md:rounded-2xl md:border md:border-slate-200 md:shadow-xs ${
        fillParent ? 'flex-1 min-h-0 h-full' : 'md:h-[calc(100dvh-160px)] md:min-h-[520px]'
      } ${isMobileActiveChat ? 'min-h-0' : fillParent ? 'min-h-0' : 'min-h-[calc(100dvh-132px)] md:min-h-0'}`}
    >
      {/* Top Bar (Hidden on mobile while inside an active group chat) */}
      <div
        className={`shrink-0 bg-white border-b border-slate-100 md:border-slate-200 px-3 sm:px-4 py-2.5 items-center justify-between gap-2 ${
          isMobileActiveChat ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveView('GROUPS')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              activeView === 'GROUPS' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Groups</span>
          </button>

          <button
            type="button"
            onClick={() => setDailyQuizOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#0B1120] hover:bg-slate-800 text-[#FFD978] transition-all cursor-pointer shadow-2xs"
          >
            <Flame className="w-3.5 h-3.5 text-[#F5B841]" />
            <span>Daily Quiz</span>
            <span className="px-1.5 py-0.5 rounded-full bg-white/15 text-[10px] font-bold text-white leading-none">
              {myQuizStats.completed ? `${myQuizStats.score}/4` : myQuizStats.streak > 0 ? `${myQuizStats.streak}d` : 'Play'}
            </span>
          </button>

          {isModerator && approvals.totalPending > 0 && (
            <button
              type="button"
              onClick={() => {
                setActiveView('APPROVALS');
                fetchApprovals();
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeView === 'APPROVALS' ? 'bg-white text-emerald-700 shadow-2xs' : 'text-slate-600'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Pending Approvals</span>
              <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold leading-none">
                {approvals.totalPending}
              </span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              setDpCropModal({ open: true, mode: 'USER', groupId: null, title: 'Update My Profile DP' })
            }
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            title="Upload Circular Profile DP"
          >
            <Camera className="w-3.5 h-3.5 text-emerald-600" />
            <span className="hidden sm:inline">My DP</span>
          </button>

          {isModerator && (
            <button
              type="button"
              onClick={openCreateGroupModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#FFD978]" />
              <span>New Group</span>
            </button>
          )}
        </div>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div className="shrink-0 px-4 py-2 bg-emerald-50 border-b border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast('')} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ========================================================= */}
      {/* VIEW A: ADMIN / TEACHER PENDING APPROVALS QUEUE           */}
      {/* ========================================================= */}
      {activeView === 'APPROVALS' && isModerator ? (
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-6 bg-slate-50/50">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Community Moderation Queue</h3>
              <p className="text-xs text-slate-500">
                Approved media &amp; stories automatically go live for 48 hours from approval time.
              </p>
            </div>
            <button
              type="button"
              onClick={fetchApprovals}
              className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${approvalsLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {approvals.totalPending === 0 ? (
            <div className="p-10 bg-white rounded-xl border border-slate-200 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-500" />
              <p className="text-sm font-semibold text-slate-800">All caught up!</p>
              <p className="text-xs text-slate-500">No pending stories or group posts awaiting approval.</p>
            </div>
          ) : (
            <>
              {/* Pending Stories */}
              {approvals.stories.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Pending Stories ({approvals.stories.length})
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {approvals.stories.map((st) => (
                      <div key={st.id} className="bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col">
                        {st.mediaUrl && (
                          <div className="h-44 bg-slate-100">
                            <ProtectedCommunityImage
                              url={st.mediaUrl}
                              alt="Pending story"
                              onClick={() => setLightbox({ url: st.mediaUrl, name: st.caption || 'Story' })}
                              className="w-full h-full object-cover cursor-pointer"
                            />
                          </div>
                        )}
                        <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                          <div>
                            <p className="text-xs font-semibold text-slate-900">{st.author?.name}</p>
                            <p className="text-[11px] text-slate-400">{formatListTime(st.createdAt)}</p>
                            {st.caption && <p className="text-xs text-slate-700 mt-1.5">{st.caption}</p>}
                          </div>
                          <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() => handleReviewApproval('story', st.id, 'approve')}
                              className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" /> Approve (48h)
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReviewApproval('story', st.id, 'reject')}
                              className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" /> Reject
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Pending Group Posts */}
              {approvals.messages.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Pending Group Posts ({approvals.messages.length})
                  </h4>
                  <div className="space-y-2.5">
                    {approvals.messages.map((m) => (
                      <div
                        key={m.id}
                        className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-semibold text-slate-900">{m.sender?.name}</span>
                            <span className="text-slate-400">in</span>
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[11px]">
                              {m.groupName}
                            </span>
                            <span className="text-[11px] text-slate-400">{formatListTime(m.createdAt)}</span>
                          </div>
                          {m.content && <p className="text-xs text-slate-700 whitespace-pre-wrap">{m.content}</p>}
                          {m.mediaUrl && m.mediaType === 'IMAGE' && (
                            <ProtectedCommunityImage
                              url={m.mediaUrl}
                              alt={m.mediaName || 'Attachment'}
                              onClick={() => setLightbox({ url: m.mediaUrl, name: m.mediaName })}
                              className="h-28 rounded-lg object-cover border border-slate-200 cursor-pointer"
                            />
                          )}
                          {m.mediaUrl && m.mediaType !== 'IMAGE' && (
                            <p className="text-xs text-indigo-700 font-medium inline-flex items-center gap-1">
                              <FileText className="w-3.5 h-3.5" /> {m.mediaName || 'Attached File'}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleReviewApproval('message', m.id, 'approve')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReviewApproval('message', m.id, 'reject')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        /* ========================================================= */
        /* VIEW B: WHATSAPP-STYLE STORIES ROW + GROUPS SPLIT WORKSPACE */
        /* ========================================================= */
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* LEFT COLUMN: STORIES ROW + GROUPS LIST */}
          <aside
            className={`w-full md:w-80 lg:w-96 shrink-0 flex flex-col min-h-0 md:border-r md:border-slate-200 bg-white ${
              selectedGroupId ? 'hidden md:flex' : 'flex'
            }`}
          >
            {/* Dedicated Stories / Status Horizontal Row */}
            <div className="shrink-0 px-3 pt-3 pb-2.5 border-b border-slate-100">
              <div className="flex items-center gap-3.5 overflow-x-auto no-scrollbar py-1 px-0.5">
                {/* + My Story Button (Clean 1:1 circular avatar + solid ring) */}
                <button
                  type="button"
                  onClick={() => setStoryModalOpen(true)}
                  className="flex flex-col items-center gap-1.5 shrink-0 w-16 cursor-pointer group"
                >
                  <div className="relative shrink-0">
                    <div
                      className={`w-14 h-14 rounded-full overflow-hidden bg-slate-100 flex items-center justify-center shrink-0 transition-transform group-active:scale-95 ${
                        storyGroups.some((sg) => sg.isMine)
                          ? 'ring-2 ring-emerald-500 ring-offset-2'
                          : 'ring-1 ring-slate-300 ring-offset-2'
                      }`}
                    >
                      <ProtectedCommunityImage
                        url={myAvatarUrl || user?.avatarUrl}
                        alt="My Story"
                        className="w-14 h-14 rounded-full object-cover"
                        fallback={
                          <span className="text-base font-bold text-slate-700">
                            {(user?.name || user?.username || 'M').charAt(0).toUpperCase()}
                          </span>
                        }
                      />
                    </div>
                    <span className="absolute bottom-0 right-0 w-5 h-5 rounded-full bg-emerald-600 text-white border-2 border-white flex items-center justify-center shadow-xs">
                      <Plus className="w-3 h-3" />
                    </span>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-700 truncate w-full text-center leading-tight">
                    My Story
                  </span>
                </button>

                {/* Active Story Avatars (with Daily Quiz Tier Glow Rings) */}
                {storyGroups.map((sg, idx) => {
                  const hasQuizTier =
                    (sg.user?.dailyQuizScore || 0) > 0 || (sg.user?.dailyStreak || 0) >= 7;
                  return (
                    <button
                      key={sg.user.id}
                      type="button"
                      onClick={() => setViewerAuthorIdx(idx)}
                      className="flex flex-col items-center gap-1.5 shrink-0 w-16 cursor-pointer group"
                    >
                      {hasQuizTier ? (
                        <QuizTierAvatar
                          url={sg.user.avatarUrl}
                          name={sg.user.name}
                          size="lg"
                          dailyQuizScore={sg.user.dailyQuizScore || 0}
                          dailyStreak={sg.user.dailyStreak || 0}
                          bgClass="bg-emerald-700"
                          className="transition-transform group-active:scale-95"
                        />
                      ) : (
                        <div
                          className={`w-14 h-14 rounded-full overflow-hidden bg-emerald-700 text-white font-bold text-sm flex items-center justify-center shrink-0 transition-transform group-active:scale-95 ${
                            sg.hasUnviewed
                              ? 'ring-2 ring-emerald-500 ring-offset-2'
                              : sg.hasPending
                              ? 'ring-2 ring-amber-400 ring-offset-2'
                              : 'ring-1 ring-slate-300 ring-offset-2'
                          }`}
                        >
                          <ProtectedCommunityImage
                            url={sg.user.avatarUrl}
                            alt={sg.user.name}
                            className="w-14 h-14 rounded-full object-cover"
                            fallback={<span>{(sg.user.name || 'M').charAt(0).toUpperCase()}</span>}
                          />
                        </div>
                      )}
                      <span className="text-[11px] font-medium text-slate-700 truncate w-full text-center leading-tight">
                        {sg.isMine ? 'Your Story' : sg.user.name.split(' ')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Search Input */}
            <div className="shrink-0 px-3.5 py-2.5 border-b border-slate-100">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={groupSearch}
                  onChange={(e) => setGroupSearch(e.target.value)}
                  placeholder="Search groups..."
                  className="w-full pl-10 pr-4 py-2 text-xs rounded-full bg-slate-100 border-0 focus:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                />
              </div>
            </div>

            {/* Groups List */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pb-20 md:pb-2">
              {groupsLoading ? (
                <div className="py-12 flex justify-center">
                  <RefreshCw className="w-5 h-5 animate-spin text-slate-400" />
                </div>
              ) : filteredGroups.length === 0 ? (
                <div className="p-8 text-center text-slate-400 space-y-2">
                  <Users className="w-9 h-9 mx-auto text-slate-300" />
                  <p className="text-xs font-semibold text-slate-600">No groups yet</p>
                  {isModerator && (
                    <button
                      type="button"
                      onClick={openCreateGroupModal}
                      className="mt-1 px-3.5 py-1.5 rounded-full bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      + Create First Group
                    </button>
                  )}
                </div>
              ) : (
                filteredGroups.map((g) => {
                  const meta = GROUP_TYPE_META[g.type] || GROUP_TYPE_META.BATCH;
                  const TypeIcon = meta.icon;
                  const isSelected = selectedGroupId === g.id;
                  return (
                    <div
                      key={g.id}
                      onClick={() => handleSelectGroup(g)}
                      className={`pl-3.5 cursor-pointer flex items-center gap-3 hover:bg-slate-50 transition-colors ${
                        isSelected ? 'bg-amber-50/70 border-l-4 border-amber-500 pl-2.5' : ''
                      }`}
                    >
                      <div
                        className={`w-12 h-12 rounded-full overflow-hidden shrink-0 flex items-center justify-center text-white font-bold ${meta.bg}`}
                      >
                        <ProtectedCommunityImage
                          url={g.avatarUrl}
                          alt={g.name}
                          className="w-full h-full object-cover"
                          fallback={<TypeIcon className="w-5 h-5" />}
                        />
                      </div>

                      <div className="flex-1 min-w-0 py-3 pr-3.5 border-b border-slate-100">
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <h4 className="text-sm font-semibold text-slate-900 truncate">{g.name}</h4>
                          <span
                            className={`text-[11px] shrink-0 ${
                              g.unreadCount > 0 ? 'font-semibold text-emerald-600' : 'text-slate-400'
                            }`}
                          >
                            {formatListTime(g.lastMessage?.createdAt || g.updatedAt)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs text-slate-500 truncate">
                            {g.lastMessage
                              ? `${g.lastMessage.senderName}: ${
                                  g.lastMessage.content ||
                                  (g.lastMessage.mediaExpired ? 'Media expired' : 'Shared media')
                                }`
                              : meta.label}
                          </p>
                          {g.unreadCount > 0 && (
                            <span className="min-w-[20px] h-5 px-1.5 inline-flex items-center justify-center rounded-full bg-emerald-500 text-white text-[10px] font-bold shrink-0">
                              {g.unreadCount > 99 ? '99+' : g.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </aside>

          {/* RIGHT COLUMN: ACTIVE GROUP CHAT */}
          <main
            style={isMobileActiveChat && mobileViewportStyle ? mobileViewportStyle : undefined}
            className={
              isMobileActiveChat
                ? 'fixed inset-x-0 top-0 z-[60] flex flex-col h-[100dvh] overflow-hidden bg-slate-50 md:static md:inset-auto md:z-auto md:h-auto md:flex-1 md:min-w-0 md:min-h-0 md:bg-slate-50/80'
                : 'hidden md:flex md:flex-1 md:min-w-0 md:min-h-0 md:flex-col md:bg-slate-50/80'
            }
          >
            {selectedGroupId && activeGroup ? (
              <>
                {/* Sticky Group Header */}
                <div className="shrink-0 px-3 sm:px-4 py-2.5 border-b border-slate-200 bg-white flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedGroupId(null);
                        setActiveGroup(null);
                        setReplyTo(null);
                      }}
                      className="md:hidden p-2 -ml-1 rounded-xl text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>

                    <button
                      type="button"
                      disabled={!isModerator}
                      onClick={() =>
                        isModerator &&
                        setDpCropModal({
                          open: true,
                          mode: 'GROUP',
                          groupId: activeGroup.id,
                          title: `Update ${activeGroup.name} DP`,
                        })
                      }
                      title={isModerator ? 'Change Group DP' : activeGroup.name}
                      className={`relative w-10 h-10 rounded-full shrink-0 flex items-center justify-center text-white font-bold ${
                        (GROUP_TYPE_META[activeGroup.type] || GROUP_TYPE_META.BATCH).bg
                      } ${isModerator ? 'cursor-pointer group' : ''}`}
                    >
                      <div className="w-10 h-10 rounded-full overflow-hidden flex items-center justify-center">
                        <ProtectedCommunityImage
                          url={activeGroup.avatarUrl}
                          alt={activeGroup.name}
                          className="w-10 h-10 rounded-full object-cover"
                          fallback={<span>{activeGroup.name.charAt(0).toUpperCase()}</span>}
                        />
                      </div>
                      {isModerator && (
                        <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-slate-900 text-white border border-white flex items-center justify-center shadow-2xs">
                          <Camera className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold text-slate-900 truncate">{activeGroup.name}</h3>
                      <div className="flex items-center flex-wrap gap-1.5 mt-0.5">
                        {typingUsers.length > 0 ? (
                          <p className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1 truncate">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                            <span>
                              {typingUsers.length === 1
                                ? `${typingUsers[0].name} is typing...`
                                : `${typingUsers.length} people typing...`}
                            </span>
                          </p>
                        ) : (
                          <p className="text-[11px] text-slate-500 truncate">
                            {(GROUP_TYPE_META[activeGroup.type] || GROUP_TYPE_META.BATCH).label}
                          </p>
                        )}
                        {activeGroup.isAdminOnly && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200/80 text-amber-800 text-[9.5px] font-semibold leading-none">
                            Announcements Only
                          </span>
                        )}
                        {(activeGroup.slowModeSeconds || 0) > 0 && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200/80 text-slate-600 text-[9.5px] font-semibold leading-none">
                            <Clock className="w-2.5 h-2.5" />
                            Slow {activeGroup.slowModeSeconds}s
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {isModerator && (
                    <div className="flex items-center gap-1 shrink-0 relative" ref={moderationMenuRef}>
                      {/* Moderator Settings Popover Trigger (Admin-Only & Slow Mode) */}
                      <button
                        type="button"
                        onClick={() => setModerationMenuOpen((prev) => !prev)}
                        title="Moderation & Slow Mode Settings"
                        aria-label="Moderation settings"
                        className={`p-2 rounded-lg transition-colors cursor-pointer ${
                          moderationMenuOpen || activeGroup.isAdminOnly || (activeGroup.slowModeSeconds || 0) > 0
                            ? 'bg-amber-50 text-amber-800 border border-amber-200/80'
                            : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                        }`}
                      >
                        <ShieldCheck className="w-4 h-4" />
                      </button>

                      {moderationMenuOpen && (
                        <div className="absolute right-0 top-full mt-1.5 z-40 w-64 bg-white border border-slate-200 rounded-xl shadow-lg p-3.5 space-y-3.5">
                          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                            <span className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                              Group Moderation
                            </span>
                            <button
                              type="button"
                              onClick={() => setModerationMenuOpen(false)}
                              className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Admin-Only Mode Toggle */}
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-xs font-semibold text-slate-800">Admin-Only Mode</p>
                              <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
                                Only admins and teachers can send messages
                              </p>
                            </div>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={Boolean(activeGroup.isAdminOnly)}
                              disabled={savingModeration}
                              onClick={() => handleUpdateGroupSettings({ isAdminOnly: !activeGroup.isAdminOnly })}
                              className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer disabled:opacity-50 mt-0.5 ${
                                activeGroup.isAdminOnly ? 'bg-emerald-600' : 'bg-slate-200'
                              }`}
                            >
                              <span
                                className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-xs transform transition-transform ${
                                  activeGroup.isAdminOnly ? 'translate-x-4' : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </div>

                          {/* Slow Mode Selector */}
                          <div className="space-y-1.5 pt-1 border-t border-slate-100">
                            <div className="flex items-center justify-between">
                              <p className="text-xs font-semibold text-slate-800">Slow Mode</p>
                              <span className="text-[10.5px] text-slate-500">
                                {(activeGroup.slowModeSeconds || 0) > 0 ? `${activeGroup.slowModeSeconds}s cooldown` : 'Off'}
                              </span>
                            </div>
                            <div className="grid grid-cols-4 gap-1.5">
                              {[
                                { label: 'Off', value: 0 },
                                { label: '10s', value: 10 },
                                { label: '30s', value: 30 },
                                { label: '60s', value: 60 },
                              ].map((opt) => {
                                const selected = (activeGroup.slowModeSeconds || 0) === opt.value;
                                return (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    disabled={savingModeration}
                                    onClick={() => handleUpdateGroupSettings({ slowModeSeconds: opt.value })}
                                    className={`py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                                      selected
                                        ? 'bg-slate-900 text-[#FFD978] border-slate-900'
                                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}
                      {(activeGroup.classId || activeGroup.subjectId) && (
                        <button
                          type="button"
                          onClick={() => handleSyncGroupMembers(activeGroup.id)}
                          disabled={syncingMembers}
                          title="Sync Enrolled Students into Group"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <UserPlus className={`w-3.5 h-3.5 ${syncingMembers ? 'animate-pulse' : ''}`} />
                          <span className="hidden sm:inline">{syncingMembers ? 'Syncing...' : 'Sync Members'}</span>
                        </button>
                      )}
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditGroupModal(activeGroup)}
                            title="Edit / Rename Group"
                            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteGroup(activeGroup.id)}
                            title="Delete Group"
                            className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>

                {/* Slim Pinned Announcement Banner (Groups Only) */}
                {activeGroup.pinnedMessage && (
                  <div className="shrink-0 px-3 sm:px-4 py-1.5 bg-white border-b border-slate-200/80 flex items-center justify-between gap-2 z-10">
                    <button
                      type="button"
                      onClick={() => handleJumpToReply(activeGroup.pinnedMessage.id)}
                      className="flex-1 min-w-0 flex items-center gap-2 text-left group cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-[10.5px] font-semibold shrink-0">
                        <Pin className="w-3 h-3" />
                        <span>Pinned</span>
                      </span>
                      <span className="text-[12.5px] text-slate-700 group-hover:text-slate-950 truncate chat-emoji-font">
                        {activeGroup.pinnedMessage.content ||
                          (activeGroup.pinnedMessage.mediaType === 'IMAGE'
                            ? 'Shared Photo'
                            : activeGroup.pinnedMessage.mediaType === 'AUDIO'
                            ? 'Voice Message'
                            : activeGroup.pinnedMessage.mediaName || 'Attachment')}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePinMessage(null)}
                      title="Unpin announcement"
                      aria-label="Unpin announcement"
                      className="p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 shrink-0 cursor-pointer transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Inner Scrollable Message Stream + Floating Scroll-to-Bottom Button */}
                <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden bg-[#EFEAE2]/75">
                <div
                  ref={messageListRef}
                  onScroll={(e) => {
                    const el = e.currentTarget;
                    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
                    const scrolledUp = distFromBottom > 180;
                    setShowScrollBottom(scrolledUp);
                    if (hasNewMessagePill && distFromBottom <= 120) {
                      setHasNewMessagePill(false);
                    }
                  }}
                  className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2.5 sm:px-4 py-2.5"
                >
                  {hasMore && (
                    <div className="flex justify-center pb-2">
                      <button
                        type="button"
                        onClick={loadOlderMessages}
                        disabled={loadingOlder}
                        className="px-3 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer shadow-2xs"
                      >
                        {loadingOlder ? 'Loading...' : 'Load older messages'}
                      </button>
                    </div>
                  )}

                  {messagesLoading ? (
                    <div className="h-full flex items-center justify-center">
                      <RefreshCw className="w-5 h-5 animate-spin text-slate-400" />
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center text-slate-500 text-xs space-y-1">
                      <p className="font-semibold text-slate-700">No messages in {activeGroup.name} yet</p>
                      <p>Swipe right on any message to reply cleanly.</p>
                    </div>
                  ) : (
                    messages.map((msg, idx) => {
                      const prevMsg = idx > 0 ? messages[idx - 1] : null;
                      const currDateKey = msg.createdAt ? new Date(msg.createdAt).toDateString() : '';
                      const prevDateKey = prevMsg?.createdAt ? new Date(prevMsg.createdAt).toDateString() : '';
                      const showDateDivider = Boolean(currDateKey && currDateKey !== prevDateKey);
                      const showUnreadDivider = Boolean(
                        unreadDivider.count > 0 && unreadDivider.firstMessageId === msg.id
                      );
                      const isSameSenderAsPrev = Boolean(
                        !showDateDivider &&
                          !showUnreadDivider &&
                          prevMsg &&
                          prevMsg.isMine === msg.isMine &&
                          prevMsg.sender?.id &&
                          prevMsg.sender?.id === msg.sender?.id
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
                              id="community-unread-divider"
                              className="my-3 flex items-center gap-2.5 scroll-mt-2"
                            >
                              <div className="flex-1 h-px bg-emerald-500/25" />
                              <span className="px-3 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/80 text-[11px] font-semibold shadow-2xs">
                                {unreadDivider.count} Unread {unreadDivider.count === 1 ? 'Message' : 'Messages'}
                              </span>
                              <div className="flex-1 h-px bg-emerald-500/25" />
                            </div>
                          )}

                          <SwipeableMessageBubble
                            message={msg}
                            isHighlighted={highlightedMsgId === msg.id}
                            isSameSenderAsPrev={isSameSenderAsPrev}
                            canDelete={msg.isMine || isAdmin}
                            isPinned={activeGroup?.pinnedMessage?.id === msg.id}
                            memberNames={groupMemberNames}
                            onReply={handleTriggerReply}
                            onReact={handleReactToMessage}
                            onPin={handlePinMessage}
                            onEdit={handleStartEditMessage}
                            onVotePoll={handleVotePoll}
                            onJumpToReply={handleJumpToReply}
                            onOpenImage={(url, name) => setLightbox({ url, name })}
                            onDownloadMedia={(url, name) =>
                              downloadAuthenticatedFile(url.replace(/^\/api/, ''), name || 'attachment').catch(() => {})
                            }
                            onDelete={handleDeleteMessage}
                          />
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
                      scrollToBottom(true);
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

                {/* Compact WhatsApp-Style Pinned Input Bar */}
                <div className="shrink-0 px-2.5 py-1.5 pb-[calc(0.45rem+env(safe-area-inset-bottom))] border-t border-slate-200/80 bg-[#F0F2F5] space-y-1.5">
                  {composerNotice && (
                    <div className="px-3 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-medium flex items-center justify-between">
                      <span>{composerNotice}</span>
                      <button type="button" onClick={() => setComposerNotice('')} className="cursor-pointer">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {editingMessage && (
                    <div className="px-2.5 py-1.5 rounded-lg bg-amber-50 border-l-[3px] border-amber-500 flex items-center justify-between gap-2 text-xs shadow-2xs">
                      <div className="min-w-0 flex items-center gap-1.5">
                        <Edit2 className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-amber-800 leading-tight">
                            Editing message
                          </p>
                          <p className="text-[12px] text-slate-600 truncate">
                            {editingMessage.content}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMessage(null);
                          setText('');
                        }}
                        className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer shrink-0"
                        aria-label="Cancel editing"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {replyTo && (
                    <div className="px-2.5 py-1.5 rounded-lg bg-white border-l-[3px] border-emerald-600 flex items-center justify-between gap-2 text-xs shadow-2xs">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-emerald-700 leading-tight">
                          Replying to {replyTo.sender?.name}
                        </p>
                        <p className="text-[12px] text-slate-600 truncate">
                          {replyTo.content || 'Media attachment'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReplyTo(null)}
                        className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {mediaFile && (
                    <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center justify-between gap-2">
                      <span className="truncate font-medium">
                        {mediaFile.name} <span className="text-[10px] text-emerald-700">(Auto-deletes after 7d)</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setMediaFile(null);
                          if (mediaInputRef.current) mediaInputRef.current.value = '';
                        }}
                        className="cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {slowModeCooldown > 0 && !isModerator && (
                    <div className="px-2.5 py-1 rounded-lg bg-slate-200/70 text-slate-700 text-[11px] font-medium flex items-center justify-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span>Slow mode: wait {slowModeCooldown}s...</span>
                    </div>
                  )}

                  {canPostInActiveGroup ? (
                    isRecording ? (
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
                            onClick={() => handleStopRecording('cancel')}
                            aria-label="Cancel voice recording"
                            className="p-1 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0 transition-colors"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleStopRecording('send')}
                          aria-label="Send voice message"
                          className="w-10 h-10 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shrink-0 shadow-xs active:scale-95 transition-all cursor-pointer"
                        >
                          <Send className="w-4 h-4 translate-x-[0.5px]" />
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={handleSendMessage} className="relative flex items-center gap-1.5">
                        {/* @Mentions Live Member Autocomplete Popover */}
                        {mentionQuery !== null && filteredMentionMembers.length > 0 && (
                          <div className="absolute bottom-full left-0 right-12 mb-1.5 z-40 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden max-h-52 overflow-y-auto overscroll-contain">
                            <div className="px-3 py-1 bg-slate-50 border-b border-slate-100 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                              Mention a member
                            </div>
                            {filteredMentionMembers.map((member, mIdx) => (
                              <button
                                key={member.id}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => handleSelectMention(member)}
                                className={`w-full px-3 py-2 flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
                                  mIdx === mentionActiveIdx ? 'bg-emerald-50' : 'hover:bg-slate-50'
                                }`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <QuizTierAvatar
                                    url={member.avatarUrl}
                                    name={member.name}
                                    size="sm"
                                    dailyQuizScore={member.dailyQuizScore || 0}
                                    dailyStreak={member.dailyStreak || 0}
                                    bgClass="bg-emerald-700"
                                  />
                                  <span className="text-xs font-semibold text-slate-900 truncate">
                                    {member.name}
                                  </span>
                                </div>
                                {member.role && (
                                  <span className="text-[9.5px] font-semibold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0">
                                    {member.role}
                                  </span>
                                )}
                              </button>
                            ))}
                          </div>
                        )}

                        <EmojiPickerPopover
                          open={emojiPickerOpen}
                          onSelect={handleInsertEmoji}
                          onClose={() => setEmojiPickerOpen(false)}
                        />
                        <input
                          ref={mediaInputRef}
                          type="file"
                          accept="image/*,application/pdf,.doc,.docx,audio/*"
                          onChange={(e) => setMediaFile(e.target.files?.[0] || null)}
                          className="hidden"
                        />
                        <div className="flex-1 min-w-0 flex items-center gap-1 bg-white border border-slate-200/90 rounded-full px-1.5 py-1 shadow-2xs focus-within:border-emerald-500/60">
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => setEmojiPickerOpen((prev) => !prev)}
                            aria-label="Insert emoji"
                            className={`p-1.5 rounded-full shrink-0 cursor-pointer transition-colors ${
                              emojiPickerOpen
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700'
                            }`}
                          >
                            <Smile className="w-5 h-5" />
                          </button>
                          <input
                            ref={composerInputRef}
                            type="text"
                            value={text}
                            onChange={handleComposerTextChange}
                            onKeyDown={(e) => {
                              if (mentionQuery !== null && filteredMentionMembers.length > 0) {
                                if (e.key === 'ArrowDown') {
                                  e.preventDefault();
                                  setMentionActiveIdx((i) => (i + 1) % filteredMentionMembers.length);
                                  return;
                                }
                                if (e.key === 'ArrowUp') {
                                  e.preventDefault();
                                  setMentionActiveIdx(
                                    (i) => (i - 1 + filteredMentionMembers.length) % filteredMentionMembers.length
                                  );
                                  return;
                                }
                                if (e.key === 'Enter' || e.key === 'Tab') {
                                  e.preventDefault();
                                  handleSelectMention(filteredMentionMembers[mentionActiveIdx]);
                                  return;
                                }
                                if (e.key === 'Escape') {
                                  e.preventDefault();
                                  setMentionQuery(null);
                                  return;
                                }
                              }
                            }}
                            placeholder={editingMessage ? 'Edit message...' : 'Type a message...'}
                            className="flex-1 min-w-0 px-1.5 py-1 text-[14.5px] leading-snug chat-emoji-font bg-transparent text-[#111B21] placeholder:text-slate-400 focus:outline-none"
                          />
                          {!editingMessage && (
                            <>
                              <button
                                type="button"
                                onClick={() => setPollModalOpen(true)}
                                disabled={!isModerator && slowModeCooldown > 0}
                                aria-label="Create poll"
                                title="Create Poll"
                                className="p-1.5 rounded-full text-slate-500 hover:bg-slate-100 hover:text-emerald-700 shrink-0 cursor-pointer transition-colors disabled:opacity-40"
                              >
                                <BarChart2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => mediaInputRef.current?.click()}
                                aria-label="Attach media"
                                className="p-1.5 rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-700 shrink-0 cursor-pointer transition-colors"
                              >
                                <Paperclip className="w-5 h-5" />
                              </button>
                            </>
                          )}
                        </div>
                        {text.trim() || mediaFile || editingMessage ? (
                          <button
                            type="submit"
                            disabled={sending || (editingMessage && !text.trim()) || (!editingMessage && !isModerator && slowModeCooldown > 0)}
                            aria-label={editingMessage ? 'Save edited message' : 'Send message'}
                            className="w-10 h-10 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-45 flex items-center justify-center shrink-0 shadow-xs active:scale-95 transition-all cursor-pointer"
                          >
                            {editingMessage ? <Check className="w-4 h-4" /> : <Send className="w-4 h-4 translate-x-[0.5px]" />}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={handleStartRecording}
                            disabled={sending || (!isModerator && slowModeCooldown > 0)}
                            aria-label="Record voice message"
                            title="Record voice message"
                            className="w-10 h-10 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-45 flex items-center justify-center shrink-0 shadow-xs active:scale-95 transition-all cursor-pointer"
                          >
                            <Mic className="w-4 h-4" />
                          </button>
                        )}
                      </form>
                    )
                  ) : (
                    <div className="flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-slate-500">
                      <ShieldCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>
                        {activeGroup.isAdminOnly
                          ? 'Only admins and teachers can send messages'
                          : activeGroup.allowReplies
                          ? 'Noticeboard: Swipe right on any notice to reply.'
                          : 'Only Admins & Teachers can post in this Noticeboard.'}
                      </span>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-400 space-y-2">
                <Users className="w-12 h-12 text-slate-300 stroke-[1.5]" />
                <p className="text-sm font-semibold text-slate-700">Select a Community Group</p>
                <p className="text-xs text-slate-500 max-w-xs">
                  View noticeboards, batch discussions, alumni groups, and 48-hour stories.
                </p>
              </div>
            )}
          </main>
        </div>
      )}

      {/* ========================================================= */}
      {/* CREATE / EDIT GROUP MODAL (ADMIN / TEACHER)               */}
      {/* ========================================================= */}
      {createGroupOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/50">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingGroupId ? 'Edit / Rename Group' : 'Create Community Group'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setCreateGroupOpen(false);
                  setEditingGroupId(null);
                }}
                className="cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreateOrUpdateGroup} className="p-5 space-y-3.5">
              {/* Group DP Preview & Upload */}
              <div className="flex items-center gap-3.5 pb-1">
                <div className="relative w-14 h-14 rounded-full bg-emerald-700 text-white flex items-center justify-center overflow-hidden shrink-0 ring-1 ring-slate-200">
                  {pendingGroupAvatarPreview ? (
                    <ProtectedCommunityImage
                      url={pendingGroupAvatarPreview}
                      alt="Group DP"
                      className="w-14 h-14 rounded-full object-cover"
                      fallback={<Users className="w-6 h-6" />}
                    />
                  ) : (
                    <Users className="w-6 h-6" />
                  )}
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-slate-800">Group Profile Photo (DP)</p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setDpCropModal({
                          open: true,
                          mode: editingGroupId ? 'GROUP' : 'GROUP_DRAFT',
                          groupId: editingGroupId || null,
                          title: editingGroupId ? 'Update Group DP' : 'Crop Group DP',
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                    >
                      <Camera className="w-3 h-3 text-emerald-600" />
                      <span>{pendingGroupAvatarPreview ? 'Change DP' : 'Upload DP'}</span>
                    </button>
                    {editingGroupId && pendingGroupAvatarPreview && (
                      <button
                        type="button"
                        onClick={() => handleRemoveGroupDp(editingGroupId)}
                        className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Group Name *</label>
                <input
                  type="text"
                  required
                  value={groupForm.name}
                  onChange={(e) => setGroupForm({ ...groupForm, name: e.target.value })}
                  placeholder="e.g. 2026 A/L Political Science, Old Boys"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:border-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Group Type</label>
                <select
                  value={groupForm.type}
                  onChange={(e) => {
                    const nextType = e.target.value;
                    setGroupForm({
                      ...groupForm,
                      type: nextType,
                      requireApproval: nextType === 'BATCH' ? false : groupForm.requireApproval,
                    });
                  }}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white focus:outline-none focus:border-slate-900"
                >
                  <option value="BATCH">Batch Group (Auto-Enroll)</option>
                  <option value="NOTICEBOARD">Noticeboard / Announcements</option>
                  <option value="ALUMNI">Old Boys / Alumni Group</option>
                </select>
              </div>

              {/* Auto-Enroll Batch / Class & Subject Selectors */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Batch / Class <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <select
                    value={groupForm.classId}
                    onChange={(e) => setGroupForm({ ...groupForm, classId: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white focus:outline-none focus:border-slate-900"
                  >
                    <option value="">All / Manual</option>
                    {classesList.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.section ? `(${c.section})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Subject <span className="text-slate-400 font-normal">(Optional)</span>
                  </label>
                  <select
                    value={groupForm.subjectId}
                    onChange={(e) => setGroupForm({ ...groupForm, subjectId: e.target.value })}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white focus:outline-none focus:border-slate-900"
                  >
                    <option value="">All Subjects</option>
                    {subjectsList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} {s.code ? `(${s.code})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {(groupForm.classId || groupForm.subjectId) && (
                <p className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200/80 rounded-lg px-2.5 py-1.5 font-medium">
                  Auto-adds all enrolled students &amp; assigned teachers in the selected Batch &amp; Subject immediately.
                </p>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={groupForm.description}
                  onChange={(e) => setGroupForm({ ...groupForm, description: e.target.value })}
                  placeholder="Brief purpose of this group..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:border-slate-900"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={groupForm.requireApproval}
                  onChange={(e) => setGroupForm({ ...groupForm, requireApproval: e.target.checked })}
                  className="rounded accent-emerald-600"
                />
                <span>Require Admin approval before student posts go live</span>
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={groupForm.allowReplies}
                  onChange={(e) => setGroupForm({ ...groupForm, allowReplies: e.target.checked })}
                  className="rounded accent-emerald-600"
                />
                <span>Allow student replies (for Noticeboard)</span>
              </label>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreateGroupOpen(false)}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingGroup}
                  className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                >
                  {savingGroup ? 'Saving...' : editingGroupId ? 'Save Changes' : 'Create Group'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* ADD STORY MODAL                                           */}
      {/* ========================================================= */}
      {storyModalOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/50">
          <div className="w-full max-w-sm bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Post to Story (48h)</h3>
              <button type="button" onClick={() => setStoryModalOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreateStory} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Story Image</label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(e) => setStoryFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-900 file:text-white file:text-xs file:font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Caption</label>
                <textarea
                  rows={2}
                  value={storyCaption}
                  onChange={(e) => setStoryCaption(e.target.value)}
                  placeholder="Share an update, exam tip, or photo caption..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:border-slate-900"
                />
              </div>
              <p className="text-[11px] text-slate-500 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>Publishes immediately • Auto-deletes after 48 hours.</span>
              </p>
              <div className="pt-1 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setStoryModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={(!storyFile && !storyCaption.trim()) || storySubmitting}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  {storySubmitting ? 'Uploading...' : 'Submit Story'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Daily Quiz + Streak Challenge Modal (Anti-Cheat Focus Mode + Admin-Only Question Manager) */}
      <DailyQuizModal
        open={dailyQuizOpen}
        canManage={isAdmin}
        userAvatarUrl={myAvatarUrl || user?.avatarUrl}
        userName={user?.name || user?.username || 'You'}
        onClose={() => setDailyQuizOpen(false)}
        onCompleted={({ score, dailyStreak }) => {
          setMyQuizStats({ score, streak: dailyStreak, completed: true });
          fetchStories();
          if (selectedGroupId) {
            fetchMessages(selectedGroupId, true);
            fetchGroupMembers(selectedGroupId);
          }
        }}
      />

      {/* Quick Create Group Poll Modal */}
      {pollModalOpen && (
        <div
          onClick={() => setPollModalOpen(false)}
          className="fixed inset-0 z-[75] bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-emerald-700" />
                <h3 className="text-sm font-semibold text-slate-900">Create Group Poll</h3>
              </div>
              <button
                type="button"
                onClick={() => setPollModalOpen(false)}
                className="p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreatePoll} className="p-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Question</label>
                <input
                  type="text"
                  value={pollQuestion}
                  onChange={(e) => setPollQuestion(e.target.value)}
                  maxLength={255}
                  placeholder="Ask a question..."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-emerald-600"
                  required
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">Options (2–6)</label>
                  {pollOptions.length < 6 && (
                    <button
                      type="button"
                      onClick={() => setPollOptions((prev) => [...prev, ''])}
                      className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-0.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add option
                    </button>
                  )}
                </div>
                {pollOptions.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) =>
                        setPollOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                      }
                      maxLength={160}
                      placeholder={`Option ${idx + 1}`}
                      className="flex-1 px-3 py-1.5 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-emerald-600"
                      required={idx < 2}
                    />
                    {pollOptions.length > 2 && (
                      <button
                        type="button"
                        onClick={() => setPollOptions((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                        aria-label="Remove option"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer">
                <span className="text-xs font-medium text-slate-700">Allow multiple answers</span>
                <input
                  type="checkbox"
                  checked={pollAllowMultiple}
                  onChange={(e) => setPollAllowMultiple(e.target.checked)}
                  className="w-4 h-4 rounded accent-emerald-600 cursor-pointer"
                />
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPollModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    pollSubmitting ||
                    !pollQuestion.trim() ||
                    pollOptions.filter((o) => o.trim()).length < 2
                  }
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-45 cursor-pointer"
                >
                  {pollSubmitting ? 'Creating...' : 'Send Poll'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Circular DP Crop Modal (User or Group) */}
      <CircularAvatarCropModal
        open={dpCropModal.open}
        title={dpCropModal.title}
        onClose={() => setDpCropModal({ open: false, mode: 'USER', groupId: null, title: '' })}
        onUpload={handleUploadCroppedDp}
      />

      {/* Full-Screen Story Viewer */}
      {viewerAuthorIdx !== null && (
        <StoryViewerModal
          groups={storyGroups}
          initialAuthorIndex={viewerAuthorIdx}
          canModerate={isModerator}
          onClose={() => setViewerAuthorIdx(null)}
          onStoryDeleted={fetchStories}
          onViewed={fetchStories}
        />
      )}

      {/* Full-Screen Dark Glass Media Lightbox */}
      {lightbox && (
        <div
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-[85] bg-black/90 flex items-center justify-center p-3 sm:p-6"
        >
          <button
            type="button"
            onClick={() => setLightbox(null)}
            aria-label="Close image preview"
            className="fixed top-4 right-4 z-10 p-2 rounded-full bg-white/15 text-white hover:bg-white/25 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <div onClick={(e) => e.stopPropagation()} className="flex items-center justify-center">
            <ProtectedCommunityImage
              url={lightbox.url}
              alt={lightbox.name || 'Preview'}
              className="object-contain max-h-[90vh] max-w-[95vw] rounded-xl shadow-2xl"
            />
          </div>
        </div>
      )}
    </div>
  );
}

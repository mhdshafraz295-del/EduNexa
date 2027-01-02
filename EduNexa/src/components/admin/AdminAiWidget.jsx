import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { apiRequest, API_BASE } from '../../services/api';
import AgentBhaiMascot from './AgentBhaiMascot';
import GeminiLiveVoiceOverlay from './GeminiLiveVoiceOverlay';
import {
  X,
  Send,
  Loader2,
  Users,
  ExternalLink,
  Crown,
  Check,
  CheckCircle2,
  MessageCircle,
  Bell,
  Calendar,
  Receipt,
  UserCheck,
  RotateCcw,
  Copy,
  Flame,
  Maximize2,
  Minimize2,
  Link2,
  Sparkles,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Square,
  PhoneOff,
  Clock,
} from 'lucide-react';

const VOICE_LANG_STORAGE_KEY = 'edunexa_agent_bhai_voice_lang';

function readSavedVoiceLang() {
  try {
    const saved = localStorage.getItem(VOICE_LANG_STORAGE_KEY);
    if (saved === 'ta-IN' || saved === 'ta-LK') return 'ta-IN';
    return 'en-IN';
  } catch {
    return 'en-IN';
  }
}

function detectLanguageSwitchCommand(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return null;
  const lower = text.toLowerCase();

  const tamilSwitchRegex =
    /(tamil[\s-]*(?:la|il)?[\s-]*(?:pes\w*|speak|mode|ves|bathil|reply)|(?:speak|talk|switch)\s+(?:in|to)\s+tamil|tamil\s*(?:la|mode)|தமிழ்ல\s*பேசு|தமிழில்\s*பேசு|தமிழ்)/i;
  const englishSwitchRegex =
    /(english[\s-]*(?:la|il)?[\s-]*(?:pes\w*|speak|mode|ves|reply)|(?:speak|talk|switch)\s+(?:in|to)\s+english|english\s*(?:la|mode)|ஆங்கில\S*|இங்கிலீஷ்)/i;

  if (tamilSwitchRegex.test(lower) || tamilSwitchRegex.test(text)) {
    const stripped = text.replace(tamilSwitchRegex, '').replace(/[,.\s!?-]+/g, '').trim();
    return {
      lang: 'ta-IN',
      confirmText: 'சரி! இனிமேல் நான் தமிழில் பேசுகிறேன்!',
      isPureCommand: stripped.length < 5,
    };
  }
  if (englishSwitchRegex.test(lower) || englishSwitchRegex.test(text)) {
    const stripped = text.replace(englishSwitchRegex, '').replace(/[,.\s!?-]+/g, '').trim();
    return {
      lang: 'en-IN',
      confirmText: "Okay! I'll speak in English from now on!",
      isPureCommand: stripped.length < 5,
    };
  }
  return null;
}

function isGuidedSmsTrigger(rawText) {
  const text = String(rawText || '').trim();
  if (!text) return false;
  // Trigger guided flow only when user expresses bare SMS intent without already giving a phone number
  if (/\b0?7\d{8}\b|\b947\d{8}\b/.test(text)) return false;
  return /^(please\s+)?(sms\s*(send|anuppu|anuppunga|pannu|pannunga|அனுப்பு)|send\s*(an?\s*)?sms|anuppu\s*sms|sms\s*அனுப்பு|draft\s*sms)[.!?]*$/i.test(
    text
  );
}

function isConfirmCommand(rawText) {
  const text = String(rawText || '').trim();
  return /^(yes|yeah|yep|yup|ok|okay|sure|confirm|send|send\s*it|send\s*sms|anuppu|anuppunga|aama|aam|ஆமா|அனுப்பு)[.!?]*$/i.test(
    text
  );
}

function isCancelCommand(rawText) {
  const text = String(rawText || '').trim();
  return /^(no|nope|cancel|stop|nevermind|venaam|vendam|venam|வேண்டாம்)[.!?]*$/i.test(text);
}

function isEndVoiceCommand(rawText) {
  const text = String(rawText || '').trim();
  return /^(stop\s*voice|end\s*(voice|call|session)|bye+|ok(ay)?\s*bye+|thank\s*you\s*bye+|pothum|podhum|mudichidalaam|mudichikalam|mudichudalam|போதும்|முடிச்சிடலாம்)[.!?]*$/i.test(
    text
  );
}

function formatSessionDuration(ms) {
  const totalSec = Math.max(1, Math.round((ms || 0) / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins === 0) return `${secs}s`;
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}

function buildVoiceSummaryHighlights(turns) {
  if (!Array.isArray(turns) || turns.length === 0) return [];
  const highlights = [];
  const seen = new Set();
  for (const t of turns) {
    let label = t.actionTag || '';
    if (!label && t.user) {
      const clean = String(t.user).replace(/\s+/g, ' ').trim();
      label = clean.length > 68 ? `${clean.slice(0, 65)}...` : clean;
    }
    if (label && !seen.has(label.toLowerCase())) {
      seen.add(label.toLowerCase());
      highlights.push(label);
    }
    if (highlights.length >= 5) break;
  }
  return highlights;
}

const EQ_BARS = [
  { color: '#7C3AED', delay: '0ms', height: 'h-3' },
  { color: '#6366F1', delay: '120ms', height: 'h-5' },
  { color: '#A855F7', delay: '220ms', height: 'h-7' },
  { color: '#FFD978', delay: '80ms', height: 'h-8' },
  { color: '#A855F7', delay: '260ms', height: 'h-7' },
  { color: '#6366F1', delay: '160ms', height: 'h-5' },
  { color: '#7C3AED', delay: '40ms', height: 'h-3' },
];

function VoiceEqualizerBars({ active = false }) {
  return (
    <div
      className="flex items-center justify-center gap-1 h-8"
      aria-hidden="true"
    >
      {EQ_BARS.map((bar, i) => (
        <span
          key={i}
          style={{
            backgroundColor: bar.color,
            animationDelay: bar.delay,
          }}
          className={`w-1 rounded-full transition-all duration-300 ${
            active ? `${bar.height} bhai-eq-bar opacity-100` : 'h-1.5 opacity-35'
          }`}
        />
      ))}
    </div>
  );
}

function cleanTextForSpeech(raw) {
  // Strictly preserves all Tamil Unicode (\u0B80-\u0BFF) and sentence punctuation
  return String(raw || '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/[`#*_~]/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\bLKR\b/gi, 'rupees')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function splitSpeechChunks(text, maxLen = 150) {
  const sentences = String(text || '')
    .split(/(?<=[.!?।])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const chunks = [];
  for (const sentence of sentences) {
    if (sentence.length <= maxLen) {
      chunks.push(sentence);
    } else {
      const subParts = sentence.split(/(?<=,|;)\s+/);
      let buf = '';
      for (const part of subParts) {
        if ((buf ? `${buf} ${part}` : part).length <= maxLen) {
          buf = buf ? `${buf} ${part}` : part;
        } else {
          if (buf) chunks.push(buf);
          buf = part;
        }
      }
      if (buf) chunks.push(buf);
    }
  }
  return chunks.length > 0 ? chunks : [text];
}

function isTamilOrTanglishText(text, activeVoiceLang = 'en-IN') {
  if (/[\u0B80-\u0BFF]/.test(text)) return true;
  if (String(activeVoiceLang || '').toLowerCase().startsWith('ta')) return true;
  return /\b(vanakkam|pesu|pesuren|anuppu|anuppitten|anuppattumaa|sollunga|inime|indha|enna|evvalo|pothum|pannu|pannunga|nalla|umma)\b/i.test(
    text
  );
}

function pickCuteVoice(text, voices) {
  if (!Array.isArray(voices) || voices.length === 0) return null;
  const hasTamil = /[\u0B80-\u0BFF]/.test(text);

  if (hasTamil) {
    return (
      voices.find((v) => /google/i.test(v.name) && (/தமிழ்|tamil/i.test(v.name) || /^ta/i.test(v.lang))) ||
      voices.find((v) => /pallavi/i.test(v.name)) ||
      voices.find((v) => /valluvar/i.test(v.name)) ||
      voices.find((v) => String(v.lang || '').toLowerCase().startsWith('ta')) ||
      null
    );
  }

  return (
    voices.find((v) => /google uk english female/i.test(v.name)) ||
    voices.find((v) => /google/i.test(v.name) && /^en[-_]?in/i.test(v.lang)) ||
    voices.find((v) => /samantha|zira|neerja|heera|veena|victoria|karen/i.test(v.name)) ||
    voices.find((v) => /google/i.test(v.name) && /^en/i.test(v.lang)) ||
    voices.find((v) => /^en[-_]?in/i.test(v.lang)) ||
    voices.find((v) => /^en[-_]?gb/i.test(v.lang)) ||
    voices.find((v) => /^en/i.test(v.lang)) ||
    voices[0] ||
    null
  );
}

const QUICK_PROMPTS = [
  { label: "Today's classes", icon: Calendar, tint: 'text-indigo-500' },
  { label: 'Pending fees summary', icon: Receipt, tint: 'text-amber-500' },
  { label: 'Draft SMS', icon: Send, tint: 'text-violet-500' },
  { label: 'Find students', icon: Users, tint: 'text-sky-500' },
];

function formatTimeLabel(ts) {
  try {
    return new Date(ts || Date.now()).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

/**
 * Renders clean inline Markdown (**bold**) without raw asterisks,
 * and keeps time ranges like 18:00 - 19:30 on a single line.
 */
function renderCleanMarkdown(text) {
  const raw = String(text || '');
  const lines = raw.split('\n');
  return lines.map((line, lineIdx) => {
    const cleanLine = line.replace(/^\s*[-*]\s+/, '• ');
    const parts = cleanLine.split(/(\*\*[^*]+\*\*)/g);
    return (
      <React.Fragment key={lineIdx}>
        {parts.map((part, pIdx) => {
          if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
            return (
              <strong key={pIdx} className="font-bold">
                {part.slice(2, -2)}
              </strong>
            );
          }
          const timeSegments = part.split(/(\b\d{1,2}:\d{2}\s*[-–]\s*\d{1,2}:\d{2}\b)/g);
          return timeSegments.map((seg, sIdx) =>
            /^\d{1,2}:\d{2}\s*[-–]\s*\d{1,2}:\d{2}$/.test(seg) ? (
              <span key={`${pIdx}-${sIdx}`} className="whitespace-nowrap font-semibold">
                {seg}
              </span>
            ) : (
              <React.Fragment key={`${pIdx}-${sIdx}`}>{seg.replace(/\*\*/g, '')}</React.Fragment>
            )
          );
        })}
        {lineIdx < lines.length - 1 && <br />}
      </React.Fragment>
    );
  });
}

export default function AdminAiWidget() {
  const { user, institute } = useAuth();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [liveGeminiOpen, setLiveGeminiOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [mascotState, setMascotState] = useState('idle'); // 'idle' | 'thinking' | 'sending' | 'celebrating'
  const [sendSwoosh, setSendSwoosh] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState(null);
  const [usage, setUsage] = useState({
    used: 0,
    limit: 50,
    remaining: 50,
    bonusCredits: 0,
    totalAvailable: 50,
  });
  const [limitReached, setLimitReached] = useState(false);
  const [actionStates, setActionStates] = useState({});

  // Proactive Connect Auto-Pilot link state (strictly read from MySQL via /ai/admin/connect-link)
  const [connectLinkChecked, setConnectLinkChecked] = useState(false);
  const [isConnectLinked, setIsConnectLinked] = useState(false);
  const [linkPromptDismissed, setLinkPromptDismissed] = useState(false);
  const [showInlineLinkForm, setShowInlineLinkForm] = useState(false);
  const [linkIdentifier, setLinkIdentifier] = useState('');
  const [linkPassword, setLinkPassword] = useState('');
  const [linkSubmitting, setLinkSubmitting] = useState(false);
  const [linkError, setLinkError] = useState('');
  const [connectActivity, setConnectActivity] = useState({
    linked: false,
    autoRepliedToday: 0,
    needsAdminReply: 0,
  });

  // Voice Input (STT), Cute Child-Like TTS & ChatGPT-Style Continuous Live Voice Mode
  const [voiceLang, setVoiceLang] = useState(() => readSavedVoiceLang()); // 'en-IN' | 'ta-LK'
  const [isVoiceSessionActive, setIsVoiceSessionActive] = useState(false);
  const [isVoiceMuted, setIsVoiceMuted] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [lastVoiceCaption, setLastVoiceCaption] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingMsgIdx, setSpeakingMsgIdx] = useState(null);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [voiceNotice, setVoiceNotice] = useState('');
  const [availableVoices, setAvailableVoices] = useState([]);

  // Guided SMS Send Flow ('idle' | 'awaiting_message' | 'awaiting_confirm')
  const [smsDraftFlow, setSmsDraftFlow] = useState('idle');
  const [pendingSmsMessage, setPendingSmsMessage] = useState('');
  const [pendingSmsKey, setPendingSmsKey] = useState(null);

  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: "Welcome! I'm Agent Bhai. How can I assist with your institute operations today?",
      timestamp: Date.now(),
      isWelcome: true,
    },
  ]);

  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const celebrateTimerRef = useRef(null);
  const recognitionRef = useRef(null);
  const utteranceRef = useRef(null);
  const voiceNoticeTimerRef = useRef(null);
  const voiceRestartTimerRef = useRef(null);
  const voiceSubmitDebounceRef = useRef(null);
  const silenceTimerRef = useRef(null);
  const speechQueueIdRef = useRef(0);
  const audioRef = useRef(null);
  const audioBlobUrlRef = useRef(null);
  const ttsAbortRef = useRef(null);
  const baseInputRef = useRef('');
  const finalTranscriptRef = useRef('');
  const latestTranscriptRef = useRef('');
  const manualStopVoiceRef = useRef(false);
  const voiceSessionActiveRef = useRef(false);
  const voiceMutedRef = useRef(false);
  const voiceSessionStartRef = useRef(null);
  const voiceSessionTurnsRef = useRef([]);
  const sendingRef = useRef(false);
  const submitMessageRef = useRef(null);
  const startVoiceInputRef = useRef(null);
  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';
  sendingRef.current = sending;

  useEffect(() => {
    if (!isAdmin || !open) return;
    apiRequest('/ai/admin/usage')
      .then((res) => {
        if (res?.success && res.data) {
          setUsage(res.data);
          const totalAvail =
            res.data.totalAvailable ?? (res.data.remaining || 0) + (res.data.bonusCredits || 0);
          setLimitReached(totalAvail <= 0);
        }
      })
      .catch(() => {});

    apiRequest('/ai/admin/connect-link')
      .then((res) => {
        if (res?.success && res.data) {
          const linked = Boolean(res.data.linked);
          setIsConnectLinked(linked);
          setConnectLinkChecked(true);
          if (!linked && res.data.suggestedMatch?.email) {
            setLinkIdentifier((prev) => prev || res.data.suggestedMatch.email);
          }
        }
      })
      .catch(() => {});

    apiRequest('/ai/admin/connect-activity')
      .then((res) => {
        if (res?.success && res.data) {
          setConnectActivity({
            linked: Boolean(res.data.linked),
            autoRepliedToday: Number(res.data.autoRepliedToday || 0),
            needsAdminReply: Number(res.data.needsAdminReply || 0),
          });
        }
      })
      .catch(() => {});
  }, [isAdmin, open]);

  useEffect(() => {
    const onLinkChanged = (e) => {
      if (typeof e?.detail?.linked === 'boolean') {
        setIsConnectLinked(e.detail.linked);
        setConnectLinkChecked(true);
        if (e.detail.linked) {
          setShowInlineLinkForm(false);
          setLinkPromptDismissed(true);
        }
      }
    };
    window.addEventListener('edunexa:connect-link-changed', onLinkChanged);
    return () => window.removeEventListener('edunexa:connect-link-changed', onLinkChanged);
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, sending, open, actionStates]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    const loadVoices = () => {
      try {
        const list = window.speechSynthesis.getVoices() || [];
        if (list.length > 0) setAvailableVoices(list);
      } catch {}
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      if (window.speechSynthesis) {
        window.speechSynthesis.onvoiceschanged = null;
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (celebrateTimerRef.current) clearTimeout(celebrateTimerRef.current);
      if (voiceNoticeTimerRef.current) clearTimeout(voiceNoticeTimerRef.current);
      if (voiceRestartTimerRef.current) clearTimeout(voiceRestartTimerRef.current);
      if (voiceSubmitDebounceRef.current) clearTimeout(voiceSubmitDebounceRef.current);
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      speechQueueIdRef.current += 1;
      voiceSessionActiveRef.current = false;
      try {
        ttsAbortRef.current?.abort?.();
      } catch {}
      try {
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current.src = '';
        }
        if (audioBlobUrlRef.current) {
          URL.revokeObjectURL(audioBlobUrlRef.current);
          audioBlobUrlRef.current = null;
        }
      } catch {}
      try {
        recognitionRef.current?.abort?.();
      } catch {}
      try {
        window.speechSynthesis?.cancel?.();
      } catch {}
    };
  }, []);

  if (!isAdmin) return null;

  const updateVoiceLang = (nextLang) => {
    setVoiceLang(nextLang);
    try {
      localStorage.setItem(VOICE_LANG_STORAGE_KEY, nextLang);
    } catch {}
  };

  const showVoiceNotice = (msg) => {
    if (voiceNoticeTimerRef.current) clearTimeout(voiceNoticeTimerRef.current);
    setVoiceNotice(msg);
    voiceNoticeTimerRef.current = setTimeout(() => setVoiceNotice(''), 3200);
  };

  const stopSpeaking = () => {
    speechQueueIdRef.current += 1;
    try {
      ttsAbortRef.current?.abort?.();
    } catch {}
    ttsAbortRef.current = null;
    try {
      if (audioRef.current) {
        audioRef.current.onplay = null;
        audioRef.current.onended = null;
        audioRef.current.onerror = null;
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
        audioRef.current.src = '';
      }
      if (audioBlobUrlRef.current) {
        URL.revokeObjectURL(audioBlobUrlRef.current);
        audioBlobUrlRef.current = null;
      }
    } catch {}
    try {
      window.speechSynthesis?.cancel?.();
    } catch {}
    utteranceRef.current = null;
    setIsSpeaking(false);
    setSpeakingMsgIdx(null);
  };

  const scheduleVoiceRestart = (delayMs = 380) => {
    if (voiceRestartTimerRef.current) clearTimeout(voiceRestartTimerRef.current);
    if (!voiceSessionActiveRef.current || voiceMutedRef.current) return;
    voiceRestartTimerRef.current = setTimeout(() => {
      voiceRestartTimerRef.current = null;
      if (
        voiceSessionActiveRef.current &&
        !voiceMutedRef.current &&
        !sendingRef.current &&
        !recognitionRef.current
      ) {
        startVoiceInputRef.current?.();
      }
    }, delayMs);
  };

  const recordVoiceTurn = (userText, assistantText, actionTag = '') => {
    if (!voiceSessionActiveRef.current) return;
    voiceSessionTurnsRef.current.push({
      user: userText,
      assistant: assistantText,
      actionTag,
    });
    if (assistantText) {
      setLastVoiceCaption(cleanTextForSpeech(assistantText));
    }
  };

  // Graceful browser TTS fallback if /api/ai/speak is unavailable or times out
  const speakWithBrowserFallback = (cleaned, msgIdx, queueId) => {
    if (speechQueueIdRef.current !== queueId) return;
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      setIsSpeaking(false);
      setSpeakingMsgIdx(null);
      scheduleVoiceRestart(500);
      return;
    }

    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.resume?.();

      const voices =
        availableVoices.length > 0
          ? availableVoices
          : window.speechSynthesis.getVoices() || [];
      const hasTamilScript = /[\u0B80-\u0BFF]/.test(cleaned);
      const isTamilTone = isTamilOrTanglishText(cleaned, voiceLang);
      const selectedVoice = pickCuteVoice(cleaned, voices);
      const targetLang = hasTamilScript
        ? selectedVoice?.lang || 'ta-IN'
        : selectedVoice?.lang || 'en-IN';
      const chunks = splitSpeechChunks(cleaned, 150);

      const speakChunkAt = (chunkIdx) => {
        if (speechQueueIdRef.current !== queueId) return;
        const chunkText = chunks[chunkIdx];
        if (!chunkText) {
          utteranceRef.current = null;
          setIsSpeaking(false);
          setSpeakingMsgIdx(null);
          scheduleVoiceRestart(360);
          return;
        }

        const utterance = new SpeechSynthesisUtterance(chunkText);
        if (selectedVoice) utterance.voice = selectedVoice;
        utterance.lang = targetLang;
        utterance.rate = isTamilTone ? 0.90 : 0.94;
        utterance.pitch = isTamilTone ? 1.38 : 1.40;
        utterance.volume = 1;

        utterance.onstart = () => {
          if (speechQueueIdRef.current !== queueId) return;
          setIsSpeaking(true);
          setSpeakingMsgIdx(msgIdx);
        };
        utterance.onend = () => {
          if (speechQueueIdRef.current !== queueId) return;
          if (chunkIdx + 1 < chunks.length) {
            speakChunkAt(chunkIdx + 1);
          } else {
            utteranceRef.current = null;
            setIsSpeaking(false);
            setSpeakingMsgIdx(null);
            scheduleVoiceRestart(360);
          }
        };
        utterance.onerror = () => {
          if (speechQueueIdRef.current !== queueId) return;
          utteranceRef.current = null;
          setIsSpeaking(false);
          setSpeakingMsgIdx(null);
          scheduleVoiceRestart(450);
        };

        utteranceRef.current = utterance;
        window.speechSynthesis.resume?.();
        window.speechSynthesis.speak(utterance);
      };

      speakChunkAt(0);
    } catch {
      setIsSpeaking(false);
      setSpeakingMsgIdx(null);
      scheduleVoiceRestart(450);
    }
  };

  // Primary: Gemini Live Fola voice via POST /api/ai/speak-fola (only falls back on real error + logs console.warn)
  const speakWithFola = async (rawText, msgIdx = null, langOverride = null) => {
    const cleaned = cleanTextForSpeech(rawText);
    if (!cleaned) {
      scheduleVoiceRestart(400);
      return;
    }

    stopSpeaking();
    if (voiceRestartTimerRef.current) clearTimeout(voiceRestartTimerRef.current);
    const queueId = speechQueueIdRef.current;

    const controller = new AbortController();
    ttsAbortRef.current = controller;
    const timeoutId = setTimeout(() => controller.abort(), 20000);

    try {
      const token = localStorage.getItem('edunexa_token');
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };
      const payload = JSON.stringify({
        text: cleaned,
        lang: langOverride || voiceLang,
      });

      let res = await fetch(`${API_BASE}/ai/speak-fola`, {
        method: 'POST',
        headers,
        body: payload,
        signal: controller.signal,
      });

      if (!res.ok && speechQueueIdRef.current === queueId) {
        const errBody = await res.text().catch(() => '');
        console.warn(
          `[Agent Bhai TTS] POST /api/ai/speak-fola returned HTTP ${res.status} (${errBody.slice(0, 160)}). Falling back to /api/ai/speak.`
        );
        res = await fetch(`${API_BASE}/ai/speak`, {
          method: 'POST',
          headers,
          body: payload,
          signal: controller.signal,
        });
      }

      clearTimeout(timeoutId);
      if (speechQueueIdRef.current !== queueId) return;

      if (!res.ok) {
        throw new Error(`TTS endpoint returned HTTP ${res.status}`);
      }

      const blob = await res.blob();
      if (speechQueueIdRef.current !== queueId) return;
      if (!blob || blob.size === 0) {
        throw new Error('Empty audio blob');
      }

      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      const audio = audioRef.current;
      if (audioBlobUrlRef.current) {
        URL.revokeObjectURL(audioBlobUrlRef.current);
      }
      const blobUrl = URL.createObjectURL(blob);
      audioBlobUrlRef.current = blobUrl;

      audio.src = blobUrl;
      audio.onplay = () => {
        if (speechQueueIdRef.current !== queueId) return;
        setIsSpeaking(true);
        setSpeakingMsgIdx(msgIdx);
      };
      audio.onended = () => {
        if (speechQueueIdRef.current !== queueId) return;
        if (audioBlobUrlRef.current === blobUrl) {
          URL.revokeObjectURL(blobUrl);
          audioBlobUrlRef.current = null;
        }
        setIsSpeaking(false);
        setSpeakingMsgIdx(null);
        scheduleVoiceRestart(360);
      };
      audio.onerror = (e) => {
        if (speechQueueIdRef.current !== queueId) return;
        console.warn('[Agent Bhai TTS] Audio element playback failed, falling back to browser TTS:', e);
        if (audioBlobUrlRef.current === blobUrl) {
          URL.revokeObjectURL(blobUrl);
          audioBlobUrlRef.current = null;
        }
        speakWithBrowserFallback(cleaned, msgIdx, queueId);
      };

      await audio.play();
    } catch (err) {
      clearTimeout(timeoutId);
      if (speechQueueIdRef.current !== queueId) return;
      console.warn(
        '[Agent Bhai TTS] POST /api/ai/speak-fola failed, falling back to browser speechSynthesis:',
        err?.message || err
      );
      speakWithBrowserFallback(cleaned, msgIdx, queueId);
    }
  };
  const speakText = speakWithFola;

  const stopListening = (manual = false) => {
    if (voiceRestartTimerRef.current) clearTimeout(voiceRestartTimerRef.current);
    if (voiceSubmitDebounceRef.current) clearTimeout(voiceSubmitDebounceRef.current);
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    manualStopVoiceRef.current = manual;
    try {
      recognitionRef.current?.stop?.();
    } catch {}
    recognitionRef.current = null;
    setIsListening(false);
    setLiveTranscript('');
  };

  const startVoiceInput = (fallbackLang = null) => {
    const SpeechRecognition =
      typeof window !== 'undefined' &&
      (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SpeechRecognition) {
      showVoiceNotice('Voice input is not supported in this browser. Try Chrome or Edge.');
      return false;
    }

    stopSpeaking();
    if (voiceSubmitDebounceRef.current) clearTimeout(voiceSubmitDebounceRef.current);
    if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
    manualStopVoiceRef.current = false;
    finalTranscriptRef.current = '';
    latestTranscriptRef.current = '';
    setLiveTranscript('');

    const recognition = new SpeechRecognition();
    const targetLang = fallbackLang || voiceLang;
    recognition.lang = targetLang;
    recognition.interimResults = true;
    recognition.continuous = true;
    baseInputRef.current = voiceSessionActiveRef.current ? '' : input ? `${input.trim()} ` : '';

    const flushAndSubmitCaptured = () => {
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
      const bestTranscript = (finalTranscriptRef.current || latestTranscriptRef.current || '').trim();
      const captured = `${baseInputRef.current}${bestTranscript}`.trim();
      finalTranscriptRef.current = '';
      latestTranscriptRef.current = '';
      setLiveTranscript('');

      manualStopVoiceRef.current = true;
      try {
        recognitionRef.current?.stop?.();
      } catch {}
      recognitionRef.current = null;
      setIsListening(false);

      if (captured) {
        submitMessageRef.current?.(captured, { fromVoice: true });
      } else if (
        voiceSessionActiveRef.current &&
        !voiceMutedRef.current &&
        !sendingRef.current
      ) {
        scheduleVoiceRestart(450);
      }
    };

    recognition.onstart = () => {
      setIsListening(true);
    };
    recognition.onresult = (event) => {
      let interimTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const piece = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) {
          finalTranscriptRef.current = `${finalTranscriptRef.current} ${piece}`
            .replace(/\s+/g, ' ')
            .trim();
        } else {
          interimTranscript += piece;
        }
      }
      const fullLive = `${finalTranscriptRef.current} ${interimTranscript}`
        .replace(/\s+/g, ' ')
        .trim();
      latestTranscriptRef.current = fullLive;
      setLiveTranscript(fullLive);
      if (!voiceSessionActiveRef.current) {
        const combined = `${baseInputRef.current}${fullLive}`.trimStart();
        setInput(combined);
      }

      // Reset 2.2s silence auto-submit timer on every speech chunk so phone numbers & Tamil phrases never cut off mid-sentence
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      if (fullLive) {
        silenceTimerRef.current = setTimeout(() => {
          flushAndSubmitCaptured();
        }, 2200);
      }
    };
    recognition.onerror = (event) => {
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      if (event?.error === 'language-not-supported' && !fallbackLang) {
        recognitionRef.current = null;
        startVoiceInput(voiceLang === 'ta-IN' ? 'ta-LK' : 'en-US');
        return;
      }
      setIsListening(false);
      setLiveTranscript('');
      recognitionRef.current = null;
      if (event?.error === 'not-allowed' || event?.error === 'service-not-allowed') {
        voiceSessionActiveRef.current = false;
        setIsVoiceSessionActive(false);
        showVoiceNotice('Microphone permission denied. Please allow mic access.');
      } else if (event?.error === 'no-speech' && voiceSessionActiveRef.current && !voiceMutedRef.current) {
        scheduleVoiceRestart(450);
      } else if (event?.error && event.error !== 'no-speech' && event.error !== 'aborted') {
        showVoiceNotice('Could not capture voice. Please try again.');
      }
    };
    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;

      if (manualStopVoiceRef.current) {
        setLiveTranscript('');
        finalTranscriptRef.current = '';
        latestTranscriptRef.current = '';
        return;
      }

      // If browser ended continuous recognition early (common on mobile), submit captured speech after a brief 400ms flush
      if (silenceTimerRef.current) clearTimeout(silenceTimerRef.current);
      if (voiceSubmitDebounceRef.current) clearTimeout(voiceSubmitDebounceRef.current);
      voiceSubmitDebounceRef.current = setTimeout(() => {
        voiceSubmitDebounceRef.current = null;
        const bestTranscript = (finalTranscriptRef.current || latestTranscriptRef.current || '').trim();
        const captured = `${baseInputRef.current}${bestTranscript}`.trim();
        finalTranscriptRef.current = '';
        latestTranscriptRef.current = '';
        setLiveTranscript('');

        if (captured) {
          submitMessageRef.current?.(captured, { fromVoice: true });
        } else if (
          voiceSessionActiveRef.current &&
          !voiceMutedRef.current &&
          !sendingRef.current
        ) {
          scheduleVoiceRestart(450);
        }
      }, 450);
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      return true;
    } catch {
      setIsListening(false);
      setLiveTranscript('');
      recognitionRef.current = null;
      showVoiceNotice('Could not start microphone.');
      return false;
    }
  };
  startVoiceInputRef.current = startVoiceInput;

  const startVoiceSession = () => {
    const SpeechRecognition =
      typeof window !== 'undefined' &&
      (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SpeechRecognition) {
      showVoiceNotice('Live Voice Mode is not supported in this browser. Try Chrome or Edge.');
      return;
    }
    voiceSessionActiveRef.current = true;
    voiceMutedRef.current = false;
    voiceSessionStartRef.current = Date.now();
    voiceSessionTurnsRef.current = [];
    setIsVoiceSessionActive(true);
    setIsVoiceMuted(false);
    setLastVoiceCaption('');
    startVoiceInput();
  };

  const endVoiceSession = () => {
    const wasActive = voiceSessionActiveRef.current;
    voiceSessionActiveRef.current = false;
    voiceMutedRef.current = false;
    setIsVoiceSessionActive(false);
    setIsVoiceMuted(false);
    stopSpeaking();
    stopListening(true);

    if (wasActive && voiceSessionTurnsRef.current.length > 0) {
      const elapsedMs = Date.now() - (voiceSessionStartRef.current || Date.now());
      const turns = [...voiceSessionTurnsRef.current];
      const highlights = buildVoiceSummaryHighlights(turns);
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: 'Voice session ended.',
          timestamp: Date.now(),
          voiceSessionSummary: {
            durationLabel: formatSessionDuration(elapsedMs),
            turnCount: turns.length,
            highlights,
          },
        },
      ]);
    }
    voiceSessionTurnsRef.current = [];
    voiceSessionStartRef.current = null;
    setLastVoiceCaption('');
  };

  const toggleVoiceMute = () => {
    if (voiceMutedRef.current) {
      voiceMutedRef.current = false;
      setIsVoiceMuted(false);
      if (!isSpeaking && !sendingRef.current) {
        startVoiceInput();
      }
    } else {
      voiceMutedRef.current = true;
      setIsVoiceMuted(true);
      stopListening(true);
    }
  };

  const toggleVoiceInput = () => {
    if (isVoiceSessionActive) {
      endVoiceSession();
    } else {
      startVoiceSession();
    }
  };

  const handleCloseWidget = () => {
    setLiveGeminiOpen(false);
    if (voiceSessionActiveRef.current) {
      endVoiceSession();
    } else {
      stopSpeaking();
      stopListening(true);
    }
    setOpen(false);
  };

  const triggerCelebrate = () => {
    if (celebrateTimerRef.current) clearTimeout(celebrateTimerRef.current);
    setMascotState('celebrating');
    celebrateTimerRef.current = setTimeout(() => {
      setMascotState('idle');
    }, 1800);
  };

  const triggerSendSwoosh = () => {
    setSendSwoosh(true);
    setTimeout(() => setSendSwoosh(false), 500);
  };

  const setCardAction = (key, state) => {
    setActionStates((prev) => ({ ...prev, [key]: state }));
  };

  const handleCopyText = (text, idx) => {
    if (!text) return;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1500);
  };

  const handleInlineConnectLink = async (e) => {
    e.preventDefault();
    setLinkError('');
    if (!linkIdentifier.trim() || !linkPassword) {
      setLinkError('Enter your EduNexa Connect email/phone and password.');
      return;
    }
    setLinkSubmitting(true);
    try {
      const res = await apiRequest('/ai/admin/connect-link', {
        method: 'POST',
        body: JSON.stringify({
          identifier: linkIdentifier.trim(),
          password: linkPassword,
        }),
      });
      if (res?.success) {
        setIsConnectLinked(true);
        setConnectLinkChecked(true);
        setShowInlineLinkForm(false);
        setLinkPromptDismissed(true);
        setLinkPassword('');
        window.dispatchEvent(
          new CustomEvent('edunexa:connect-link-changed', { detail: { linked: true } })
        );
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: `EduNexa Connect account **${res.data?.name || linkIdentifier.trim()}** is now linked! You can toggle AI Auto-Reply anytime from **Connect Auto-Pilot** in the sidebar.`,
            timestamp: Date.now(),
          },
        ]);
        triggerCelebrate();
      }
    } catch (err) {
      setLinkError(err?.message || 'Could not verify Connect credentials.');
    } finally {
      setLinkSubmitting(false);
    }
  };

  // Guided SMS Send execution (reuses POST /api/sms/bulk)
  const executeGuidedSmsSend = async (actionKey, messageText, shouldSpeak = true) => {
    const cleanMsg = String(messageText || '').trim();
    if (!cleanMsg) return;
    triggerSendSwoosh();
    setMascotState('thinking');
    setCardAction(actionKey, { stage: 'loading' });
    try {
      const res = await apiRequest('/sms/bulk', {
        method: 'POST',
        body: JSON.stringify({
          audience: 'ALL_ACTIVE',
          message: cleanMsg,
        }),
      });
      const sentCount = res?.data?.sent ?? res?.data?.total ?? 0;
      setCardAction(actionKey, {
        stage: 'done',
        text: `SMS Sent! ✅ (${sentCount} ${sentCount === 1 ? 'student' : 'students'})`,
      });
      setSmsDraftFlow('idle');
      setPendingSmsMessage('');
      setPendingSmsKey(null);
      triggerCelebrate();
      recordVoiceTurn('Confirm SMS', 'Done! SMS anuppitten!', `SMS sent to ${sentCount} students`);
      if (shouldSpeak || autoSpeak) {
        speakText('Done! SMS anuppitten!');
      }
    } catch (err) {
      setMascotState('idle');
      setCardAction(actionKey, {
        stage: 'error',
        text: err?.message || 'Failed to send SMS.',
      });
      if (shouldSpeak || autoSpeak) {
        speakText('Sorry, SMS send aagala. Please try again.');
      }
    }
  };

  const cancelGuidedSms = (actionKey = pendingSmsKey, shouldSpeak = true) => {
    if (actionKey) {
      setCardAction(actionKey, { stage: 'cancelled' });
    }
    setSmsDraftFlow('idle');
    setPendingSmsMessage('');
    setPendingSmsKey(null);
    if (shouldSpeak || autoSpeak) {
      speakText('Okay, SMS cancelled!');
    }
  };

  // Unified Command Pipeline for BOTH typed messages and voice transcripts
  const submitMessage = async (promptText, options = {}) => {
    const { fromVoice = false } = options;
    const text = String(promptText ?? input).trim();
    if (!text || sending) return;

    stopListening(true);
    stopSpeaking();

    const shouldSpeak = fromVoice || autoSpeak || voiceSessionActiveRef.current;

    // 0. Natural End Voice Session command ("stop voice", "bye", "pothum", "mudichidalaam", "end call")
    if (voiceSessionActiveRef.current && isEndVoiceCommand(text)) {
      setInput('');
      endVoiceSession();
      return;
    }

    // 1. Detect fuzzy Tamil / English language switch commands
    const langSwitch = detectLanguageSwitchCommand(text);
    if (langSwitch) {
      updateVoiceLang(langSwitch.lang);
      if (langSwitch.isPureCommand) {
        setLinkPromptDismissed(true);
        setShowInlineLinkForm(false);
        setInput('');
        const nextIdx = messages.length + 1;
        setMessages((prev) => [
          ...prev,
          { role: 'user', text, timestamp: Date.now() },
          { role: 'assistant', text: langSwitch.confirmText, timestamp: Date.now() },
        ]);
        recordVoiceTurn(
          text,
          langSwitch.confirmText,
          langSwitch.lang === 'ta-IN' ? 'Switched language to Tamil' : 'Switched language to English'
        );
        triggerCelebrate();
        speakText(langSwitch.confirmText, nextIdx, langSwitch.lang);
        return;
      }
    }

    // 2. Guided SMS Send Flow state machine ('idle' -> 'awaiting_message' -> 'awaiting_confirm')
    if (smsDraftFlow === 'awaiting_message') {
      setLinkPromptDismissed(true);
      setShowInlineLinkForm(false);
      setInput('');
      if (isCancelCommand(text)) {
        setSmsDraftFlow('idle');
        setPendingSmsMessage('');
        setPendingSmsKey(null);
        const cancelReply = 'Okay, SMS cancelled!';
        const nextIdx = messages.length + 1;
        setMessages((prev) => [
          ...prev,
          { role: 'user', text, timestamp: Date.now() },
          { role: 'assistant', text: cancelReply, timestamp: Date.now() },
        ]);
        recordVoiceTurn(text, cancelReply, 'SMS draft cancelled');
        if (shouldSpeak) speakText(cancelReply, nextIdx);
        return;
      }

      const nextIdx = messages.length + 1;
      const gKey = `guided-sms-${nextIdx}`;
      const confirmPrompt =
        "Indha message-ai anuppattumaa? Confirm panna 'Send SMS' click pannunga!";
      setPendingSmsMessage(text);
      setPendingSmsKey(gKey);
      setSmsDraftFlow('awaiting_confirm');
      setMessages((prev) => [
        ...prev,
        { role: 'user', text, timestamp: Date.now() },
        {
          role: 'assistant',
          text: confirmPrompt,
          timestamp: Date.now(),
          guidedSmsConfirm: { message: text, actionKey: gKey },
        },
      ]);
      recordVoiceTurn(text, confirmPrompt, 'SMS drafted for confirmation');
      if (shouldSpeak) speakText(confirmPrompt, nextIdx);
      return;
    }

    if (smsDraftFlow === 'awaiting_confirm' && pendingSmsMessage) {
      if (isConfirmCommand(text)) {
        setInput('');
        setMessages((prev) => [...prev, { role: 'user', text, timestamp: Date.now() }]);
        executeGuidedSmsSend(pendingSmsKey, pendingSmsMessage, shouldSpeak);
        return;
      }
      if (isCancelCommand(text)) {
        setInput('');
        const cancelReply = 'Okay, SMS cancelled!';
        const nextIdx = messages.length + 1;
        setMessages((prev) => [
          ...prev,
          { role: 'user', text, timestamp: Date.now() },
          { role: 'assistant', text: cancelReply, timestamp: Date.now() },
        ]);
        recordVoiceTurn(text, cancelReply, 'SMS draft cancelled');
        cancelGuidedSms(pendingSmsKey, false);
        if (shouldSpeak) speakText(cancelReply, nextIdx);
        return;
      }
      // If user asks a totally new question while in confirm state, exit guided flow cleanly
      setSmsDraftFlow('idle');
      setPendingSmsMessage('');
      setPendingSmsKey(null);
    }

    if (smsDraftFlow === 'idle' && isGuidedSmsTrigger(text)) {
      setLinkPromptDismissed(true);
      setShowInlineLinkForm(false);
      setInput('');
      setSmsDraftFlow('awaiting_message');
      const askPrompt = voiceSessionActiveRef.current
        ? 'Enna SMS anuppanum? Sollunga!'
        : 'Enna SMS anuppanum? Keela text box-la type pannunga!';
      const nextIdx = messages.length + 1;
      setMessages((prev) => [
        ...prev,
        { role: 'user', text, timestamp: Date.now() },
        { role: 'assistant', text: askPrompt, timestamp: Date.now() },
      ]);
      recordVoiceTurn(text, askPrompt, 'Started guided SMS flow');
      setTimeout(() => inputRef.current?.focus?.(), 60);
      if (shouldSpeak) speakText(askPrompt, nextIdx);
      return;
    }

    // 3. Standard Backend AI Operations Agent request
    setLinkPromptDismissed(true);
    setShowInlineLinkForm(false);
    setInput('');
    triggerSendSwoosh();
    setMascotState('sending');

    const historyForApi = messages.slice(-6).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setMessages((prev) => [...prev, { role: 'user', text, timestamp: Date.now() }]);
    setSending(true);
    setTimeout(() => setMascotState('thinking'), 260);

    try {
      const res = await apiRequest('/ai/admin/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: text,
          history: historyForApi,
        }),
      });

      if (res?.success && res.data) {
        if (res.data.usage) {
          setUsage(res.data.usage);
          const totalAvail =
            res.data.usage.totalAvailable ??
            (res.data.usage.remaining || 0) + (res.data.usage.bonusCredits || 0);
          setLimitReached(totalAvail <= 0);
          window.dispatchEvent(
            new CustomEvent('edunexa:ai-usage-updated', { detail: res.data.usage })
          );
        }
        const nextReplyIdx = messages.length + 1;
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: res.data.reply,
            timestamp: Date.now(),
            smsDraft: res.data.smsDraft || null,
            connectStudents: res.data.connectStudents || null,
            todayClasses: res.data.todayClasses || null,
            pendingFees: res.data.pendingFees || null,
            attendanceSummary: res.data.attendanceSummary || null,
            pendingLeads: res.data.pendingLeads || null,
          },
        ]);
        const actionTag = res.data.pendingFees
          ? 'Pending fees checked'
          : res.data.todayClasses
          ? "Today's classes listed"
          : res.data.attendanceSummary
          ? 'Attendance summary checked'
          : res.data.connectStudents
          ? 'Connect students searched'
          : res.data.smsDraft
          ? 'SMS drafted'
          : '';
        recordVoiceTurn(text, res.data.reply, actionTag);
        triggerCelebrate();
        if (shouldSpeak && res.data.reply) {
          speakText(res.data.reply, nextReplyIdx);
        } else if (voiceSessionActiveRef.current) {
          scheduleVoiceRestart(400);
        }
      }
    } catch (err) {
      setMascotState('idle');
      if (err?.status === 429 || err?.data?.limitReached) {
        setLimitReached(true);
        if (err?.data) {
          setUsage({
            used: err.data.used ?? usage.limit,
            limit: err.data.limit ?? usage.limit,
            remaining: 0,
          });
        }
      } else {
        const errText = err?.message || 'Sorry, I could not process that request right now.';
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: errText,
            timestamp: Date.now(),
            isError: true,
          },
        ]);
      }
    } finally {
      setSending(false);
    }
  };

  // Keep latest submitMessage ref synced for SpeechRecognition.onend
  submitMessageRef.current = submitMessage;
  const sendMessage = (promptText) => submitMessage(promptText, { fromVoice: false });

  // 1. Direct SMS Broadcast Send (reuses POST /api/sms/bulk — logs to Recent SMS History)
  const executeDirectSmsSend = async (actionKey, smsDraft) => {
    triggerSendSwoosh();
    setMascotState('thinking');
    setCardAction(actionKey, { stage: 'loading' });
    try {
      const res = await apiRequest('/sms/bulk', {
        method: 'POST',
        body: JSON.stringify({
          audience: smsDraft.audience || 'ALL_ACTIVE',
          batchId: smsDraft.batchId || undefined,
          manualNumbers: smsDraft.manualNumbers || undefined,
          message: smsDraft.rawBody || smsDraft.smsText,
        }),
      });
      const sentCount = res?.data?.sent ?? res?.data?.total ?? smsDraft.recipientCount ?? 0;
      const totalCredits = (smsDraft.credits || 1) * (sentCount || 1);
      setCardAction(actionKey, {
        stage: 'done',
        text: `Sent to ${sentCount} ${sentCount === 1 ? 'student' : 'students'}! (${totalCredits} ${
          totalCredits === 1 ? 'credit' : 'credits'
        })`,
      });
      triggerCelebrate();
    } catch (err) {
      setMascotState('idle');
      setCardAction(actionKey, {
        stage: 'error',
        text: err?.message || 'Failed to send SMS.',
      });
    }
  };

  // 2. Direct Class Push Notification
  const executeNotifyClass = async (actionKey, cls) => {
    setMascotState('thinking');
    setCardAction(actionKey, { stage: 'loading' });
    try {
      const res = await apiRequest('/ai/admin/actions/notify-class', {
        method: 'POST',
        body: JSON.stringify({
          classId: cls.classId,
          subject: cls.subject || cls.className,
          startTime: cls.startTime,
        }),
      });
      const count = res?.data?.notifiedStudents ?? 0;
      setCardAction(actionKey, {
        stage: 'done',
        text: `Notified ${count} ${count === 1 ? 'student' : 'students'}!`,
      });
      triggerCelebrate();
    } catch (err) {
      setMascotState('idle');
      setCardAction(actionKey, {
        stage: 'error',
        text: err?.message || 'Failed to notify class.',
      });
    }
  };

  // 3. Direct Unpaid Fee Reminders (targets exact unpaidStudentIds even without invoice rows)
  const executeFeeReminders = async (actionKey, pendingFees) => {
    triggerSendSwoosh();
    setMascotState('thinking');
    setCardAction(actionKey, { stage: 'loading' });
    try {
      const res = await apiRequest('/ai/admin/actions/send-fee-reminders', {
        method: 'POST',
        body: JSON.stringify({
          month: pendingFees?.month || undefined,
          studentIds: pendingFees?.unpaidStudentIds || [],
        }),
      });
      const sentCount = res?.data?.sent ?? res?.data?.total ?? 0;
      setCardAction(actionKey, {
        stage: 'done',
        text: `Sent to ${sentCount} ${sentCount === 1 ? 'student' : 'students'}!`,
      });
      triggerCelebrate();
    } catch (err) {
      setMascotState('idle');
      setCardAction(actionKey, {
        stage: 'error',
        text: err?.message || 'Failed to send fee reminders.',
      });
    }
  };

  // 6. Direct 24h Pending Lead Follow-Up SMS
  const executeFollowUpLead = async (actionKey, lead) => {
    triggerSendSwoosh();
    setMascotState('thinking');
    setCardAction(actionKey, { stage: 'loading' });
    try {
      await apiRequest('/ai/admin/actions/followup-lead', {
        method: 'POST',
        body: JSON.stringify({ studentId: lead.studentId }),
      });
      setCardAction(actionKey, { stage: 'done', text: 'Sent!' });
      triggerCelebrate();
    } catch (err) {
      setMascotState('idle');
      setCardAction(actionKey, {
        stage: 'error',
        text: err?.message || 'Follow-up failed',
      });
    }
  };

  // 4. Direct Alert Absent Students (SMS + Push)
  const executeAlertAbsent = async (actionKey, date) => {
    triggerSendSwoosh();
    setMascotState('thinking');
    setCardAction(actionKey, { stage: 'loading' });
    try {
      const res = await apiRequest('/ai/admin/actions/alert-absent', {
        method: 'POST',
        body: JSON.stringify({ date }),
      });
      const total = res?.data?.total ?? 0;
      setCardAction(actionKey, {
        stage: 'done',
        text: `Alerted ${total} absent ${total === 1 ? 'student' : 'students'}!`,
      });
      triggerCelebrate();
    } catch (err) {
      setMascotState('idle');
      setCardAction(actionKey, {
        stage: 'error',
        text: err?.message || 'Failed to alert absent students.',
      });
    }
  };

  // 5. Direct Connect Student Invite (with editable inline message box + optional SMS)
  const buildDefaultInviteMessage = (st) => {
    const subj =
      Array.isArray(st.subjectsList) && st.subjectsList.length > 0
        ? st.subjectsList[0]
        : st.subject || 'your';
    const dist = st.district || 'Sri Lanka';
    const instName = institute?.name || 'our institute';
    return `Assalamu Alaikum / Hello ${st.name}, we saw you're looking for ${subj} classes in ${dist}. Join ${instName} on EduNexa Connect!`;
  };

  const openInviteComposer = (actionKey, student) => {
    setCardAction(actionKey, {
      stage: 'composing',
      draft: buildDefaultInviteMessage(student),
      sendSms: false,
      error: '',
    });
  };

  const executeInviteConnectStudent = async (actionKey, student, messageText, sendSms = false) => {
    const cleanMsg = String(messageText || '').trim();
    if (!cleanMsg) {
      setCardAction(actionKey, {
        stage: 'composing',
        draft: messageText || '',
        sendSms,
        error: 'Please enter an invite message.',
      });
      return;
    }
    setMascotState('thinking');
    setCardAction(actionKey, { stage: 'loading', draft: cleanMsg, sendSms });
    try {
      await apiRequest('/ai/admin/connect-invite', {
        method: 'POST',
        body: JSON.stringify({
          connectStudentId: student.id,
          message: cleanMsg,
          sendSms: Boolean(sendSms),
        }),
      });
      setCardAction(actionKey, { stage: 'done', text: 'Invited ✓' });
      triggerCelebrate();
    } catch (err) {
      setMascotState('idle');
      setCardAction(actionKey, {
        stage: 'composing',
        draft: cleanMsg,
        sendSms,
        error: err?.message || 'Invite failed',
      });
    }
  };

  const upgradeWaUrl = `https://wa.me/94768700546?text=${encodeURIComponent(
    `Hi EduNexa team! I would like to upgrade "${institute?.name || 'my institute'}" to EduNexa AI Pro for higher daily AI limits.`
  )}`;

  const showWelcomeHero = messages.length === 1 && !sending;

  return (
    <>
      {/* Floating Circular Agent Bhai Launcher (Deep Navy + Ambient Purple/Amber Glow Ring) */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open Agent Bhai AI Assistant"
          className="group fixed bottom-5 right-5 z-40 w-15 h-15 rounded-full bg-[#0B132B] hover:bg-[#142042] shadow-[0_8px_28px_rgba(124,58,237,0.38)] ring-2 ring-[#F59E0B]/80 ring-offset-2 ring-offset-[#F8F7F4] flex items-center justify-center transition-transform duration-200 hover:scale-105 active:scale-95 cursor-pointer"
        >
          <span className="absolute inset-0 rounded-full bg-[#A78BFA]/20 animate-ping opacity-40 pointer-events-none" />
          <AgentBhaiMascot state="idle" isSpeaking={isSpeaking} size="md" />
        </button>
      )}

      {/* Slide-Up Chat Drawer */}
      {open && (
        <div
          className={`fixed inset-x-4 bottom-3 sm:inset-x-auto sm:right-5 sm:bottom-5 z-50 w-[calc(100vw-2rem)] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)] transition-all duration-200 ${
            expanded
              ? 'sm:w-[620px] h-[760px] max-h-[90vh]'
              : 'sm:w-[480px] h-[640px] max-h-[85vh]'
          }`}
        >
          {/* Deep-Navy Header (#0B1221) with Animated 2px Purple-Gold Shimmer Bottom Border */}
          <div className="shrink-0 relative bg-gradient-to-r from-[#0B1221] via-[#111936] to-[#0B1221] text-white px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[#A78BFA]/20 border border-[#A78BFA]/50 shadow-[0_0_12px_rgba(167,139,250,0.35)] flex items-center justify-center shrink-0">
                <AgentBhaiMascot state={mascotState} isSpeaking={isSpeaking} size="sm" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold text-white truncate leading-tight">
                  EduNexa Agent Bhai
                </h3>
                <p className="text-[11px] text-slate-300 truncate">
                  {isSpeaking ? 'Speaking...' : 'AI Operations Agent'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F59E0B]/20 border border-[#F59E0B]/50 text-[#FCD34D] text-[10px] font-bold whitespace-nowrap">
                <Flame className="w-3 h-3 text-[#F59E0B]" />
                {usage.remaining}/{usage.limit} left today
                {Number(usage.bonusCredits || 0) > 0 && ` • +${usage.bonusCredits}`}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (autoSpeak) {
                    stopSpeaking();
                    setAutoSpeak(false);
                  } else {
                    setAutoSpeak(true);
                  }
                }}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  autoSpeak
                    ? 'bg-[#A78BFA]/25 text-[#FCD34D] hover:bg-[#A78BFA]/35'
                    : 'text-slate-400 hover:text-white hover:bg-white/10'
                }`}
                aria-label={autoSpeak ? 'Mute auto-speak' : 'Enable auto-speak'}
                title={autoSpeak ? 'Auto-Speak ON (click to mute)' : 'Auto-Speak OFF'}
              >
                {autoSpeak ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="hidden sm:inline-flex p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label={expanded ? 'Compact view' : 'Expand view'}
                title={expanded ? 'Compact view' : 'Expand view'}
              >
                {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={handleCloseWidget}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="Close EduNexa Agent Bhai"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {/* 2px Animated Purple-Gold Shimmer Border */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bhai-shimmer-bar"
            />
          </div>

          {/* REAL-TIME GEMINI LIVE VOICE MODE OVERLAY (gemini-live-1 + Fola) */}
          {liveGeminiOpen ? (
            <GeminiLiveVoiceOverlay
              onClose={() => setLiveGeminiOpen(false)}
              onSessionSummary={(summary) => {
                setMessages((prev) => [
                  ...prev,
                  {
                    role: 'assistant',
                    text: 'Gemini Live voice session ended.',
                    timestamp: Date.now(),
                    voiceSessionSummary: summary,
                  },
                ]);
              }}
            />
          ) : isVoiceSessionActive ? (
            <div className="flex-1 flex flex-col justify-between bhai-aurora-bg overflow-hidden">
              <div className="flex-1 flex flex-col items-center justify-center px-5 py-6 text-center space-y-4 overflow-y-auto">
                {/* Generously Padded Mascot Aura (Zero Clipped Rings, Pure Violet/Indigo/Gold) */}
                <div className="relative py-5 px-5 flex items-center justify-center bhai-hero-levitate">
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute w-40 h-40 rounded-full blur-2xl transition-all duration-500 ${
                      isListening
                        ? 'bg-gradient-to-tr from-[#7C3AED]/45 via-[#6366F1]/35 to-[#FFD978]/45 scale-110'
                        : isSpeaking
                        ? 'bg-gradient-to-tr from-[#A855F7]/45 via-[#7C3AED]/35 to-[#FFD978]/45 bhai-halo-breathe'
                        : 'bg-gradient-to-tr from-[#7C3AED]/25 via-[#6366F1]/20 to-[#FFD978]/25'
                    }`}
                  />
                  <div className="relative z-10">
                    <AgentBhaiMascot
                      state={sending ? 'thinking' : mascotState}
                      isSpeaking={isSpeaking}
                      size="hero"
                    />
                  </div>
                </div>

                {/* Animated Voice Equalizer Pill Bars */}
                <VoiceEqualizerBars active={isListening || isSpeaking} />

                {/* Clean Status & Live Transcript Caption */}
                <div className="space-y-1.5 max-w-xs mx-auto">
                  <p className="text-xs font-bold tracking-wide text-[#6D28D9]">
                    {isVoiceMuted
                      ? 'Voice paused'
                      : isListening
                      ? 'Listening...'
                      : sending
                      ? 'Thinking...'
                      : isSpeaking
                      ? 'Agent Bhai is speaking...'
                      : 'Ready — speak anytime'}
                  </p>
                  {liveTranscript ? (
                    <p className="text-xs font-medium text-slate-700 bg-white/80 backdrop-blur-md border border-purple-100 rounded-xl px-3 py-1.5 shadow-2xs line-clamp-2">
                      &ldquo;{liveTranscript}&rdquo;
                    </p>
                  ) : lastVoiceCaption ? (
                    <p className="text-[11px] text-slate-500 leading-relaxed line-clamp-3">
                      {lastVoiceCaption}
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      Say &ldquo;Bye&rdquo; or &ldquo;Pothum&rdquo; anytime to finish
                    </p>
                  )}
                </div>

                {/* Inline SMS Confirmation Card inside Voice Mode when awaiting_confirm */}
                {smsDraftFlow === 'awaiting_confirm' && pendingSmsMessage && pendingSmsKey && (() => {
                  const gState = actionStates[pendingSmsKey] || { stage: 'idle' };
                  return (
                    <div className="w-full max-w-sm rounded-2xl bg-white/95 backdrop-blur-md border border-purple-200 shadow-sm p-3.5 text-left space-y-2.5">
                      <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        <span className="inline-flex items-center gap-1 text-[#6D28D9]">
                          <Send className="w-3 h-3" />
                          Confirm SMS
                        </span>
                        <span>Say &ldquo;Yes&rdquo; or tap</span>
                      </div>
                      <p className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-xs text-slate-900 whitespace-pre-wrap">
                        {pendingSmsMessage}
                      </p>
                      {gState.stage === 'loading' ? (
                        <div className="w-full py-2 rounded-xl bg-emerald-500/85 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Sending...</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              executeGuidedSmsSend(pendingSmsKey, pendingSmsMessage, true)
                            }
                            className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Send SMS</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => cancelGuidedSms(pendingSmsKey, true)}
                            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Bottom Controls Dock: Always-Accessible Floating Glass Input + Mute/Resume & End */}
              <div className="shrink-0 px-3.5 py-3 bg-white/90 backdrop-blur-md border-t border-purple-100/80 space-y-2.5">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!input.trim() || sending || limitReached) return;
                    submitMessage(input, { fromVoice: true });
                  }}
                >
                  <div
                    className={`flex items-center gap-1.5 p-1.5 rounded-2xl border backdrop-blur-md transition-all duration-200 focus-within:bg-white focus-within:border-[#7C3AED]/60 focus-within:ring-2 focus-within:ring-[#7C3AED]/20 ${
                      smsDraftFlow === 'awaiting_message'
                        ? 'bg-amber-50/80 border-amber-300 ring-2 ring-amber-200/70'
                        : 'bg-white/95 border-purple-200/70 shadow-2xs'
                    }`}
                  >
                    <input
                      ref={inputRef}
                      type="text"
                      value={input}
                      disabled={sending || limitReached}
                      onChange={(e) => setInput(e.target.value)}
                      placeholder={
                        limitReached
                          ? 'Daily AI limit reached'
                          : smsDraftFlow === 'awaiting_message'
                          ? 'Type the SMS message to send...'
                          : smsDraftFlow === 'awaiting_confirm'
                          ? 'Type or say "Yes" / "Cancel"...'
                          : 'Type a message or keep speaking...'
                      }
                      className="flex-1 min-w-0 px-2.5 py-1.5 bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:opacity-60"
                    />
                    <button
                      type="submit"
                      disabled={sending || limitReached || !input.trim()}
                      className={`p-2 rounded-xl shrink-0 transition-all duration-200 cursor-pointer disabled:cursor-not-allowed ${
                        input.trim() && !sending && !limitReached
                          ? 'bg-gradient-to-r from-[#FFD978] via-amber-400 to-amber-500 text-[#0B1221] shadow-[0_4px_14px_rgba(245,158,11,0.35)] hover:scale-105 active:scale-95'
                          : 'bg-slate-200 text-slate-400 opacity-70'
                      }`}
                      aria-label="Send message"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                </form>

                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={toggleVoiceMute}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer ${
                      isVoiceMuted
                        ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                        : 'bg-gradient-to-r from-[#7C3AED] to-[#6366F1] text-white shadow-[0_6px_18px_rgba(124,58,237,0.35)] hover:brightness-105'
                    }`}
                  >
                    {isVoiceMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                    <span>{isVoiceMuted ? 'Resume' : 'Mute'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={endVoiceSession}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#0B1221] hover:bg-slate-800 text-white text-xs font-bold shadow-sm border border-[#FFD978]/40 transition-all cursor-pointer"
                  >
                    <PhoneOff className="w-3.5 h-3.5 text-[#FFD978]" />
                    <span>End</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
          {/* Chat Feed with Subtle Cosmic Aurora Mesh Gradient (Full Vertical Space in Normal Chat Mode) */}
          <div
            ref={scrollRef}
            className="flex-1 min-h-[290px] overflow-y-auto overscroll-contain p-3.5 space-y-3 bhai-aurora-bg"
          >

            {messages.map((msg, idx) => {
              const smsKey = `sms-${idx}`;
              const smsState = actionStates[smsKey] || { stage: 'idle' };
              const feesKey = `fees-${idx}`;
              const feesState = actionStates[feesKey] || { stage: 'idle' };
              const absentKey = `absent-${idx}`;
              const absentState = actionStates[absentKey] || { stage: 'idle' };

              return (
                <div
                  key={idx}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  } space-y-2 bhai-msg-in`}
                >
                  {msg.voiceSessionSummary ? (
                    <div className="w-full rounded-2xl bg-white/95 backdrop-blur-md border border-purple-200/90 shadow-xs p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#6D28D9]">
                          <Sparkles className="w-3.5 h-3.5 text-[#F59E0B]" />
                          Voice Session Summary
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 bg-purple-50 border border-purple-100 px-2 py-0.5 rounded-full">
                          <Clock className="w-3 h-3 text-[#7C3AED]" />
                          {msg.voiceSessionSummary.durationLabel} · {msg.voiceSessionSummary.turnCount}{' '}
                          {msg.voiceSessionSummary.turnCount === 1 ? 'turn' : 'turns'}
                        </span>
                      </div>
                      {msg.voiceSessionSummary.highlights?.length > 0 && (
                        <ul className="space-y-1 text-[11px] text-slate-700">
                          {msg.voiceSessionSummary.highlights.map((h, hIdx) => (
                            <li key={hIdx} className="flex items-start gap-1.5 leading-snug">
                              <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#7C3AED] shrink-0" />
                              <span>{h}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ) : msg.role === 'user' ? (
                    <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-gradient-to-r from-[#0B1221] to-indigo-950 text-white px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap shadow-sm border border-indigo-900/40">
                      {msg.text}
                    </div>
                  ) : (
                    <div className="flex items-start gap-2 max-w-[95%] w-full">
                      <div className="w-8 h-8 rounded-full bg-[#EDE9FE] border border-[#C4B5FD] shadow-xs flex items-center justify-center shrink-0 mt-0.5 overflow-hidden">
                        <AgentBhaiMascot
                          state={idx === messages.length - 1 ? mascotState : 'idle'}
                          isSpeaking={isSpeaking && speakingMsgIdx === idx}
                          size="sm"
                        />
                      </div>
                      <div className="flex-1 min-w-0 space-y-2">
                        <div
                          className={`rounded-2xl rounded-tl-sm px-3.5 py-2.5 text-xs leading-relaxed ${
                            msg.isError
                              ? 'bg-rose-50/90 backdrop-blur-sm text-rose-700 border border-rose-200'
                              : 'bg-white/85 backdrop-blur-md text-slate-800 border border-purple-100 shadow-sm'
                          }`}
                        >
                          <div>
                            {msg.isWelcome &&
                            connectActivity.linked &&
                            (connectActivity.autoRepliedToday > 0 ||
                              connectActivity.needsAdminReply > 0) ? (
                              <div className="space-y-2">
                                <p>
                                  Welcome! Since you were away, I auto-replied to{' '}
                                  <strong>{connectActivity.autoRepliedToday}</strong> student{' '}
                                  {connectActivity.autoRepliedToday === 1 ? 'inquiry' : 'inquiries'}{' '}
                                  on Connect.
                                  {connectActivity.needsAdminReply > 0 && (
                                    <>
                                      {' '}
                                      <strong className="text-amber-700">
                                        {connectActivity.needsAdminReply}
                                      </strong>{' '}
                                      {connectActivity.needsAdminReply === 1 ? 'needs' : 'need'}{' '}
                                      your reply.
                                    </>
                                  )}
                                </p>
                                {connectActivity.needsAdminReply > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpen(false);
                                      navigate('/admin/connect-autopilot');
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-[11px] font-bold transition-colors cursor-pointer"
                                  >
                                    <span>Review Pending Chats</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            ) : (
                              renderCleanMarkdown(msg.text)
                            )}
                          </div>
                          {!msg.isError && (
                            <div className="mt-2 pt-1.5 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400">
                              <span>{msg.isWelcome ? 'Agent Bhai' : formatTimeLabel(msg.timestamp)}</span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isSpeaking && speakingMsgIdx === idx) {
                                      stopSpeaking();
                                    } else {
                                      const spokenContent =
                                        msg.isWelcome &&
                                        connectActivity.linked &&
                                        (connectActivity.autoRepliedToday > 0 ||
                                          connectActivity.needsAdminReply > 0)
                                          ? `Welcome! Since you were away, I auto-replied to ${connectActivity.autoRepliedToday} student ${
                                              connectActivity.autoRepliedToday === 1
                                                ? 'inquiry'
                                                : 'inquiries'
                                            } on Connect.${
                                              connectActivity.needsAdminReply > 0
                                                ? ` ${connectActivity.needsAdminReply} ${
                                                    connectActivity.needsAdminReply === 1
                                                      ? 'needs'
                                                      : 'need'
                                                  } your reply.`
                                                : ''
                                            }`
                                          : msg.text;
                                      speakWithFola(spokenContent, idx);
                                    }
                                  }}
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md transition-colors cursor-pointer ${
                                    isSpeaking && speakingMsgIdx === idx
                                      ? 'bg-purple-100 text-purple-700 font-semibold'
                                      : 'text-slate-400 hover:text-purple-700 hover:bg-purple-50'
                                  }`}
                                  title={
                                    isSpeaking && speakingMsgIdx === idx
                                      ? 'Stop speaking'
                                      : 'Listen to Agent Bhai'
                                  }
                                >
                                  {isSpeaking && speakingMsgIdx === idx ? (
                                    <>
                                      <Square className="w-2.5 h-2.5 fill-current" />
                                      <span>Stop</span>
                                    </>
                                  ) : (
                                    <>
                                      <Volume2 className="w-3 h-3" />
                                      <span>Speak</span>
                                    </>
                                  )}
                                </button>
                                {!msg.isWelcome && (
                                  <button
                                    type="button"
                                    onClick={() => handleCopyText(msg.text, idx)}
                                    className="inline-flex items-center gap-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                                    title="Copy reply"
                                  >
                                    {copiedIdx === idx ? (
                                      <>
                                        <Check className="w-3 h-3 text-emerald-600" />
                                        <span className="text-emerald-600 font-semibold">Copied</span>
                                      </>
                                    ) : (
                                      <Copy className="w-3 h-3" />
                                    )}
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* GUIDED SMS CONFIRMATION CARD */}
                        {msg.guidedSmsConfirm && (() => {
                          const gKey = msg.guidedSmsConfirm.actionKey;
                          const gState = actionStates[gKey] || { stage: 'idle' };
                          return (
                            <div className="rounded-2xl bg-white border border-emerald-200/90 shadow-xs p-3 space-y-2.5">
                              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                <span className="inline-flex items-center gap-1 text-slate-900">
                                  <Send className="w-3 h-3 text-emerald-600" />
                                  SMS Confirmation
                                </span>
                                <span className="text-slate-500">All Active Students</span>
                              </div>
                              <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-xs text-slate-900 whitespace-pre-wrap leading-relaxed">
                                {msg.guidedSmsConfirm.message}
                              </div>

                              {gState.stage === 'done' ? (
                                <div className="flex items-center justify-between gap-2 py-2 px-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                                  <span className="inline-flex items-center gap-1.5">
                                    <CheckCircle2 className="w-4 h-4" />
                                    {gState.text}
                                  </span>
                                </div>
                              ) : gState.stage === 'cancelled' ? (
                                <div className="py-1.5 px-3 rounded-xl bg-slate-100 text-slate-500 text-[11px] font-semibold text-center">
                                  Cancelled
                                </div>
                              ) : gState.stage === 'loading' ? (
                                <button
                                  type="button"
                                  disabled
                                  className="w-full py-2 rounded-xl bg-emerald-500/80 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                                >
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  <span>Sending...</span>
                                </button>
                              ) : (
                                <div className="space-y-1.5">
                                  {gState.stage === 'error' && (
                                    <p className="text-[11px] font-semibold text-rose-600 px-1">
                                      {gState.text}
                                    </p>
                                  )}
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        executeGuidedSmsSend(gKey, msg.guidedSmsConfirm.message, true)
                                      }
                                      className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                      <span>Send SMS</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => cancelGuidedSms(gKey, true)}
                                      className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })()}

                        {/* 1. SMS DRAFT CARD (Direct Auto-Send with Inline Confirm) */}
                        {msg.smsDraft && (
                          <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-3 space-y-2.5">
                            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
                              <span>
                                GSM-7 SMS Draft
                                {msg.smsDraft.recipientLabel ? ` • To: ${msg.smsDraft.recipientLabel}` : ''}
                              </span>
                              <span className="font-mono text-slate-700">
                                {msg.smsDraft.charCount} chars • {msg.smsDraft.credits} credit
                                {msg.smsDraft.credits === 1 ? '' : 's'}
                              </span>
                            </div>
                            <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-[11px] font-mono text-slate-900 whitespace-pre-wrap leading-relaxed">
                              {msg.smsDraft.smsText}
                            </div>

                            {smsState.stage === 'done' ? (
                              <div className="flex items-center justify-between gap-2 py-2 px-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                                <span className="inline-flex items-center gap-1.5">
                                  <CheckCircle2 className="w-4 h-4" />
                                  {smsState.text}
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                                  Sent!
                                </span>
                              </div>
                            ) : smsState.stage === 'loading' ? (
                              <button
                                type="button"
                                disabled
                                className="w-full py-2 rounded-xl bg-[#F59E0B]/80 text-[#0B132B] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                              >
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                <span>Sending...</span>
                              </button>
                            ) : smsState.stage === 'confirm' ? (
                              <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
                                <p className="text-[11px] font-semibold text-slate-800">
                                  Send to <strong>{msg.smsDraft.recipientCount ?? 0}</strong>{' '}
                                  {msg.smsDraft.recipientCount === 1 ? 'recipient' : 'recipients'} (
                                  <strong>
                                    {(msg.smsDraft.credits || 1) * (msg.smsDraft.recipientCount || 0)}
                                  </strong>{' '}
                                  credits)?
                                </p>
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setCardAction(smsKey, { stage: 'idle' })}
                                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => executeDirectSmsSend(smsKey, msg.smsDraft)}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F59E0B] hover:bg-amber-500 text-[#0B132B] text-[11px] font-bold cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    Confirm &amp; Send
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="space-y-1.5">
                                {smsState.stage === 'error' && (
                                  <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px]">
                                    <span className="truncate">{smsState.text}</span>
                                    <button
                                      type="button"
                                      onClick={() => executeDirectSmsSend(smsKey, msg.smsDraft)}
                                      className="inline-flex items-center gap-1 font-bold underline shrink-0 cursor-pointer"
                                    >
                                      <RotateCcw className="w-3 h-3" />
                                      Retry
                                    </button>
                                  </div>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setCardAction(smsKey, { stage: 'confirm' })}
                                  className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                >
                                  <Send className="w-3.5 h-3.5" />
                                  Send SMS Now
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                        {/* 2. TODAY'S CLASSES CARD (Inline Push & Draft SMS) */}
                        {msg.todayClasses &&
                          Array.isArray(msg.todayClasses.classes) &&
                          msg.todayClasses.classes.length > 0 && (
                            <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-3 space-y-2">
                              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                <span className="inline-flex items-center gap-1 text-slate-900">
                                  <Calendar className="w-3.5 h-3.5 text-[#F59E0B]" />
                                  Today&apos;s Classes ({msg.todayClasses.totalClasses})
                                </span>
                                <span>{msg.todayClasses.date}</span>
                              </div>
                              <div className="divide-y divide-slate-100">
                                {msg.todayClasses.classes.map((cls, cIdx) => {
                                  const clsKey = `class-${idx}-${cls.sessionId || cIdx}`;
                                  const clsState = actionStates[clsKey] || { stage: 'idle' };
                                  return (
                                    <div key={clsKey} className="py-2 space-y-1.5">
                                      <div className="flex items-center justify-between gap-2">
                                        <p className="text-xs font-bold text-slate-900 truncate">
                                          {cls.subject || cls.className}
                                        </p>
                                        <span className="text-[10px] font-mono font-semibold text-slate-700 whitespace-nowrap shrink-0">
                                          {cls.startTime} - {cls.endTime}
                                        </span>
                                      </div>
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="text-[10px] text-slate-500 truncate">
                                          {cls.className} · {cls.type}
                                        </span>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                          {clsState.stage === 'done' ? (
                                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                                              Sent!
                                            </span>
                                          ) : (
                                            <button
                                              type="button"
                                              disabled={clsState.stage === 'loading'}
                                              onClick={() => executeNotifyClass(clsKey, cls)}
                                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0B132B] hover:bg-slate-800 text-white text-[10px] font-semibold disabled:opacity-50 cursor-pointer"
                                            >
                                              {clsState.stage === 'loading' ? (
                                                <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                              ) : (
                                                <Bell className="w-2.5 h-2.5 text-[#F59E0B]" />
                                              )}
                                              Notify Push
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            disabled={sending || limitReached}
                                            onClick={() =>
                                              sendMessage(
                                                `Draft a short GSM-7 SMS reminder for ${cls.subject || cls.className} today at ${cls.startTime}.`
                                              )
                                            }
                                            className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[10px] font-semibold disabled:opacity-50 cursor-pointer"
                                          >
                                            Draft SMS
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                        {/* 3. PENDING FEES CARD (Strict Monthly Paid / Pending Verification / Unpaid) */}
                        {msg.pendingFees && (
                          <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-3 space-y-2.5">
                            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-900">
                              <span className="inline-flex items-center gap-1">
                                <Receipt className="w-3.5 h-3.5 text-[#F59E0B]" />
                                Fees ({msg.pendingFees.month || 'This Month'})
                              </span>
                              {Number(msg.pendingFees.totalPendingLkr || 0) > 0 && (
                                <span className="font-mono text-slate-700">
                                  LKR {Number(msg.pendingFees.totalPendingLkr).toLocaleString()}
                                </span>
                              )}
                            </div>
                            <div className="grid grid-cols-3 gap-1.5 text-center">
                              <div className="p-2 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
                                <div className="text-[9.5px] text-emerald-700 font-semibold">Paid</div>
                                <div className="text-sm font-bold text-emerald-900">
                                  {msg.pendingFees.paidCount ?? 0}
                                </div>
                              </div>
                              <div className="p-2 rounded-xl bg-amber-50/70 border border-amber-200/70">
                                <div className="text-[9.5px] text-amber-800 font-semibold">Pending Review</div>
                                <div className="text-sm font-bold text-amber-900">
                                  {msg.pendingFees.pendingVerificationCount ?? 0}
                                </div>
                              </div>
                              <div className="p-2 rounded-xl bg-rose-50/70 border border-rose-200/70">
                                <div className="text-[9.5px] text-rose-700 font-semibold">Unpaid</div>
                                <div className="text-sm font-bold text-rose-900">
                                  {msg.pendingFees.unpaidStudentCount ?? 0}
                                </div>
                              </div>
                            </div>

                            {Array.isArray(msg.pendingFees.unpaidStudents) &&
                              msg.pendingFees.unpaidStudents.length > 0 && (
                                <div className="space-y-1">
                                  <p className="text-[10px] font-semibold text-slate-500">
                                    Unpaid / Not Submitted:
                                  </p>
                                  <div className="flex flex-wrap gap-1">
                                    {msg.pendingFees.unpaidStudents.slice(0, 10).map((n, nIdx) => (
                                      <span
                                        key={nIdx}
                                        className="px-2 py-0.5 rounded-md bg-rose-50 border border-rose-100 text-[10px] font-medium text-rose-800"
                                      >
                                        {n}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}

                            {Array.isArray(msg.pendingFees.pendingVerificationNames) &&
                              msg.pendingFees.pendingVerificationNames.length > 0 && (
                                <div className="space-y-1">
                                  <p className="text-[10px] font-semibold text-amber-700">
                                    Receipt Uploaded (Needs Approval):
                                  </p>
                                  <div className="flex flex-wrap gap-1">
                                    {msg.pendingFees.pendingVerificationNames.slice(0, 8).map((n, nIdx) => (
                                      <span
                                        key={nIdx}
                                        className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[10px] font-medium text-amber-900"
                                      >
                                        {n}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}

                            {msg.pendingFees.unpaidStudentCount > 0 && (
                              <>
                                {feesState.stage === 'done' ? (
                                  <div className="flex items-center justify-between gap-2 py-2 px-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                                    <span className="inline-flex items-center gap-1.5">
                                      <CheckCircle2 className="w-4 h-4" />
                                      {feesState.text}
                                    </span>
                                    <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                                      Sent!
                                    </span>
                                  </div>
                                ) : feesState.stage === 'loading' ? (
                                  <button
                                    type="button"
                                    disabled
                                    className="w-full py-2 rounded-xl bg-[#F59E0B]/80 text-[#0B132B] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                                  >
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    <span>Sending Reminders...</span>
                                  </button>
                                ) : feesState.stage === 'confirm' ? (
                                  <div className="p-2 rounded-xl bg-amber-50/70 border border-amber-200 flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-semibold text-slate-700">
                                      Send SMS to {msg.pendingFees.unpaidStudentCount} unpaid?
                                    </span>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => setCardAction(feesKey, { stage: 'idle' })}
                                        className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-[10px] font-semibold text-slate-600 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => executeFeeReminders(feesKey, msg.pendingFees)}
                                        className="px-2.5 py-1 rounded-lg bg-[#F59E0B] text-[#0B132B] text-[10px] font-bold cursor-pointer"
                                      >
                                        Confirm &amp; Send
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="space-y-1.5">
                                    {feesState.stage === 'error' && (
                                      <p className="text-[11px] text-rose-600 font-medium">{feesState.text}</p>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => setCardAction(feesKey, { stage: 'confirm' })}
                                      className="w-full py-2 rounded-xl bg-[#F59E0B] hover:bg-amber-500 text-[#0B132B] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                                    >
                                      <Send className="w-3.5 h-3.5" />
                                      Send Fee Reminders (SMS)
                                    </button>
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        )}

                        {/* 6. 24-HOUR PENDING CONNECT LEADS CARD */}
                        {msg.pendingLeads && (
                          <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-3 space-y-2">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                              <MessageCircle className="w-3.5 h-3.5 text-[#F59E0B]" />
                              <span>
                                24h Pending Connect Leads ({msg.pendingLeads.count ?? 0})
                              </span>
                            </div>
                            {!msg.pendingLeads.linked ? (
                              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                                {msg.pendingLeads.message ||
                                  'Link your EduNexa Connect account in Institute Settings to track 24h leads.'}
                              </p>
                            ) : msg.pendingLeads.leads?.length === 0 ? (
                              <p className="text-[11px] text-slate-500">
                                No unbooked 24h inquiries waiting for follow-up right now.
                              </p>
                            ) : (
                              <div className="divide-y divide-slate-100">
                                {msg.pendingLeads.leads.map((lead) => {
                                  const leadKey = `lead-${idx}-${lead.studentId}`;
                                  const leadState = actionStates[leadKey] || { stage: 'idle' };
                                  return (
                                    <div
                                      key={lead.studentId}
                                      className="py-2 flex items-center justify-between gap-2"
                                    >
                                      <div className="min-w-0">
                                        <p className="text-xs font-semibold text-slate-900 truncate">
                                          {lead.name}
                                        </p>
                                        <p className="text-[10px] text-slate-500 truncate">
                                          {lead.district} · {lead.subjects || lead.medium}
                                        </p>
                                      </div>
                                      {leadState.stage === 'done' ? (
                                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold shrink-0">
                                          Sent!
                                        </span>
                                      ) : (
                                        <button
                                          type="button"
                                          disabled={leadState.stage === 'loading'}
                                          onClick={() => executeFollowUpLead(leadKey, lead)}
                                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F59E0B] hover:bg-amber-500 text-[#0B132B] text-[10px] font-bold shrink-0 disabled:opacity-50 cursor-pointer"
                                        >
                                          {leadState.stage === 'loading' ? (
                                            <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                          ) : (
                                            <Send className="w-2.5 h-2.5" />
                                          )}
                                          Follow-Up
                                        </button>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}

                        {/* 4. ATTENDANCE SUMMARY CARD (1-Click Alert Absent Students) */}
                        {msg.attendanceSummary && (
                          <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-3 space-y-2.5">
                            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-900">
                              <span className="inline-flex items-center gap-1">
                                <UserCheck className="w-3.5 h-3.5 text-[#F59E0B]" />
                                Attendance ({msg.attendanceSummary.date})
                              </span>
                              <span className="text-slate-500">
                                {msg.attendanceSummary.sessionsMarked} sessions
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div className="p-2 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
                                <div className="text-[10px] text-emerald-700 font-semibold">Present</div>
                                <div className="text-sm font-bold text-emerald-900">
                                  {msg.attendanceSummary.presentCount}
                                </div>
                              </div>
                              <div className="p-2 rounded-xl bg-rose-50/70 border border-rose-200/70">
                                <div className="text-[10px] text-rose-700 font-semibold">Absent</div>
                                <div className="text-sm font-bold text-rose-900">
                                  {msg.attendanceSummary.absentCount}
                                </div>
                              </div>
                            </div>

                            {Array.isArray(msg.attendanceSummary.absentNames) &&
                              msg.attendanceSummary.absentNames.length > 0 && (
                                <div className="flex flex-wrap gap-1">
                                  {msg.attendanceSummary.absentNames.slice(0, 8).map((n, nIdx) => (
                                    <span
                                      key={nIdx}
                                      className="px-2 py-0.5 rounded-md bg-slate-100 text-[10px] font-medium text-slate-700"
                                    >
                                      {n}
                                    </span>
                                  ))}
                                </div>
                              )}

                            {msg.attendanceSummary.absentCount > 0 && (
                              <>
                                {absentState.stage === 'done' ? (
                                  <div className="flex items-center justify-between gap-2 py-2 px-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                                    <span className="inline-flex items-center gap-1.5">
                                      <CheckCircle2 className="w-4 h-4" />
                                      {absentState.text}
                                    </span>
                                    <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                                      Sent!
                                    </span>
                                  </div>
                                ) : absentState.stage === 'loading' ? (
                                  <button
                                    type="button"
                                    disabled
                                    className="w-full py-2 rounded-xl bg-[#F59E0B]/80 text-[#0B132B] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                                  >
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    <span>Alerting...</span>
                                  </button>
                                ) : absentState.stage === 'confirm' ? (
                                  <div className="p-2 rounded-xl bg-amber-50/70 border border-amber-200 flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-semibold text-slate-700">
                                      Alert {msg.attendanceSummary.absentCount} absent?
                                    </span>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => setCardAction(absentKey, { stage: 'idle' })}
                                        className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-[10px] font-semibold text-slate-600 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => executeAlertAbsent(absentKey, msg.attendanceSummary.date)}
                                        className="px-2.5 py-1 rounded-lg bg-[#F59E0B] text-[#0B132B] text-[10px] font-bold cursor-pointer"
                                      >
                                        Confirm &amp; Send
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="space-y-1.5">
                                    {absentState.stage === 'error' && (
                                      <p className="text-[11px] text-rose-600 font-medium">{absentState.text}</p>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => setCardAction(absentKey, { stage: 'confirm' })}
                                      className="w-full py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                                    >
                                      <Bell className="w-3.5 h-3.5" />
                                      Alert Absent Students
                                    </button>
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        )}

                        {/* 5. CONNECT STUDENT RESULTS CARD (Direct Inline Invite) */}
                        {msg.connectStudents && Array.isArray(msg.connectStudents.students) && (
                          <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-3 space-y-2">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                              <Users className="w-3.5 h-3.5 text-[#A78BFA]" />
                              <span>
                                Found {msg.connectStudents.count} Student
                                {msg.connectStudents.count === 1 ? '' : 's'} in EduNexa Connect
                              </span>
                            </div>
                            {msg.connectStudents.students.length === 0 ? (
                              <p className="text-[11px] text-slate-500">No matching students found yet.</p>
                            ) : (
                              <div className="divide-y divide-slate-100">
                                {msg.connectStudents.students.map((st) => {
                                  const invKey = `invite-${idx}-${st.id}`;
                                  const invState = actionStates[invKey] || { stage: 'idle' };
                                  const isComposing = invState.stage === 'composing' || invState.stage === 'loading';
                                  return (
                                    <div key={st.id} className="py-2 space-y-2">
                                      <div className="flex items-center justify-between gap-2">
                                        <div className="min-w-0">
                                          <p className="text-xs font-semibold text-slate-900 truncate">
                                            {st.name}
                                          </p>
                                          <p className="text-[10px] text-slate-500 truncate">
                                            {st.district} · {st.medium || 'English'}
                                          </p>
                                          {Array.isArray(st.subjectsList) && st.subjectsList.length > 0 ? (
                                            <div className="flex flex-wrap gap-1 mt-1">
                                              {st.subjectsList.slice(0, 3).map((subj) => (
                                                <span
                                                  key={subj}
                                                  className="px-1.5 py-0.5 rounded bg-[#F5F3FF] border border-[#DDD6FE] text-[9.5px] font-semibold text-[#5B21B6]"
                                                >
                                                  {subj}
                                                </span>
                                              ))}
                                            </div>
                                          ) : (
                                            <p className="text-[10px] text-slate-500 truncate">{st.subject}</p>
                                          )}
                                        </div>
                                        <div className="flex items-center gap-1 shrink-0">
                                          {invState.stage === 'done' ? (
                                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                                              <Check className="w-2.5 h-2.5" />
                                              Invited ✓
                                            </span>
                                          ) : (
                                            <button
                                              type="button"
                                              disabled={invState.stage === 'loading'}
                                              onClick={() =>
                                                isComposing
                                                  ? setCardAction(invKey, { stage: 'idle' })
                                                  : openInviteComposer(invKey, st)
                                              }
                                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold disabled:opacity-50 cursor-pointer"
                                            >
                                              <Send className="w-2.5 h-2.5" />
                                              Invite
                                            </button>
                                          )}
                                          <a
                                            href={st.profileUrl || '/connect'}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="p-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700"
                                            title="Open in EduNexa Connect"
                                          >
                                            <ExternalLink className="w-3 h-3" />
                                          </a>
                                        </div>
                                      </div>

                                      {/* Inline Editable Connect Invite Message Box */}
                                      {isComposing && (
                                        <div className="rounded-xl bg-slate-50 border border-purple-100 p-2.5 space-y-2">
                                          <textarea
                                            rows={3}
                                            value={invState.draft ?? ''}
                                            disabled={invState.stage === 'loading'}
                                            onChange={(e) =>
                                              setCardAction(invKey, {
                                                ...invState,
                                                draft: e.target.value,
                                                error: '',
                                              })
                                            }
                                            className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px] text-slate-800 leading-relaxed focus:outline-none focus:border-purple-400 resize-none"
                                          />
                                          <label className="inline-flex items-center gap-1.5 text-[10px] font-medium text-slate-600 cursor-pointer select-none">
                                            <input
                                              type="checkbox"
                                              checked={Boolean(invState.sendSms)}
                                              disabled={invState.stage === 'loading'}
                                              onChange={(e) =>
                                                setCardAction(invKey, {
                                                  ...invState,
                                                  sendSms: e.target.checked,
                                                })
                                              }
                                              className="rounded border-slate-300 text-[#0B1221] focus:ring-0"
                                            />
                                            <span>Also send SMS (if verified phone on file)</span>
                                          </label>
                                          {invState.error && (
                                            <p className="text-[10px] font-semibold text-rose-600">
                                              {invState.error}
                                            </p>
                                          )}
                                          <div className="flex items-center justify-end gap-1.5">
                                            <button
                                              type="button"
                                              disabled={invState.stage === 'loading'}
                                              onClick={() => setCardAction(invKey, { stage: 'idle' })}
                                              className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[10px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                                            >
                                              Cancel
                                            </button>
                                            <button
                                              type="button"
                                              disabled={invState.stage === 'loading'}
                                              onClick={() =>
                                                executeInviteConnectStudent(
                                                  invKey,
                                                  st,
                                                  invState.draft,
                                                  invState.sendSms
                                                )
                                              }
                                              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#0B1221] hover:bg-slate-800 text-white text-[10px] font-bold disabled:opacity-50 cursor-pointer"
                                            >
                                              {invState.stage === 'loading' ? (
                                                <>
                                                  <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                                  Sending...
                                                </>
                                              ) : (
                                                <>
                                                  <Send className="w-2.5 h-2.5 text-[#F59E0B]" />
                                                  Send Invite
                                                </>
                                              )}
                                            </button>
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Proactive Connect Auto-Pilot Link Suggestion (NEVER rendered when linked === true) */}
            {connectLinkChecked && !isConnectLinked && (
              <div
                className={`transition-all duration-300 ease-out overflow-hidden ${
                  showWelcomeHero && !linkPromptDismissed && !limitReached
                    ? 'max-h-[340px] opacity-100'
                    : 'max-h-0 opacity-0 pointer-events-none'
                }`}
              >
                <div className="rounded-2xl bg-white border border-amber-200/90 shadow-2xs p-3 space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <div className="w-9 h-9 rounded-full bg-[#EDE9FE] border border-[#C4B5FD] shadow-xs flex items-center justify-center shrink-0 mt-0.5 overflow-hidden">
                      <AgentBhaiMascot state="idle" size="sm" />
                    </div>
                    <p className="text-[11px] text-slate-700 leading-relaxed flex-1">
                      Want me to auto-reply to student inquiries and send booking confirmations on{' '}
                      <strong className="text-slate-900">EduNexa Connect</strong>? Link your Connect
                      account to turn on Auto-Pilot.
                    </p>
                  </div>

                  {!showInlineLinkForm ? (
                    <div className="flex items-center gap-2 pl-9">
                      <button
                        type="button"
                        onClick={() => {
                          setLinkError('');
                          setShowInlineLinkForm(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0B132B] hover:bg-[#142042] text-white text-[11px] font-bold cursor-pointer"
                      >
                        <Link2 className="w-3 h-3 text-[#F59E0B]" />
                        Link &amp; Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          navigate('/admin/connect-autopilot');
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                      >
                        Open Settings
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleInlineConnectLink} className="space-y-2 pl-9">
                      <input
                        type="text"
                        value={linkIdentifier}
                        onChange={(e) => setLinkIdentifier(e.target.value)}
                        placeholder="Connect teacher email or phone"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-900 focus:outline-none focus:bg-white focus:border-[#0B132B]"
                      />
                      <input
                        type="password"
                        value={linkPassword}
                        onChange={(e) => setLinkPassword(e.target.value)}
                        placeholder="Connect account password"
                        className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-900 focus:outline-none focus:bg-white focus:border-[#0B132B]"
                      />
                      {linkError && (
                        <p className="text-[10px] font-semibold text-rose-600">{linkError}</p>
                      )}
                      <div className="flex items-center gap-2">
                        <button
                          type="submit"
                          disabled={linkSubmitting}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F59E0B] hover:bg-amber-500 text-[#0B132B] text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                        >
                          {linkSubmitting ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Check className="w-3 h-3" />
                          )}
                          Confirm Link
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowInlineLinkForm(false);
                            setLinkError('');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            )}

            {/* State 1 Quick-Prompts Grid on Welcome Screen (Staggered Entrance + Glass Hover Lift) */}
            {showWelcomeHero && !limitReached && (
              <div className="pt-1 space-y-2 bhai-stagger-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500/90 px-1 flex items-center gap-1.5">
                  <Sparkles className="w-3 h-3 text-violet-500" />
                  <span>Quick Prompts</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {QUICK_PROMPTS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        disabled={sending}
                        onClick={() => sendMessage(item.label)}
                        className="group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/85 backdrop-blur-md hover:bg-white border border-purple-100/90 hover:border-purple-300 text-[11px] font-semibold text-slate-700 hover:text-[#0B1221] shadow-xs hover:shadow-[0_6px_16px_rgba(139,92,246,0.16)] hover:-translate-y-0.5 transition-all duration-150 cursor-pointer"
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${item.tint} transition-transform group-hover:scale-110`} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* State 2: Thinking Mascot + Frosted Typing Bubble with 3 Glowing Purple/Amber Dots */}
            {sending && (
              <div className="flex items-start gap-2 bhai-msg-in">
                <div className="w-8 h-8 rounded-full bg-[#EDE9FE] border border-[#C4B5FD] shadow-xs flex items-center justify-center shrink-0 overflow-hidden">
                  <AgentBhaiMascot state="thinking" size="sm" />
                </div>
                <div className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl rounded-tl-sm bg-white/85 backdrop-blur-md border border-purple-100 shadow-sm">
                  <span className="text-xs font-medium text-slate-600">Thinking</span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#A78BFA] animate-bounce [animation-delay:0ms]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#7C3AED] animate-bounce [animation-delay:150ms]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#F59E0B] animate-bounce [animation-delay:300ms]" />
                  </span>
                </div>
              </div>
            )}

            {/* Paywall Card on HTTP 429 */}
            {limitReached && (
              <div className="rounded-2xl bg-[#0B132B] text-white p-4 space-y-3 border border-[#F59E0B]/40 shadow-md">
                <div className="flex items-center gap-2">
                  <Crown className="w-4 h-4 text-[#F59E0B]" />
                  <h4 className="text-xs font-bold">Daily Free AI Limit Reached</h4>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  You&apos;ve used all {usage.limit} daily free AI messages for today. Top up with an Agent Bhai AI Credit Pack to keep automating without interruption.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    navigate('/admin/subscription#ai-credits');
                  }}
                  className="w-full py-2 rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 hover:brightness-105 text-[#0B1221] text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Buy AI Credits
                </button>
              </div>
            )}
          </div>

          {/* Compact Quick-Prompt Strip (when chat is already active) */}
          {!showWelcomeHero && !limitReached && (
            <div className="shrink-0 px-3 py-1.5 bg-white/80 backdrop-blur-md border-t border-purple-100/80 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {QUICK_PROMPTS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    disabled={sending}
                    onClick={() => sendMessage(item.label)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/90 hover:bg-purple-50 border border-purple-100 hover:border-purple-300 text-[10px] font-semibold text-slate-700 hover:text-[#0B1221] whitespace-nowrap shrink-0 transition-all hover:-translate-y-0.5 disabled:opacity-50 cursor-pointer"
                  >
                    <Icon className={`w-3 h-3 shrink-0 ${item.tint}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Frosted Magic Input Bar with Language Toggle, Prominent Mic Button & Vibrant Send Button */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="shrink-0 p-2.5 bg-white/85 backdrop-blur-md border-t border-purple-100/80 space-y-1.5"
          >
            {voiceNotice && (
              <div className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-medium text-amber-900 flex items-center justify-between gap-2">
                <span className="truncate">{voiceNotice}</span>
                <button
                  type="button"
                  onClick={() => setVoiceNotice('')}
                  className="text-amber-700 hover:text-amber-950 shrink-0 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
            <div
              className={`flex items-center gap-1.5 p-1.5 rounded-2xl border backdrop-blur-md transition-all duration-200 focus-within:bg-white focus-within:border-[#7C3AED]/60 focus-within:ring-2 focus-within:ring-[#7C3AED]/20 ${
                smsDraftFlow === 'awaiting_message'
                  ? 'bg-amber-50/75 border-amber-300 ring-2 ring-amber-200/60'
                  : 'bg-white/90 border-purple-200/70 shadow-xs'
              }`}
            >
              <input
                ref={inputRef}
                type="text"
                value={input}
                disabled={sending || limitReached}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  limitReached
                    ? 'Daily AI limit reached'
                    : smsDraftFlow === 'awaiting_message'
                    ? 'Type the SMS message to send...'
                    : smsDraftFlow === 'awaiting_confirm'
                    ? 'Say "Yes" / "Send" or "Cancel"...'
                    : 'Ask Agent Bhai (English, Tamil, Tanglish)...'
                }
                className="flex-1 min-w-0 px-2.5 py-1.5 bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:opacity-60"
              />
              <button
                type="button"
                disabled={sending || limitReached}
                onClick={() => {
                  stopSpeaking();
                  stopListening(true);
                  setLiveGeminiOpen(true);
                }}
                className={`p-2 rounded-xl shrink-0 transition-all duration-200 cursor-pointer disabled:opacity-50 ${
                  smsDraftFlow !== 'idle'
                    ? 'bg-gradient-to-r from-[#7C3AED] to-[#6366F1] text-white ring-2 ring-[#7C3AED]/35 shadow-[0_4px_14px_rgba(124,58,237,0.35)] hover:brightness-105'
                    : 'bg-gradient-to-r from-[#7C3AED]/10 to-[#6366F1]/10 hover:from-[#7C3AED] hover:to-[#6366F1] text-[#6D28D9] hover:text-white border border-purple-200/80'
                }`}
                aria-label="Start Live Voice Mode"
                title="Live Voice Mode (Fola • Tamil, Sinhala & English)"
              >
                <Mic className="w-4 h-4" />
              </button>
              <button
                type="submit"
                disabled={sending || limitReached || !input.trim()}
                className={`p-2 rounded-xl shrink-0 transition-all duration-200 cursor-pointer disabled:cursor-not-allowed ${
                  input.trim() && !sending && !limitReached
                    ? 'bg-gradient-to-r from-[#FFD978] via-amber-400 to-amber-500 text-[#0B1221] shadow-[0_4px_14px_rgba(245,158,11,0.35)] hover:scale-105 active:scale-95'
                    : 'bg-slate-200 text-slate-400 opacity-70'
                } ${sendSwoosh ? 'scale-110 -translate-y-0.5 rotate-12' : ''}`}
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>
            </>
          )}

          <style>{`
            @keyframes bhaiMsgIn {
              from { opacity: 0; transform: translateY(8px); }
              to { opacity: 1; transform: translateY(0); }
            }
            @keyframes bhaiShimmer {
              0% { background-position: 0% 50%; }
              100% { background-position: 200% 50%; }
            }
            @keyframes bhaiLevitate {
              0%, 100% { transform: translateY(0px); }
              50% { transform: translateY(-6px); }
            }
            @keyframes bhaiHaloBreathe {
              0%, 100% { opacity: 0.55; transform: scale(0.95); }
              50% { opacity: 0.9; transform: scale(1.08); }
            }
            @keyframes bhaiEqBounce {
              0%, 100% { transform: scaleY(0.35); }
              50% { transform: scaleY(1.15); }
            }
            .bhai-msg-in { animation: bhaiMsgIn 0.26s ease-out both; }
            .bhai-stagger-2 { animation: bhaiMsgIn 0.36s ease-out 0.1s both; }
            .bhai-eq-bar {
              transform-origin: center;
              animation: bhaiEqBounce 0.65s ease-in-out infinite;
            }
            .bhai-shimmer-bar {
              background: linear-gradient(90deg, #8B5CF6, #F59E0B, #A78BFA, #FBBF24, #8B5CF6);
              background-size: 200% 100%;
              animation: bhaiShimmer 4s linear infinite;
            }
            .bhai-hero-levitate { animation: bhaiLevitate 3.4s ease-in-out infinite; }
            .bhai-halo-breathe { animation: bhaiHaloBreathe 3.4s ease-in-out infinite; }
            .bhai-aurora-bg {
              background-color: #F8FAFC;
              background-image:
                radial-gradient(circle at 12% 14%, rgba(139, 92, 246, 0.11) 0%, transparent 46%),
                radial-gradient(circle at 88% 18%, rgba(245, 158, 11, 0.1) 0%, transparent 44%),
                radial-gradient(circle at 52% 86%, rgba(56, 189, 248, 0.08) 0%, transparent 50%);
            }
          `}</style>
        </div>
      )}
    </>
  );
}

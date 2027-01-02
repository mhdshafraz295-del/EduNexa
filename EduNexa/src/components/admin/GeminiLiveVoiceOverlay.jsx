import React, { useState, useEffect, useRef, useCallback } from 'react';
import { API_BASE, apiRequest } from '../../services/api';
import AgentBhaiMascot from './AgentBhaiMascot';
import {
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Check,
  CheckCircle2,
  Loader2,
  Sparkles,
  AlertCircle,
  Radio,
} from 'lucide-react';

const EQ_BARS = [
  { color: '#7C3AED', delay: '0ms', height: 'h-3' },
  { color: '#6366F1', delay: '120ms', height: 'h-5' },
  { color: '#A855F7', delay: '220ms', height: 'h-7' },
  { color: '#FFD978', delay: '80ms', height: 'h-8' },
  { color: '#A855F7', delay: '260ms', height: 'h-7' },
  { color: '#6366F1', delay: '160ms', height: 'h-5' },
  { color: '#7C3AED', delay: '40ms', height: 'h-3' },
];

function buildLiveWsUrl() {
  const token = localStorage.getItem('edunexa_token') || '';
  const base = String(API_BASE || '/api').replace(/\/+$/, '');
  let wsOrigin = '';
  if (/^https?:\/\//i.test(base)) {
    const url = new URL(base);
    const proto = url.protocol === 'https:' ? 'wss:' : 'ws:';
    wsOrigin = `${proto}//${url.host}`;
  } else {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    wsOrigin = `${proto}//${window.location.host}`;
  }
  return `${wsOrigin}/ws/ai/live?token=${encodeURIComponent(token)}`;
}

function downsampleTo16kPcm(float32Buffer, inputSampleRate) {
  const targetRate = 16000;
  if (inputSampleRate === targetRate) {
    const pcm = new Int16Array(float32Buffer.length);
    for (let i = 0; i < float32Buffer.length; i++) {
      const s = Math.max(-1, Math.min(1, float32Buffer[i]));
      pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return pcm;
  }
  const ratio = inputSampleRate / targetRate;
  const outLen = Math.max(1, Math.round(float32Buffer.length / ratio));
  const pcm = new Int16Array(outLen);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < outLen) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < float32Buffer.length; i++) {
      accum += float32Buffer[i];
      count += 1;
    }
    const sample = count > 0 ? Math.max(-1, Math.min(1, accum / count)) : 0;
    pcm[offsetResult] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
    offsetResult += 1;
    offsetBuffer = nextOffsetBuffer;
  }
  return pcm;
}

function int16ToBase64(int16Array) {
  const bytes = new Uint8Array(int16Array.buffer, int16Array.byteOffset, int16Array.byteLength);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm24kToFloat32(base64) {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(len / 2);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

function formatDuration(ms) {
  const secs = Math.max(1, Math.round((ms || 0) / 1000));
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  if (m === 0) return `${s}s`;
  return s > 0 ? `${m}m ${s}s` : `${m}m`;
}

/**
 * Real-Time Gemini Live Duplex Voice Overlay (gemini-live-1 + Fola voice)
 * - Connects strictly via server-side WS proxy (/ws/ai/live) so GEMINI_API_KEY never touches the browser.
 * - Supports Tamil, Sinhala, and English real-time audio streaming, instant barge-in interruption,
 *   live transcription, and explicit SMS approval gate before sending.
 */
export default function GeminiLiveVoiceOverlay({ onClose, onSessionSummary }) {
  const [status, setStatus] = useState('connecting'); // 'connecting' | 'connected' | 'error'
  const [errorMsg, setErrorMsg] = useState('');
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isUserTalking, setIsUserTalking] = useState(false);
  const [voiceName, setVoiceName] = useState('Fola');
  const [liveInputText, setLiveInputText] = useState('');
  const [liveOutputText, setLiveOutputText] = useState('');
  const [transcripts, setTranscripts] = useState([]); // [{ role: 'user'|'assistant', text }]
  const [pendingSmsDraft, setPendingSmsDraft] = useState(null);
  const [smsSendState, setSmsSendState] = useState({ stage: 'idle', text: '' }); // idle | loading | done | error
  const [textInput, setTextInput] = useState('');

  const wsRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const captureCtxRef = useRef(null);
  const processorRef = useRef(null);
  const playbackCtxRef = useRef(null);
  const nextPlayTimeRef = useRef(0);
  const activeSourcesRef = useRef(new Set());
  const isMutedRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const bargeInFramesRef = useRef(0);
  const startTimeRef = useRef(Date.now());
  const transcriptsRef = useRef([]);
  const toolHighlightsRef = useRef([]);
  const liveInputBufRef = useRef('');
  const liveOutputBufRef = useRef('');
  const transcriptEndRef = useRef(null);

  isMutedRef.current = isMuted;
  isSpeakingRef.current = isSpeaking;
  transcriptsRef.current = transcripts;

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts, liveInputText, liveOutputText, pendingSmsDraft]);

  // Immediately stop & flush all scheduled AI audio playback (used for barge-in & end-call)
  const stopPlaybackImmediate = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {}
    }
    activeSourcesRef.current.clear();
    if (playbackCtxRef.current) {
      nextPlayTimeRef.current = playbackCtxRef.current.currentTime;
    } else {
      nextPlayTimeRef.current = 0;
    }
    setIsSpeaking(false);
  }, []);

  // Schedule gapless 24kHz PCM audio chunk playback
  const enqueuePcmAudio = useCallback((base64Data) => {
    try {
      if (!playbackCtxRef.current) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        playbackCtxRef.current = new AudioCtx({ sampleRate: 24000 });
      }
      const ctx = playbackCtxRef.current;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const float32 = base64Pcm24kToFloat32(base64Data);
      if (float32.length === 0) return;

      const audioBuffer = ctx.createBuffer(1, float32.length, 24000);
      audioBuffer.copyToChannel(float32, 0);

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(ctx.destination);

      const now = ctx.currentTime;
      const startAt = Math.max(now + 0.01, nextPlayTimeRef.current);
      nextPlayTimeRef.current = startAt + audioBuffer.duration;

      activeSourcesRef.current.add(source);
      setIsSpeaking(true);

      source.onended = () => {
        activeSourcesRef.current.delete(source);
        if (activeSourcesRef.current.size === 0) {
          setIsSpeaking(false);
        }
      };

      source.start(startAt);
    } catch {
      // ignore decode/playback error
    }
  }, []);

  const cleanupResources = useCallback(() => {
    stopPlaybackImmediate();
    try {
      processorRef.current?.disconnect?.();
    } catch {}
    processorRef.current = null;

    try {
      captureCtxRef.current?.close?.();
    } catch {}
    captureCtxRef.current = null;

    try {
      playbackCtxRef.current?.close?.();
    } catch {}
    playbackCtxRef.current = null;

    try {
      mediaStreamRef.current?.getTracks?.().forEach((t) => t.stop());
    } catch {}
    mediaStreamRef.current = null;

    try {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'end' }));
      }
      wsRef.current?.close?.();
    } catch {}
    wsRef.current = null;
  }, [stopPlaybackImmediate]);

  const startMicCapture = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    });
    mediaStreamRef.current = stream;

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    captureCtxRef.current = ctx;
    const source = ctx.createMediaStreamSource(stream);
    const processor = ctx.createScriptProcessor(4096, 1, 1);
    processorRef.current = processor;

    // Silent gain sink so ScriptProcessor fires without echoing mic to speakers
    const silentGain = ctx.createGain();
    silentGain.gain.value = 0;

    processor.onaudioprocess = (event) => {
      if (isMutedRef.current) {
        setIsUserTalking(false);
        return;
      }
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;

      const inputData = event.inputBuffer.getChannelData(0);

      // Compute RMS energy for talking indicator + client-side barge-in interruption
      let sumSq = 0;
      for (let i = 0; i < inputData.length; i++) {
        sumSq += inputData[i] * inputData[i];
      }
      const rms = Math.sqrt(sumSq / inputData.length);
      const talkingNow = rms > 0.025;
      setIsUserTalking(talkingNow);

      if (isSpeakingRef.current && rms > 0.05) {
        bargeInFramesRef.current += 1;
        if (bargeInFramesRef.current >= 2) {
          stopPlaybackImmediate();
          bargeInFramesRef.current = 0;
        }
      } else {
        bargeInFramesRef.current = 0;
      }

      const pcm16 = downsampleTo16kPcm(inputData, ctx.sampleRate);
      const base64 = int16ToBase64(pcm16);
      try {
        ws.send(
          JSON.stringify({
            type: 'audio',
            data: base64,
            mimeType: 'audio/pcm;rate=16000',
          })
        );
      } catch {
        // ignore send errors on closing socket
      }
    };

    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(ctx.destination);
  }, [stopPlaybackImmediate]);

  useEffect(() => {
    let cancelled = false;
    startTimeRef.current = Date.now();

    const ws = new WebSocket(buildLiveWsUrl());
    wsRef.current = ws;

    ws.onmessage = async (event) => {
      if (cancelled) return;
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }

      if (msg.type === 'ready') {
        setVoiceName(msg.voice || 'Fola');
        setStatus('connected');
        try {
          await startMicCapture();
        } catch (micErr) {
          setErrorMsg(
            micErr?.name === 'NotAllowedError'
              ? 'Microphone permission denied. You can still type below or allow mic access.'
              : 'Could not access microphone. You can still type below.'
          );
        }
        return;
      }

      if (msg.type === 'audio' && msg.data) {
        enqueuePcmAudio(msg.data);
        return;
      }

      if (msg.type === 'interrupted') {
        stopPlaybackImmediate();
        if (liveOutputBufRef.current.trim()) {
          const partial = liveOutputBufRef.current.trim();
          liveOutputBufRef.current = '';
          setLiveOutputText('');
          setTranscripts((prev) => [...prev, { role: 'assistant', text: partial }]);
        }
        return;
      }

      if (msg.type === 'input_transcript' && msg.text) {
        liveInputBufRef.current = `${liveInputBufRef.current}${msg.text}`;
        setLiveInputText(liveInputBufRef.current.trim());
        return;
      }

      if (msg.type === 'output_transcript' && msg.text) {
        if (liveInputBufRef.current.trim()) {
          const userFinal = liveInputBufRef.current.trim();
          liveInputBufRef.current = '';
          setLiveInputText('');
          setTranscripts((prev) => [...prev, { role: 'user', text: userFinal }]);
        }
        liveOutputBufRef.current = `${liveOutputBufRef.current}${msg.text}`;
        setLiveOutputText(liveOutputBufRef.current.trim());
        return;
      }

      if (msg.type === 'turn_complete') {
        if (liveInputBufRef.current.trim()) {
          const userFinal = liveInputBufRef.current.trim();
          liveInputBufRef.current = '';
          setLiveInputText('');
          setTranscripts((prev) => [...prev, { role: 'user', text: userFinal }]);
        }
        if (liveOutputBufRef.current.trim()) {
          const modelFinal = liveOutputBufRef.current.trim();
          liveOutputBufRef.current = '';
          setLiveOutputText('');
          setTranscripts((prev) => [...prev, { role: 'assistant', text: modelFinal }]);
        }
        return;
      }

      if (msg.type === 'tool_result') {
        if (msg.name === 'draftGsm7Sms' && msg.data && !msg.data.missingRequiredData && msg.data.smsText) {
          setPendingSmsDraft(msg.data);
          setSmsSendState({ stage: 'idle', text: '' });
          toolHighlightsRef.current.push('Drafted SMS (awaiting approval)');
        } else if (msg.name === 'getTodayClasses') {
          toolHighlightsRef.current.push("Checked today's classes");
        } else if (msg.name === 'getPendingFeesSummary') {
          toolHighlightsRef.current.push('Checked pending fees summary');
        } else if (msg.name === 'getAttendanceSummary') {
          toolHighlightsRef.current.push('Checked attendance summary');
        } else if (msg.name === 'searchConnectStudents') {
          toolHighlightsRef.current.push('Searched EduNexa Connect students');
        }
        return;
      }

      if (msg.type === 'error') {
        setStatus('error');
        setErrorMsg(msg.message || 'Live Voice connection error.');
      }
    };

    ws.onerror = () => {
      if (!cancelled) {
        setStatus('error');
        setErrorMsg('Could not connect to EduNexa Live Voice server.');
      }
    };

    ws.onclose = (evt) => {
      if (!cancelled && evt.code !== 1000) {
        setStatus((prev) => (prev === 'error' ? 'error' : 'error'));
        setErrorMsg((prev) => prev || evt.reason || 'Live Voice session disconnected.');
      }
    };

    return () => {
      cancelled = true;
      cleanupResources();
    };
  }, [cleanupResources, enqueuePcmAudio, startMicCapture, stopPlaybackImmediate]);

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (nextMuted && wsRef.current?.readyState === WebSocket.OPEN) {
      try {
        wsRef.current.send(JSON.stringify({ type: 'audio_stream_end' }));
      } catch {}
    }
  };

  const handleSendTextTurn = (e) => {
    e.preventDefault();
    const clean = textInput.trim();
    if (!clean || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    stopPlaybackImmediate();
    setTextInput('');
    setTranscripts((prev) => [...prev, { role: 'user', text: clean }]);
    wsRef.current.send(JSON.stringify({ type: 'text', text: clean }));
  };

  // Explicit Admin Approval Gate: ONLY executes POST /api/sms/bulk when admin clicks Confirm & Send
  const handleConfirmSmsSend = async () => {
    if (!pendingSmsDraft || smsSendState.stage === 'loading') return;
    setSmsSendState({ stage: 'loading', text: '' });
    try {
      const res = await apiRequest('/sms/bulk', {
        method: 'POST',
        body: JSON.stringify({
          audience: pendingSmsDraft.audience || 'ALL_ACTIVE',
          batchId: pendingSmsDraft.batchId || undefined,
          manualNumbers: pendingSmsDraft.manualNumbers || undefined,
          message: pendingSmsDraft.rawBody || pendingSmsDraft.smsText,
        }),
      });
      const sentCount = res?.data?.sent ?? res?.data?.total ?? pendingSmsDraft.recipientCount ?? 0;
      setSmsSendState({
        stage: 'done',
        text: `Sent to ${sentCount} ${sentCount === 1 ? 'recipient' : 'recipients'}!`,
      });
      toolHighlightsRef.current.push(`Approved & sent SMS (${sentCount} recipients)`);
    } catch (err) {
      setSmsSendState({
        stage: 'error',
        text: err?.message || 'Failed to send SMS.',
      });
    }
  };

  const handleEndCall = () => {
    const turns = transcriptsRef.current;
    const elapsed = Date.now() - startTimeRef.current;
    const highlights = Array.from(
      new Set([
        ...toolHighlightsRef.current,
        ...turns
          .filter((t) => t.role === 'user')
          .map((t) => (t.text.length > 64 ? `${t.text.slice(0, 61)}...` : t.text)),
      ])
    ).slice(0, 5);

    cleanupResources();

    if (turns.length > 0 || highlights.length > 0) {
      onSessionSummary?.({
        durationLabel: formatDuration(elapsed),
        turnCount: Math.max(1, turns.filter((t) => t.role === 'user').length),
        highlights,
      });
    }
    onClose?.();
  };

  const isActiveWave = isSpeaking || (isUserTalking && !isMuted);

  return (
    <div className="flex-1 flex flex-col justify-between bhai-aurora-bg overflow-hidden">
      {/* Top Status Strip */}
      <div className="shrink-0 px-4 py-2 bg-white/80 backdrop-blur-md border-b border-purple-100/80 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#6D28D9]">
          <Radio className={`w-3.5 h-3.5 ${status === 'connected' ? 'text-emerald-500 animate-pulse' : 'text-amber-500'}`} />
          <span>Gemini Live • {voiceName}</span>
        </span>
        <span className="text-[10px] font-semibold text-slate-500">
          Tamil · සිංහල · English
        </span>
      </div>

      {/* Main Centered Stage + Live Transcript + SMS Approval Card */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 flex flex-col items-center space-y-3">
        {/* Centered Agent Bhai Mascot with Soft Violet/Indigo/Gold Aurora */}
        <div className="relative py-3 px-5 flex items-center justify-center bhai-hero-levitate shrink-0">
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute w-36 h-36 rounded-full blur-2xl transition-all duration-500 ${
              isSpeaking
                ? 'bg-gradient-to-tr from-[#A855F7]/45 via-[#7C3AED]/35 to-[#FFD978]/45 bhai-halo-breathe'
                : isUserTalking && !isMuted
                ? 'bg-gradient-to-tr from-[#7C3AED]/45 via-[#6366F1]/35 to-[#FFD978]/40 scale-110'
                : 'bg-gradient-to-tr from-[#7C3AED]/25 via-[#6366F1]/20 to-[#FFD978]/25'
            }`}
          />
          <div className="relative z-10">
            <AgentBhaiMascot
              state={status === 'connecting' ? 'thinking' : 'idle'}
              isSpeaking={isSpeaking}
              size="lg"
            />
          </div>
        </div>

        {/* 7 Animated Equalizer Pill Bars */}
        <div className="flex items-center justify-center gap-1 h-7 shrink-0" aria-hidden="true">
          {EQ_BARS.map((bar, i) => (
            <span
              key={i}
              style={{ backgroundColor: bar.color, animationDelay: bar.delay }}
              className={`w-1 rounded-full transition-all duration-300 ${
                isActiveWave ? `${bar.height} bhai-eq-bar opacity-100` : 'h-1.5 opacity-35'
              }`}
            />
          ))}
        </div>

        {/* Live Status Caption */}
        <p className="text-xs font-bold text-[#6D28D9] text-center">
          {status === 'connecting'
            ? 'Connecting to Gemini Live...'
            : status === 'error'
            ? 'Connection interrupted'
            : isMuted
            ? 'Microphone muted'
            : isSpeaking
            ? 'Agent Bhai is speaking... (speak anytime to interrupt)'
            : isUserTalking
            ? 'Listening...'
            : 'Listening — speak in Tamil, Sinhala, or English'}
        </p>

        {errorMsg && (
          <div className="w-full max-w-sm rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900 flex items-start gap-2">
            <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Explicit SMS Approval Gate Card (Admin MUST confirm before SMS sends) */}
        {pendingSmsDraft && (
          <div className="w-full max-w-sm rounded-2xl bg-white/95 backdrop-blur-md border border-purple-200 shadow-sm p-3 space-y-2 text-left">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <span className="inline-flex items-center gap-1 text-[#6D28D9]">
                <Sparkles className="w-3 h-3 text-[#F59E0B]" />
                Approve SMS Draft
              </span>
              <span className="font-mono text-slate-700">
                {pendingSmsDraft.recipientCount ?? 0} rec · {pendingSmsDraft.credits ?? 1} cr
              </span>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-2 text-[11px] font-mono text-slate-900 whitespace-pre-wrap">
              {pendingSmsDraft.smsText}
            </div>

            {smsSendState.stage === 'done' ? (
              <div className="flex items-center justify-between py-1.5 px-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  {smsSendState.text}
                </span>
                <button
                  type="button"
                  onClick={() => setPendingSmsDraft(null)}
                  className="text-[10px] underline text-emerald-800 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            ) : smsSendState.stage === 'loading' ? (
              <div className="w-full py-2 rounded-xl bg-emerald-500/85 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Sending SMS...</span>
              </div>
            ) : (
              <div className="space-y-1.5">
                {smsSendState.stage === 'error' && (
                  <p className="text-[11px] font-semibold text-amber-700">{smsSendState.text}</p>
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleConfirmSmsSend}
                    className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Confirm &amp; Send</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingSmsDraft(null);
                      setSmsSendState({ stage: 'idle', text: '' });
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Live Transcript Feed */}
        {(transcripts.length > 0 || liveInputText || liveOutputText) && (
          <div className="w-full space-y-2 pt-1">
            {transcripts.slice(-6).map((t, idx) => (
              <div
                key={idx}
                className={`flex ${t.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-[11px] leading-relaxed ${
                    t.role === 'user'
                      ? 'bg-[#0B1221] text-white rounded-br-sm'
                      : 'bg-white/90 text-slate-800 border border-purple-100 rounded-tl-sm shadow-2xs'
                  }`}
                >
                  {t.text}
                </div>
              </div>
            ))}
            {liveInputText && (
              <div className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-sm px-3 py-2 text-[11px] bg-indigo-900/80 text-white/90 italic">
                  {liveInputText}
                </div>
              </div>
            )}
            {liveOutputText && (
              <div className="flex justify-start">
                <div className="max-w-[85%] rounded-2xl rounded-tl-sm px-3 py-2 text-[11px] bg-white/90 text-slate-700 border border-purple-200">
                  {liveOutputText}
                </div>
              </div>
            )}
            <div ref={transcriptEndRef} />
          </div>
        )}
      </div>

      {/* Bottom Controls Dock: Inline Text Box + Mute/Unmute + End Call */}
      <div className="shrink-0 px-3.5 py-3 bg-white/90 backdrop-blur-md border-t border-purple-100/80 space-y-2.5">
        <form onSubmit={handleSendTextTurn}>
          <div className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-white border border-purple-200/80 focus-within:border-[#7C3AED] focus-within:ring-2 focus-within:ring-[#7C3AED]/20 transition-all">
            <input
              type="text"
              value={textInput}
              disabled={status !== 'connected'}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Type a message or speak live..."
              className="flex-1 min-w-0 px-2.5 py-1 bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={status !== 'connected' || !textInput.trim()}
              className={`p-2 rounded-xl shrink-0 transition-all cursor-pointer disabled:cursor-not-allowed ${
                textInput.trim() && status === 'connected'
                  ? 'bg-gradient-to-r from-[#FFD978] via-amber-400 to-amber-500 text-[#0B1221]'
                  : 'bg-slate-200 text-slate-400 opacity-70'
              }`}
              aria-label="Send message to Live Voice"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </div>
        </form>

        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleToggleMute}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer ${
              isMuted
                ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                : 'bg-gradient-to-r from-[#7C3AED] to-[#6366F1] text-white shadow-[0_6px_18px_rgba(124,58,237,0.35)] hover:brightness-105'
            }`}
          >
            {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
            <span>{isMuted ? 'Unmute' : 'Mute'}</span>
          </button>

          <button
            type="button"
            onClick={handleEndCall}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#0B1221] hover:bg-slate-800 text-white text-xs font-bold shadow-sm border border-[#FFD978]/40 transition-all cursor-pointer"
          >
            <PhoneOff className="w-3.5 h-3.5 text-[#FFD978]" />
            <span>End Call</span>
          </button>
        </div>
      </div>
    </div>
  );
}

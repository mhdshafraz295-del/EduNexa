import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  X,
  Flame,
  Clock,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Trophy,
  Sparkles,
  ArrowRight,
  Lock,
  Plus,
  Trash2,
  Settings2,
  Upload,
  FileText,
  ChevronDown,
} from 'lucide-react';
import { apiRequest } from '../../services/api';
import QuizTierAvatar, { getQuizTierMeta } from './QuizTierAvatar';

const QUESTION_SECONDS = 15;

function parseAnswerIndex(rawVal) {
  const clean = String(rawVal || '').trim().toUpperCase();
  if (!clean) return -1;
  const letter = clean.match(/^([A-D])\b|^\(?([A-D])\)?/)?.[1] || clean.match(/^([A-D])/)?.[1];
  if (letter) return letter.charCodeAt(0) - 65;
  const num = parseInt(clean, 10);
  if (!isNaN(num) && num >= 1 && num <= 4) return num - 1;
  return -1;
}

function parseCsvLine(line) {
  const cols = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cols.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cols.push(cur.trim());
  return cols;
}

/**
 * Parses UTF-8 plain text (Tamil, English, Sinhala) or CSV into up to 4 structured MCQs.
 * Supports:
 * - Plain text: "1. Question", "A) ... B) ... C) ... D) ...", "Answer: B", "Explanation: ...", "Subject: ..."
 * - CSV: question,optionA,optionB,optionC,optionD,answer[,subject[,explanation]]
 */
function parseBulkDailyQuizText(rawText) {
  const input = String(rawText || '').replace(/\r\n/g, '\n').trim();
  if (!input) return { questions: [], error: 'Paste questions or upload a .txt / .csv file first.' };

  const lines = input.split('\n').map((l) => l.trim()).filter(Boolean);

  // 1. Try CSV detection if lines have >= 5 commas and do not look like A)/B) blocks
  const looksLikeCsv =
    lines.length > 0 &&
    !input.match(/(?:^|\n)\s*[A-D][).]\s+/i) &&
    parseCsvLine(lines[0]).length >= 6;

  if (looksLikeCsv) {
    const parsed = [];
    for (let i = 0; i < lines.length && parsed.length < 4; i += 1) {
      const cols = parseCsvLine(lines[i]);
      if (cols.length < 6) continue;
      // Skip header row
      if (i === 0 && /question/i.test(cols[0]) && /option|answer/i.test(cols.join(' '))) continue;
      const question = cols[0];
      const options = [cols[1], cols[2], cols[3], cols[4]];
      const correctIndex = parseAnswerIndex(cols[5]);
      const subject = cols[6] || '';
      const explanation = cols[7] || '';
      if (question && options.every(Boolean) && correctIndex >= 0 && correctIndex <= 3) {
        parsed.push({ question, options, correctIndex, subject, explanation });
      }
    }
    if (parsed.length > 0) return { questions: parsed, error: '' };
  }

  // 2. Plain text block parser (supports Tamil, English, Sinhala, inline or multi-line options)
  const parsed = [];
  let current = null;

  const flushCurrent = () => {
    if (!current) return;
    const opts = current.options.map((o) => String(o || '').trim());
    if (current.question && opts.length === 4 && opts.every(Boolean) && current.correctIndex >= 0) {
      parsed.push({
        question: current.question.trim(),
        options: opts,
        correctIndex: current.correctIndex,
        subject: current.subject.trim(),
        explanation: current.explanation.trim(),
      });
    }
    current = null;
  };

  for (const line of lines) {
    if (parsed.length >= 4) break;

    // Answer line: Answer: B / Ans: B / Correct: B / விடை: B
    const ansMatch = line.match(/^(?:answer|ans|correct(?:\s*answer)?|விடை|பதில்)\s*[:=-]\s*(.+)$/i);
    if (ansMatch && current) {
      const idx = parseAnswerIndex(ansMatch[1]);
      if (idx >= 0) current.correctIndex = idx;
      continue;
    }

    // Explanation line
    const expMatch = line.match(/^(?:explanation|exp|விளக்கம்)\s*[:=-]\s*(.+)$/i);
    if (expMatch && current) {
      current.explanation = expMatch[1].trim();
      continue;
    }

    // Subject line
    const subMatch = line.match(/^(?:subject|பாடம்)\s*[:=-]\s*(.+)$/i);
    if (subMatch && current) {
      current.subject = subMatch[1].trim();
      continue;
    }

    // Inline multi-option line (e.g. "A) One  B) Two  C) Three  D) Four")
    const inlineOptMatches = [...line.matchAll(/(?:^|\s)\(?([A-Da-d])[).]\s+([^A-Da-d\n]+?)(?=(?:\s+\(?[A-Da-d][).]\s+)|$)/g)];
    if (inlineOptMatches.length >= 2 && current) {
      for (const m of inlineOptMatches) {
        const optIdx = m[1].toUpperCase().charCodeAt(0) - 65;
        if (optIdx >= 0 && optIdx <= 3) {
          current.options[optIdx] = m[2].trim();
        }
      }
      continue;
    }

    // Single option line: A) ... / A. ... / (A) ...
    const optMatch = line.match(/^\(?([A-Da-d])[).:]\s+(.+)$/);
    if (optMatch && current) {
      const optIdx = optMatch[1].toUpperCase().charCodeAt(0) - 65;
      if (optIdx >= 0 && optIdx <= 3) {
        current.options[optIdx] = optMatch[2].trim();
      }
      continue;
    }

    // New numbered question (e.g. "1. ..." / "Q1: ..." / "1) ...") or start of fresh block
    const qMatch = line.match(/^(?:Q\s*\d+\s*[:.)-]|\d+\s*[.):-])\s*(.+)$/i);
    if (qMatch || !current || (current.options.filter(Boolean).length === 4 && current.correctIndex >= 0)) {
      flushCurrent();
      if (parsed.length >= 4) break;
      current = {
        question: qMatch ? qMatch[1].trim() : line,
        options: ['', '', '', ''],
        correctIndex: -1,
        subject: '',
        explanation: '',
      };
    } else if (current && current.options.every((o) => !o)) {
      // Continuation of multi-line question text
      current.question = `${current.question} ${line}`;
    }
  }
  flushCurrent();

  if (parsed.length === 0) {
    return {
      questions: [],
      error: 'Could not detect valid questions. Use format: "1. Question", "A) ... B) ... C) ... D) ...", "Answer: B".',
    };
  }
  return { questions: parsed.slice(0, 4), error: '' };
}

const ANTI_COPY_STYLE = {
  WebkitUserSelect: 'none',
  MozUserSelect: 'none',
  msUserSelect: 'none',
  userSelect: 'none',
  WebkitTouchCallout: 'none',
};

/**
 * Daily Quiz + Streak Challenge Modal with strict Anti-Cheat (Tab-Switch / Window-Blur Lock)
 * and 15-second per-question countdown timer.
 */
export default function DailyQuizModal({
  open,
  canManage = false,
  userAvatarUrl,
  userName,
  onClose,
  onCompleted,
}) {
  const [modalTab, setModalTab] = useState('PLAY'); // 'PLAY' | 'MANAGE'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [challenge, setChallenge] = useState(null);
  const [manageQuestions, setManageQuestions] = useState([]);
  const [attempt, setAttempt] = useState(null);
  const [dailyStreak, setDailyStreak] = useState(0);

  // Admin Question Form State (Bulk Paste/Upload + Collapsible Single Question)
  const [bulkRawText, setBulkRawText] = useState('');
  const [bulkPreview, setBulkPreview] = useState([]);
  const [bulkError, setBulkError] = useState('');
  const [singleFormOpen, setSingleFormOpen] = useState(false);
  const bulkFileInputRef = useRef(null);
  const [qText, setQText] = useState('');
  const [qOptions, setQOptions] = useState(['', '', '', '']);
  const [qCorrectIndex, setQCorrectIndex] = useState(0);
  const [qSubject, setQSubject] = useState('');
  const [qExplanation, setQExplanation] = useState('');
  const [manageSaving, setManageSaving] = useState(false);
  const [manageNotice, setManageNotice] = useState('');

  // Quiz Session State
  const [started, setStarted] = useState(false);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [timeLeft, setTimeLeft] = useState(QUESTION_SECONDS);
  const [submitting, setSubmitting] = useState(false);
  const [currentResult, setCurrentResult] = useState(null); // { status, selectedOptionIndex, isCorrect, correctIndex }
  const [antiCheatNotice, setAntiCheatNotice] = useState('');

  // Refs to avoid duplicate triggers on visibilitychange + blur firing together
  const lockedIndexRef = useRef(null);

  const loadChallenge = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/community/daily-challenge');
      if (res.success && res.data) {
        setChallenge(res.data.challenge);
        setManageQuestions(Array.isArray(res.data.manageQuestions) ? res.data.manageQuestions : []);
        setAttempt(res.data.attempt);
        setDailyStreak(res.data.dailyStreak || 0);
        const nextIdx = res.data.attempt?.nextQuestionIndex || 0;
        setCurrentIdx(nextIdx);
        setStarted(false);
        setCurrentResult(null);
        setAntiCheatNotice('');
        lockedIndexRef.current = null;
      } else {
        setError(res.message || 'Unable to load daily challenge.');
      }
    } catch (err) {
      setError(err?.message || 'Unable to load daily challenge.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      loadChallenge();
    }
  }, [open, loadChallenge]);

  const handleParseBulkText = (textToParse = bulkRawText) => {
    const { questions: parsed, error: parseErr } = parseBulkDailyQuizText(textToParse);
    setBulkPreview(parsed);
    setBulkError(parseErr);
  };

  const handleBulkFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || '');
      setBulkRawText(content);
      handleParseBulkText(content);
    };
    reader.readAsText(file, 'UTF-8');
    e.target.value = '';
  };

  const handlePublishBulkQuestions = async () => {
    if (!canManage || manageSaving || bulkPreview.length === 0) return;
    setManageSaving(true);
    setManageNotice('');
    setBulkError('');
    try {
      const res = await apiRequest('/community/daily-challenge/bulk', {
        method: 'POST',
        body: JSON.stringify({ questions: bulkPreview }),
      });
      if (res.success) {
        setBulkRawText('');
        setBulkPreview([]);
        setManageNotice(`Published ${bulkPreview.length} question(s) to today's Daily Quiz!`);
        await loadChallenge();
      } else {
        setBulkError(res.message || 'Failed to publish questions.');
      }
    } catch (err) {
      setBulkError(err?.message || 'Failed to publish questions.');
    } finally {
      setManageSaving(false);
    }
  };

  const handleAddCustomQuestion = async (e) => {
    e.preventDefault();
    if (!canManage || manageSaving) return;
    const cleanQ = qText.trim();
    const cleanOpts = qOptions.map((o) => o.trim());
    if (!cleanQ || cleanOpts.some((o) => !o)) {
      setManageNotice('Please fill the question and all 4 options.');
      return;
    }
    setManageSaving(true);
    setManageNotice('');
    try {
      const res = await apiRequest('/community/daily-challenge', {
        method: 'POST',
        body: JSON.stringify({
          question: cleanQ,
          options: cleanOpts,
          correctIndex: qCorrectIndex,
          subject: qSubject.trim(),
          explanation: qExplanation.trim(),
        }),
      });
      if (res.success) {
        setQText('');
        setQOptions(['', '', '', '']);
        setQCorrectIndex(0);
        setQSubject('');
        setQExplanation('');
        setManageNotice('Question published to today’s Daily Quiz!');
        await loadChallenge();
      } else {
        setManageNotice(res.message || 'Failed to add question.');
      }
    } catch (err) {
      setManageNotice(err?.message || 'Failed to add question.');
    } finally {
      setManageSaving(false);
    }
  };

  const handleDeleteCustomQuestion = async (questionId) => {
    if (!canManage || !questionId || !window.confirm('Remove this question from today’s Daily Quiz?')) return;
    setManageSaving(true);
    setManageNotice('');
    try {
      const res = await apiRequest(`/community/daily-challenge/${encodeURIComponent(questionId)}`, {
        method: 'DELETE',
      });
      if (res.success) {
        setManageNotice('Question removed.');
        await loadChallenge();
      } else {
        setManageNotice(res.message || 'Failed to delete question.');
      }
    } catch (err) {
      setManageNotice(err?.message || 'Failed to delete question.');
    } finally {
      setManageSaving(false);
    }
  };

  const isQuestionActive = Boolean(
    open &&
      modalTab === 'PLAY' &&
      started &&
      challenge &&
      !attempt?.completedAt &&
      !currentResult &&
      currentIdx < (challenge.questions?.length || 0)
  );

  const submitAnswer = useCallback(
    async ({ selectedOptionIndex = null, disqualified = false, timedOut = false }) => {
      if (!challenge || submitting) return;
      if (lockedIndexRef.current === currentIdx) return;
      lockedIndexRef.current = currentIdx;
      setSubmitting(true);

      if (disqualified) {
        setAntiCheatNotice('Quiz locked: you left the screen during the question.');
      }

      try {
        const res = await apiRequest(`/community/daily-challenge/${challenge.id}/attempt`, {
          method: 'POST',
          body: JSON.stringify({
            questionIndex: currentIdx,
            selectedOptionIndex,
            disqualified,
            timedOut,
          }),
        });
        if (res.success && res.data) {
          setAttempt(res.data.attempt);
          if (typeof res.data.dailyStreak === 'number') {
            setDailyStreak(res.data.dailyStreak);
          }
          setCurrentResult(res.data.questionResult || { status: disqualified ? 'DISQUALIFIED' : 'TIMEOUT', isCorrect: false });
          if (res.data.attempt?.completedAt && onCompleted) {
            onCompleted({
              score: res.data.attempt.score,
              dailyStreak: res.data.dailyStreak ?? dailyStreak,
            });
          }
        }
      } catch (err) {
        setError(err?.message || 'Failed to submit answer.');
      } finally {
        setSubmitting(false);
      }
    },
    [challenge, currentIdx, submitting, onCompleted, dailyStreak]
  );

  // Per-question 15-second countdown timer
  useEffect(() => {
    if (!isQuestionActive) return;
    setTimeLeft(QUESTION_SECONDS);
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          submitAnswer({ timedOut: true });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isQuestionActive, currentIdx, submitAnswer]);

  // Strict Anti-Cheat: visibilitychange (tab switch/minimize) & window.blur (app switch)
  useEffect(() => {
    if (!isQuestionActive) return;

    const triggerAntiCheat = () => {
      if (lockedIndexRef.current === currentIdx) return;
      submitAnswer({ disqualified: true });
    };

    const handleVisibility = () => {
      if (document.hidden) triggerAntiCheat();
    };
    const handleBlur = () => {
      triggerAntiCheat();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
    };
  }, [isQuestionActive, currentIdx, submitAnswer]);

  if (!open) return null;

  const questions = challenge?.questions || [];
  const totalQuestions = questions.length || 4;
  const activeQuestion = questions[currentIdx] || null;
  const isCompleted = Boolean(attempt?.completedAt);
  const currentScore = attempt?.score || 0;
  const tierMeta = getQuizTierMeta(currentScore, dailyStreak);

  const handleNextQuestion = () => {
    setCurrentResult(null);
    setAntiCheatNotice('');
    lockedIndexRef.current = null;
    if (currentIdx + 1 < totalQuestions) {
      setCurrentIdx((i) => i + 1);
      setTimeLeft(QUESTION_SECONDS);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[85] bg-slate-950/75 flex items-center justify-center p-3 sm:p-4"
      onClick={() => {
        if (!isQuestionActive) onClose();
      }}
    >
      <div
        style={modalTab === 'PLAY' ? ANTI_COPY_STYLE : undefined}
        onContextMenu={modalTab === 'PLAY' ? (e) => e.preventDefault() : undefined}
        onCopy={modalTab === 'PLAY' ? (e) => e.preventDefault() : undefined}
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md max-h-[90vh] flex flex-col bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden ${
          modalTab === 'PLAY' ? 'select-none' : ''
        }`}
      >
        {/* Top Navy Header */}
        <div className="px-4 py-3 bg-[#0B1120] text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#F5B841]/15 border border-[#F5B841]/30 text-[#FFD978] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold truncate">Daily Quiz Challenge</h3>
              <p className="text-[11px] text-slate-400 truncate">
                {challenge?.title || '4 Questions • Unlock Glowing DP Ring'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-amber-500/20 border border-amber-400/30 text-[#FFD978] text-[11px] font-bold">
              <Flame className="w-3.5 h-3.5" />
              {dailyStreak}
            </span>
            {!isQuestionActive && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Daily Quiz"
                className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Moderator Tab Switcher (Play Quiz vs Manage Questions) */}
        {canManage && !isQuestionActive && (
          <div className="shrink-0 px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setModalTab('PLAY')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                modalTab === 'PLAY'
                  ? 'bg-[#0B1120] text-[#FFD978] shadow-2xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              Play Quiz
            </button>
            <button
              type="button"
              onClick={() => setModalTab('MANAGE')}
              className={`flex-1 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                modalTab === 'MANAGE'
                  ? 'bg-[#0B1120] text-[#FFD978] shadow-2xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>
                Manage ({challenge?.isCustom ? manageQuestions.length : 0}/4)
              </span>
            </button>
          </div>
        )}

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto overscroll-contain flex-1 min-h-0">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2.5 text-slate-500">
              <div className="w-6 h-6 border-2 border-slate-200 border-t-[#0B1120] rounded-full animate-spin" />
              <span className="text-xs font-medium">Loading today&apos;s challenge...</span>
            </div>
          ) : error ? (
            <div className="py-8 text-center space-y-3">
              <p className="text-xs text-rose-600 font-medium">{error}</p>
              <button
                type="button"
                onClick={loadChallenge}
                className="px-4 py-2 rounded-lg bg-[#0B1120] text-white text-xs font-semibold cursor-pointer"
              >
                Try Again
              </button>
            </div>
          ) : modalTab === 'MANAGE' && canManage ? (
            /* ADMIN-ONLY MANAGE QUESTIONS TAB (BULK PASTE / TXT-CSV UPLOAD + COLLAPSIBLE SINGLE FORM) */
            <div className="space-y-4">
              {manageNotice && (
                <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium">
                  {manageNotice}
                </div>
              )}

              {/* Scheduled Today List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Today&apos;s Quiz ({challenge?.isCustom ? manageQuestions.length : 0}/4 Custom)
                  </h4>
                  {!challenge?.isCustom && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                      Auto Fallback Active
                    </span>
                  )}
                </div>

                {challenge?.isCustom && manageQuestions.length > 0 && (
                  <div className="space-y-1.5">
                    {manageQuestions.map((mq, idx) => (
                      <div
                        key={mq.id || idx}
                        className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/90 flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                              Q{idx + 1}
                            </span>
                            {mq.subject && (
                              <span className="text-[10px] font-medium text-slate-500 truncate">
                                {mq.subject}
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-semibold text-slate-900 leading-snug break-words">
                            {mq.question}
                          </p>
                          <p className="text-[11px] text-emerald-700 truncate">
                            Answer: {mq.options?.[mq.correctIndex]}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={manageSaving}
                          onClick={() => handleDeleteCustomQuestion(mq.id)}
                          title="Delete Question"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* PRIMARY: Bulk Paste & .txt / .csv Upload */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/90 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-emerald-700" />
                    <span className="text-xs font-bold text-slate-900">Bulk Paste / Upload (1–4 Questions)</span>
                  </div>
                  <input
                    ref={bulkFileInputRef}
                    type="file"
                    accept=".txt,.csv,text/plain,text/csv"
                    onChange={handleBulkFileUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => bulkFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
                  >
                    <Upload className="w-3 h-3 text-emerald-700" />
                    <span>.txt / .csv</span>
                  </button>
                </div>

                <textarea
                  rows={5}
                  value={bulkRawText}
                  onChange={(e) => setBulkRawText(e.target.value)}
                  placeholder={`1. உங்கள் கேள்வி (Tamil / English / Sinhala)\nA) Option 1\nB) Option 2\nC) Option 3\nD) Option 4\nAnswer: B\nExplanation: Optional`}
                  className="w-full px-3 py-2 text-xs rounded-lg bg-white border border-slate-200 focus:outline-none focus:border-emerald-600 font-mono leading-relaxed"
                />

                {bulkError && (
                  <p className="text-[11px] text-rose-600 font-medium">{bulkError}</p>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleParseBulkText(bulkRawText)}
                    disabled={!bulkRawText.trim()}
                    className="flex-1 py-2 rounded-lg bg-[#0B1120] hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-40 transition-colors"
                  >
                    Parse &amp; Preview
                  </button>
                  {bulkPreview.length > 0 && (
                    <button
                      type="button"
                      disabled={manageSaving}
                      onClick={handlePublishBulkQuestions}
                      className="flex-1 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50 transition-colors"
                    >
                      {manageSaving ? 'Publishing...' : `Publish All (${bulkPreview.length})`}
                    </button>
                  )}
                </div>

                {/* Parsed Preview List */}
                {bulkPreview.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-slate-200/80">
                    <p className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-800">
                      Preview ({bulkPreview.length} detected)
                    </p>
                    {bulkPreview.map((pq, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-lg bg-white border border-emerald-200/80 space-y-1"
                      >
                        <p className="text-xs font-semibold text-slate-900 leading-snug">
                          {idx + 1}. {pq.question}
                        </p>
                        <div className="grid grid-cols-2 gap-1 text-[11px]">
                          {pq.options.map((o, oi) => (
                            <span
                              key={oi}
                              className={`px-1.5 py-0.5 rounded truncate ${
                                oi === pq.correctIndex
                                  ? 'bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200'
                                  : 'text-slate-600 bg-slate-50'
                              }`}
                            >
                              {String.fromCharCode(65 + oi)}) {o}
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* SECONDARY: Collapsible Single Question Form */}
              {(!challenge?.isCustom || manageQuestions.length < 4) && (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setSingleFormOpen((prev) => !prev)}
                    className="w-full px-3.5 py-2.5 bg-white hover:bg-slate-50 flex items-center justify-between text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Plus className="w-3.5 h-3.5 text-emerald-700" />
                      Add Single Question Manually
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 transition-transform ${
                        singleFormOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {singleFormOpen && (
                    <form onSubmit={handleAddCustomQuestion} className="p-3.5 pt-2 border-t border-slate-100 space-y-3 bg-white">
                      <div className="space-y-1">
                        <label className="block text-xs font-semibold text-slate-700">
                          Question (தமிழ் / English / Any Language) *
                        </label>
                        <textarea
                          rows={2}
                          value={qText}
                          onChange={(e) => setQText(e.target.value)}
                          placeholder="Enter question..."
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-emerald-600"
                          required
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-slate-700">
                          4 Options (Select correct answer) *
                        </label>
                        {qOptions.map((opt, idx) => (
                          <div key={idx} className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="dailyQuizCorrectOpt"
                              checked={qCorrectIndex === idx}
                              onChange={() => setQCorrectIndex(idx)}
                              className="accent-emerald-600 cursor-pointer shrink-0"
                            />
                            <input
                              type="text"
                              value={opt}
                              onChange={(e) =>
                                setQOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                              }
                              placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                              className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-emerald-600"
                              required
                            />
                          </div>
                        ))}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={qSubject}
                          onChange={(e) => setQSubject(e.target.value)}
                          placeholder="Subject (Optional)"
                          className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-emerald-600"
                        />
                        <input
                          type="text"
                          value={qExplanation}
                          onChange={(e) => setQExplanation(e.target.value)}
                          placeholder="Explanation (Optional)"
                          className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 focus:outline-none focus:border-emerald-600"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={manageSaving}
                        className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{manageSaving ? 'Publishing...' : 'Add Question'}</span>
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          ) : questions.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-800">No quiz published today yet</p>
              <p className="text-xs text-slate-500">Check back shortly once your teachers publish today&apos;s challenge.</p>
            </div>
          ) : isCompleted ? (
            /* COMPLETED SUMMARY SCREEN */
            <div className="text-center space-y-4 py-2">
              <div className="flex justify-center">
                <QuizTierAvatar
                  url={userAvatarUrl}
                  name={userName || 'You'}
                  size="lg"
                  dailyQuizScore={currentScore}
                  dailyStreak={dailyStreak}
                />
              </div>

              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                  <Trophy className="w-3.5 h-3.5 text-amber-600" />
                  <span>{tierMeta.label || 'Completed Today'}</span>
                </div>
                <h4 className="text-2xl font-bold text-[#0B1120] tracking-tight pt-1">
                  {currentScore} / {totalQuestions} Correct
                </h4>
                <p className="text-xs text-slate-500">
                  {currentScore >= 4
                    ? 'Perfect score! Your glowing Gold avatar ring is now live across Community Chat.'
                    : currentScore >= 2
                    ? 'Great job! Your Emerald/Cyan avatar ring is now live today.'
                    : currentScore === 1
                    ? 'Nice effort! Your Blue avatar ring is active today.'
                    : 'Come back tomorrow for a fresh 4-question challenge!'}
                </p>
                {attempt?.disqualifiedCount > 0 && (
                  <p className="text-[11px] text-rose-600 font-medium pt-1">
                    {attempt.disqualifiedCount} question(s) locked due to leaving the screen.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                  <p className="text-[10px] font-semibold uppercase text-slate-500">Today&apos;s Score</p>
                  <p className="text-lg font-bold text-[#0B1120]">{currentScore}/{totalQuestions}</p>
                </div>
                <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80">
                  <p className="text-[10px] font-semibold uppercase text-amber-800">Daily Streak</p>
                  <p className="text-lg font-bold text-amber-900 flex items-center justify-center gap-1">
                    <Flame className="w-4 h-4 text-amber-600" />
                    {dailyStreak} {dailyStreak === 1 ? 'Day' : 'Days'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2.5 rounded-xl bg-[#0B1120] hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                Back to Community Chat
              </button>
            </div>
          ) : !started ? (
            /* START SCREEN */
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                  <span>{challenge?.title}</span>
                  <span className="text-amber-700">{totalQuestions} Questions</span>
                </div>
                <div className="flex flex-wrap gap-2 text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200">
                    <Clock className="w-3 h-3 text-emerald-600" />
                    {QUESTION_SECONDS}s per question
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200">
                    <Trophy className="w-3 h-3 text-amber-500" />
                    4/4 = Glowing Gold DP
                  </span>
                </div>
              </div>

              {/* Anti-Cheat Warning */}
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200/80 flex items-start gap-2.5 text-xs text-amber-900">
                <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-semibold">Anti-Cheat Focus Mode Active</p>
                  <p className="text-[11px] text-amber-800 leading-relaxed">
                    Switching tabs, minimizing the browser, or leaving the screen immediately locks
                    and disqualifies the active question.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setStarted(true);
                  setTimeLeft(QUESTION_SECONDS);
                  lockedIndexRef.current = null;
                }}
                className="w-full py-2.5 rounded-xl bg-[#F5B841] hover:bg-[#eab035] text-[#0B1120] font-semibold text-sm flex items-center justify-center gap-2 shadow-xs cursor-pointer transition-all active:scale-[0.98]"
              >
                <span>{currentIdx > 0 ? `Resume Question ${currentIdx + 1}` : 'Start Quiz'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : activeQuestion ? (
            /* ACTIVE QUESTION SCREEN */
            <div className="space-y-4">
              {/* Progress & Timer Bar */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-600">
                    Question {currentIdx + 1} of {totalQuestions}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono font-bold text-xs ${
                      timeLeft <= 5 && !currentResult
                        ? 'bg-rose-100 text-rose-700 animate-pulse'
                        : 'bg-slate-100 text-slate-800'
                    }`}
                  >
                    <Clock className="w-3 h-3" />
                    {timeLeft}s
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      timeLeft <= 5 ? 'bg-rose-500' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${(timeLeft / QUESTION_SECONDS) * 100}%` }}
                  />
                </div>
              </div>

              {/* Anti-Cheat Disqualification Banner */}
              {(antiCheatNotice || currentResult?.status === 'DISQUALIFIED') && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2 text-xs text-rose-800 font-medium">
                  <Lock className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>
                    {antiCheatNotice || 'Quiz locked: you left the screen during the question.'}
                  </span>
                </div>
              )}

              {/* Question Text */}
              <p className="text-[15px] font-semibold text-[#0B1120] leading-snug">
                {activeQuestion.question}
              </p>

              {/* Options */}
              <div className="space-y-2">
                {(activeQuestion.options || []).map((optText, idx) => {
                  const isLocked = Boolean(currentResult || submitting);
                  const isSelected = currentResult?.selectedOptionIndex === idx;
                  const isCorrectOpt = currentResult?.correctIndex === idx;

                  let btnStyle =
                    'bg-white border-slate-200 text-slate-800 hover:border-slate-400 hover:bg-slate-50';
                  if (currentResult) {
                    if (isCorrectOpt) {
                      btnStyle = 'bg-emerald-50 border-emerald-500 text-emerald-900 font-semibold';
                    } else if (isSelected && !currentResult.isCorrect) {
                      btnStyle = 'bg-rose-50 border-rose-400 text-rose-800';
                    } else {
                      btnStyle = 'bg-slate-50 border-slate-200 text-slate-400 opacity-75';
                    }
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={isLocked}
                      onClick={() => submitAnswer({ selectedOptionIndex: idx })}
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-sm transition-all flex items-center justify-between gap-2 ${btnStyle} ${
                        isLocked ? 'cursor-default' : 'cursor-pointer active:scale-[0.99]'
                      }`}
                    >
                      <span>{optText}</span>
                      {currentResult && isCorrectOpt && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      )}
                      {currentResult && isSelected && !currentResult.isCorrect && (
                        <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Next / Finish Action */}
              {currentResult && (
                <button
                  type="button"
                  onClick={handleNextQuestion}
                  className="w-full py-2.5 rounded-xl bg-[#0B1120] hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <span>
                    {currentIdx + 1 < totalQuestions ? 'Next Question' : 'View Results'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

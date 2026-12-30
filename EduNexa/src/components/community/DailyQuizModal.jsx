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
} from 'lucide-react';
import { apiRequest } from '../../services/api';
import QuizTierAvatar, { getQuizTierMeta } from './QuizTierAvatar';

const QUESTION_SECONDS = 15;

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

  // Admin / Teacher Question Form State (Full UTF-8 Tamil / English / Sinhala)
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
            /* ADMIN / TEACHER MANAGE QUESTIONS TAB (TAMIL / ENGLISH / SINHALA UTF-8) */
            <div className="space-y-4">
              {manageNotice && (
                <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-medium">
                  {manageNotice}
                </div>
              )}

              {/* Scheduled Today List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Today&apos;s Questions ({challenge?.isCustom ? manageQuestions.length : 0}/4 Custom)
                  </h4>
                  {!challenge?.isCustom && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                      Auto Fallback Active
                    </span>
                  )}
                </div>

                {challenge?.isCustom && manageQuestions.length > 0 ? (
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
                ) : (
                  <p className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-xl p-3">
                    Add your first custom question below (supports தமிழ், English, සිංහල) to replace the default set for today.
                  </p>
                )}
              </div>

              {/* Add Question Form */}
              {(!challenge?.isCustom || manageQuestions.length < 4) && (
                <form onSubmit={handleAddCustomQuestion} className="space-y-3 pt-2 border-t border-slate-100">
                  <div className="space-y-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      New Question (தமிழ் / English / Any Language) *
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
                      4 Answer Options (Select the correct one) *
                    </label>
                    {qOptions.map((opt, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="dailyQuizCorrectOpt"
                          checked={qCorrectIndex === idx}
                          onChange={() => setQCorrectIndex(idx)}
                          className="accent-emerald-600 cursor-pointer shrink-0"
                          title={`Mark Option ${idx + 1} as correct`}
                        />
                        <input
                          type="text"
                          value={opt}
                          onChange={(e) =>
                            setQOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                          }
                          placeholder={`Option ${idx + 1}`}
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
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{manageSaving ? 'Publishing...' : 'Add Question to Today’s Quiz'}</span>
                  </button>
                </form>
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

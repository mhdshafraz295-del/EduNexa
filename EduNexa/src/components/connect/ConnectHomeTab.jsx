import React, { useState } from 'react';
import {
  CONNECT_URGENT_BATCHES,
  CONNECT_CHEAT_SHEETS,
  CONNECT_DAILY_QUIZ,
} from './connectMockData';
import {
  Radio,
  Flame,
  Calendar,
  MapPin,
  Bookmark,
  Check,
  X,
  Trophy,
  BookOpen,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';

export default function ConnectHomeTab({
  reservedSeats,
  onToggleReserveSeat,
  savedSheets,
  onToggleSaveSheet,
  quizStreak,
  quizCompletedToday,
  onCompleteDailyQuiz,
}) {
  const [amaJoined, setAmaJoined] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizIdx, setQuizIdx] = useState(0);
  const [selectedAns, setSelectedAns] = useState(null);
  const [score, setScore] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);
  const [expandedSheetId, setExpandedSheetId] = useState(null);

  // Days until August 2027 A/L Exam
  const examTarget = new Date('2027-08-02T08:30:00+05:30').getTime();
  const daysToExam = Math.max(0, Math.ceil((examTarget - Date.now()) / (1000 * 60 * 60 * 24)));

  const handleOpenQuiz = () => {
    setQuizIdx(0);
    setSelectedAns(null);
    setScore(0);
    setQuizFinished(false);
    setQuizOpen(true);
  };

  const handlePickOption = (optIdx) => {
    if (selectedAns !== null) return;
    setSelectedAns(optIdx);
    const currentQ = CONNECT_DAILY_QUIZ[quizIdx];
    const isCorrect = optIdx === currentQ.correctIndex;
    const nextScore = isCorrect ? score + 1 : score;
    if (isCorrect) setScore(nextScore);

    setTimeout(() => {
      if (quizIdx + 1 < CONNECT_DAILY_QUIZ.length) {
        setQuizIdx((prev) => prev + 1);
        setSelectedAns(null);
      } else {
        setQuizFinished(true);
        onCompleteDailyQuiz?.();
      }
    }, 550);
  };

  const currentQuestion = CONNECT_DAILY_QUIZ[quizIdx];

  return (
    <div className="space-y-4">
      {/* 1. Pinned Weekly Live Teacher AMA / Past Paper Clinic Banner */}
      <div className="rounded-2xl bg-[#0F172A] text-white p-4 border border-slate-800 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#F5B700] opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#F5B700]" />
            </span>
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#F5B700]">
              TONIGHT 8 PM • PAST PAPER CLINIC
            </span>
          </div>
          <Radio className="w-4 h-4 text-slate-400" />
        </div>

        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-black tracking-tight text-white">
              Weekly Live Teacher AMA
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              2023–2025 A/L Structured Q&amp;A with Dr. Kavinda &amp; Eng. Sivakumar
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAmaJoined((v) => !v)}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold shrink-0 transition-all active:scale-95 ${
              amaJoined
                ? 'bg-emerald-500 text-white'
                : 'bg-[#F5B700] hover:bg-[#e5ab00] text-[#0F172A]'
            }`}
          >
            {amaJoined ? 'Joined ✓' : 'Join'}
          </button>
        </div>
      </div>

      {/* 2. Exam Countdown & Daily Quiz Streak Card */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-[#0F172A] text-[11px] font-extrabold">
              <Calendar className="w-3 h-3 text-[#5B21B6]" />
              A/L 2027 • {daysToExam}d left
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F5B700]/15 text-[#8A6500] border border-[#F5B700]/35 text-[11px] font-extrabold">
              <Flame className="w-3 h-3 text-[#D99B00]" />
              {quizStreak}-Day Streak
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black text-slate-900">Daily 5-Min Revision Quiz</h3>
            <p className="text-xs text-slate-500">
              {quizCompletedToday
                ? 'Today’s 3-question streak completed! Practice again anytime.'
                : 'Answer 3 quick exam MCQs to keep your streak alive.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenQuiz}
            className="px-3.5 py-2 rounded-xl bg-[#5B21B6] hover:bg-[#4C1D95] text-white text-xs font-bold shrink-0 transition-colors"
          >
            {quizCompletedToday ? 'Replay Quiz' : 'Take 5-Min Quiz'}
          </button>
        </div>
      </div>

      {/* 3. Open Seat / Urgent Batch Alerts */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Open Seat • Urgent Batch Alerts
          </h3>
          <span className="text-[11px] font-bold text-[#5B21B6]">1-Tap Reserve</span>
        </div>

        {CONNECT_URGENT_BATCHES.map((batch) => {
          const isReserved = reservedSeats.includes(batch.id);
          const displaySeats = Math.max(1, batch.seatsLeft - (isReserved ? 1 : 0));

          return (
            <div
              key={batch.id}
              className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 mb-1">
                    <span className="px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-extrabold">
                      {displaySeats} seats left
                    </span>
                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">
                      <MapPin className="w-2.5 h-2.5" />
                      {batch.district}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[10px] font-bold">
                      {batch.medium}
                    </span>
                  </div>
                  <h4 className="text-sm font-extrabold text-slate-900 leading-snug">
                    {batch.title}
                  </h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {batch.tutorName} • {batch.time}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-xs font-extrabold text-slate-900">{batch.fee}</span>
                <button
                  type="button"
                  onClick={() => onToggleReserveSeat?.(batch.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all active:scale-95 ${
                    isReserved
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-[#0F172A] hover:bg-slate-800 text-white'
                  }`}
                >
                  {isReserved ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Seat Reserved</span>
                    </>
                  ) : (
                    <span>Reserve Seat</span>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* 4. Subject-Wise Quick Formula / Cheat Sheets */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Quick Formula &amp; Cheat Sheets
          </h3>
          <span className="text-[11px] font-bold text-slate-400">Saves to Profile</span>
        </div>

        {CONNECT_CHEAT_SHEETS.map((sheet) => {
          const isSaved = savedSheets.includes(sheet.id);
          const isExpanded = expandedSheetId === sheet.id;

          return (
            <div
              key={sheet.id}
              className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setExpandedSheetId(isExpanded ? null : sheet.id)}
                  className="text-left flex-1 min-w-0"
                >
                  <div className="flex items-center gap-1.5 mb-1">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 text-[10px] font-extrabold">
                      <BookOpen className="w-2.5 h-2.5 text-[#5B21B6]" />
                      {sheet.subject}
                    </span>
                    <span className="text-[10px] font-bold text-slate-400">{sheet.level}</span>
                  </div>
                  <h4 className="text-sm font-extrabold text-slate-900 leading-snug">
                    {sheet.title}
                  </h4>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleSaveSheet?.(sheet.id)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border shrink-0 transition-colors ${
                    isSaved
                      ? 'bg-[#F5B700]/20 border-[#F5B700]/50 text-[#7A5900]'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-[#D99B00] text-[#D99B00]' : ''}`} />
                  <span>{isSaved ? 'Saved' : 'Save'}</span>
                </button>
              </div>

              <ul className="space-y-1 bg-slate-50 rounded-xl p-2.5 border border-slate-100 text-[11px] font-mono text-slate-700">
                {(isExpanded ? sheet.bullets : sheet.bullets.slice(0, 2)).map((line, i) => (
                  <li key={i} className="leading-relaxed">
                    • {line}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      {/* Interactive 3-Question Daily Quiz Modal */}
      {quizOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="bg-[#0F172A] text-white px-4 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#F5B700]" />
                <span className="text-xs font-extrabold uppercase tracking-wider">
                  5-Min Daily Quiz
                </span>
              </div>
              <button
                type="button"
                onClick={() => setQuizOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white"
                aria-label="Close quiz"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5">
              {quizFinished ? (
                <div className="text-center space-y-3 py-2">
                  <div className="w-14 h-14 mx-auto rounded-full bg-[#F5B700]/20 text-[#B48200] flex items-center justify-center">
                    <Trophy className="w-7 h-7" />
                  </div>
                  <h4 className="text-lg font-black text-slate-900">
                    You scored {score} / {CONNECT_DAILY_QUIZ.length}!
                  </h4>
                  <p className="text-xs text-slate-600">
                    Your Daily Quiz Streak is now <strong>{quizStreak} days</strong>. Keep it up!
                  </p>
                  <button
                    type="button"
                    onClick={() => setQuizOpen(false)}
                    className="w-full py-2.5 rounded-xl bg-[#0F172A] text-white font-bold text-xs"
                  >
                    Back to Home
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                    <span>{currentQuestion.subject}</span>
                    <span>
                      Question {quizIdx + 1} / {CONNECT_DAILY_QUIZ.length}
                    </span>
                  </div>
                  <h4 className="text-sm font-extrabold text-slate-900 leading-snug">
                    {currentQuestion.question}
                  </h4>
                  <div className="space-y-2">
                    {currentQuestion.options.map((opt, i) => {
                      const isPicked = selectedAns === i;
                      const isRight = i === currentQuestion.correctIndex;
                      let btnStyle = 'bg-slate-50 border-slate-200 text-slate-800 hover:border-slate-400';
                      if (selectedAns !== null) {
                        if (isRight) btnStyle = 'bg-emerald-50 border-emerald-400 text-emerald-900';
                        else if (isPicked) btnStyle = 'bg-rose-50 border-rose-400 text-rose-900';
                      }
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => handlePickOption(i)}
                          className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-between transition-colors ${btnStyle}`}
                        >
                          <span>{opt}</span>
                          {selectedAns !== null && isRight && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import React, { useState } from 'react';
import { CONNECT_CHEAT_SHEETS, CONNECT_TUTORS } from './connectMockData';
import {
  User,
  BadgeCheck,
  PlayCircle,
  ExternalLink,
  Bookmark,
  BookOpen,
  Trash2,
  RefreshCw,
  RotateCcw,
  Flame,
} from 'lucide-react';

export default function ConnectProfileTab({
  savedSheets,
  onToggleSaveSheet,
  quizStreak,
  bookedDemosCount,
  reservedSeatsCount,
  onReplayOnboarding,
  onReplaySplash,
}) {
  const [previewRole, setPreviewRole] = useState('student'); // 'student' | 'tutor'
  const savedSheetItems = CONNECT_CHEAT_SHEETS.filter((s) => savedSheets.includes(s.id));
  const featuredTutor = CONNECT_TUTORS[0];

  return (
    <div className="space-y-4">
      {/* 1. Mini-Profile Header Card */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-[#0F172A] text-[#F5B700] flex items-center justify-center shrink-0">
              <User className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-black text-slate-900 truncate">
                  {previewRole === 'student' ? 'A/L Student Preview' : featuredTutor.name}
                </h2>
                {previewRole === 'tutor' && (
                  <BadgeCheck className="w-4 h-4 text-[#5B21B6] shrink-0" />
                )}
              </div>
              <p className="text-xs text-slate-500 truncate">
                {previewRole === 'student'
                  ? 'Colombo District • Guest Connect Profile'
                  : `${featuredTutor.subject} • ${featuredTutor.district}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 border border-slate-200 text-[10px] font-extrabold shrink-0">
            <button
              type="button"
              onClick={() => setPreviewRole('student')}
              className={`px-2 py-1 rounded-md transition-colors ${
                previewRole === 'student' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
            >
              Student
            </button>
            <button
              type="button"
              onClick={() => setPreviewRole('tutor')}
              className={`px-2 py-1 rounded-md transition-colors ${
                previewRole === 'tutor' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
              }`}
            >
              Tutor
            </button>
          </div>
        </div>

        {/* Compact Stats Row */}
        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-center">
          <div className="rounded-xl bg-slate-50 py-2 px-1">
            <p className="text-sm font-black text-slate-900 inline-flex items-center gap-1">
              <Flame className="w-3.5 h-3.5 text-[#D99B00]" />
              {quizStreak}
            </p>
            <p className="text-[10px] font-bold text-slate-500">Day Streak</p>
          </div>
          <div className="rounded-xl bg-slate-50 py-2 px-1">
            <p className="text-sm font-black text-slate-900">{bookedDemosCount + reservedSeatsCount}</p>
            <p className="text-[10px] font-bold text-slate-500">Bookings</p>
          </div>
          <div className="rounded-xl bg-slate-50 py-2 px-1">
            <p className="text-sm font-black text-slate-900">{savedSheetItems.length}</p>
            <p className="text-[10px] font-bold text-slate-500">Saved Sheets</p>
          </div>
        </div>
      </div>

      {/* 2. Verified Tutor 1-Min Video Portfolio Card (External YouTube Link — Zero Storage Cost) */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[#F5B700]/15 text-[#B48200] flex items-center justify-center">
              <PlayCircle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-black text-slate-900">Verified Tutor 1-Min Video Portfolio</h3>
              <p className="text-[11px] text-slate-500">Hosted externally (YouTube / Drive) • Zero storage cost</p>
            </div>
          </div>
        </div>

        <a
          href={featuredTutor.videoPortfolioUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white transition-colors"
        >
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-white truncate">
              {featuredTutor.name} — Sample 1-Min Teaching Intro
            </p>
            <p className="text-[11px] text-[#F5B700] font-semibold mt-0.5">
              Watch on YouTube • {featuredTutor.subject}
            </p>
          </div>
          <ExternalLink className="w-4 h-4 text-[#F5B700] shrink-0" />
        </a>
      </div>

      {/* 3. Offline Saved Cheat Sheet Library */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bookmark className="w-4 h-4 text-[#D99B00] fill-[#F5B700]" />
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
              Saved Cheat Sheet Library
            </h3>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
            Offline Ready
          </span>
        </div>

        {savedSheetItems.length === 0 ? (
          <p className="text-xs text-slate-500 bg-slate-50 rounded-xl p-3.5 border border-slate-100">
            No cheat sheets saved yet. Tap <strong>Save</strong> on any Quick Formula card in the{' '}
            <strong>Home</strong> tab to keep it here for offline revision.
          </p>
        ) : (
          <div className="space-y-2.5">
            {savedSheetItems.map((sheet) => (
              <div
                key={sheet.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#5B21B6]">
                      <BookOpen className="w-3 h-3" />
                      {sheet.subject} • {sheet.level}
                    </span>
                    <h4 className="text-xs font-extrabold text-slate-900 mt-0.5">{sheet.title}</h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleSaveSheet?.(sheet.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                    title="Remove from saved library"
                    aria-label={`Remove ${sheet.title}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <ul className="space-y-0.5 text-[11px] font-mono text-slate-700">
                  {sheet.bullets.map((line, i) => (
                    <li key={i}>• {line}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. Testing Controls */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          App Preview Controls
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onReplayOnboarding}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#5B21B6]" />
            <span>Replay Onboarding</span>
          </button>
          <button
            type="button"
            onClick={onReplaySplash}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#D99B00]" />
            <span>Replay Splash</span>
          </button>
        </div>
      </div>
    </div>
  );
}

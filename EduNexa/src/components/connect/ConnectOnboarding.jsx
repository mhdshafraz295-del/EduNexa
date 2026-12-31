import React, { useState } from 'react';
import { Search, CalendarCheck, Trophy, ArrowRight } from 'lucide-react';

const SLIDES = [
  {
    key: 'discover',
    title: 'Find Top Rated Tutors',
    description:
      'Discover verified subject tutors across all 25 districts of Sri Lanka — filtered by grade, syllabus, medium, and ratings.',
    icon: Search,
    circleClass: 'bg-[#5B21B6]/10 text-[#5B21B6] border-[#5B21B6]/20',
    accentDot: 'bg-[#5B21B6]',
  },
  {
    key: 'demos',
    title: 'Book Sessions & Free Demos',
    description:
      'Try 15-minute free demo slots before committing. Choose live online classes or physical home & hall sessions near you.',
    icon: CalendarCheck,
    circleClass: 'bg-[#F5B700]/15 text-[#B48200] border-[#F5B700]/35',
    accentDot: 'bg-[#F5B700]',
  },
  {
    key: 'achieve',
    title: 'Learn & Achieve',
    description:
      'Stay ahead with exam countdowns, daily quiz streaks, quick revision cheat sheets, and direct tutor guidance.',
    icon: Trophy,
    circleClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    accentDot: 'bg-[#5B21B6]',
  },
];

/**
 * First-time 3-slide onboarding for EduNexa Connect (/connect).
 * Completely isolated from SaaS auth/tenant state.
 */
export default function ConnectOnboarding({ onComplete }) {
  const [index, setIndex] = useState(0);
  const current = SLIDES[index] || SLIDES[0];
  const Icon = current.icon;
  const isLast = index === SLIDES.length - 1;

  const handleNext = () => {
    if (isLast) {
      onComplete?.();
    } else {
      setIndex((prev) => Math.min(SLIDES.length - 1, prev + 1));
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#F8FAFC] flex justify-center">
      <div className="w-full md:max-w-md min-h-screen bg-white md:border-x md:border-slate-200 md:shadow-sm flex flex-col justify-between px-6 py-8">
        {/* Top bar */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <img
              src="/icons/connect-icon-192.png"
              alt="EduNexa Connect"
              className="w-8 h-8 rounded-lg border border-[#F5B700]/40"
            />
            <span className="text-sm font-black tracking-tight text-[#0F172A]">
              EduNexa <span className="text-[#D99B00]">Connect</span>
            </span>
          </div>

          {!isLast && (
            <button
              type="button"
              onClick={() => onComplete?.()}
              className="text-xs font-bold text-slate-500 hover:text-[#0F172A] px-2.5 py-1.5 rounded-lg hover:bg-slate-100 transition-colors"
            >
              Skip
            </button>
          )}
        </div>

        {/* Center slide visual & copy */}
        <div className="flex-1 flex flex-col items-center justify-center text-center py-10">
          <div
            className={`w-28 h-28 rounded-full border flex items-center justify-center shadow-xs transition-all duration-300 ${current.circleClass}`}
          >
            <Icon className="w-12 h-12 stroke-[1.75]" />
          </div>

          <h2 className="mt-8 text-2xl font-black tracking-tight text-[#0F172A]">
            {current.title}
          </h2>
          <p className="mt-3 text-sm text-slate-600 leading-relaxed max-w-xs">
            {current.description}
          </p>

          {/* Horizontal elongated pill dot indicators */}
          <div className="mt-8 flex items-center justify-center gap-2" aria-label="Onboarding progress">
            {SLIDES.map((s, i) => {
              const active = i === index;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setIndex(i)}
                  aria-label={`Go to slide ${i + 1}: ${s.title}`}
                  className={`h-2 rounded-full transition-all duration-300 ${
                    active ? `w-7 ${s.accentDot}` : 'w-2 bg-slate-200 hover:bg-slate-300'
                  }`}
                />
              );
            })}
          </div>
        </div>

        {/* Bottom action buttons */}
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleNext}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-[#0F172A] hover:bg-slate-800 text-white font-bold text-sm shadow-xs transition-all active:scale-[0.98]"
          >
            <span>{isLast ? 'Get Started' : 'Next'}</span>
            <ArrowRight className="w-4 h-4 text-[#F5B700]" />
          </button>

          {!isLast && (
            <button
              type="button"
              onClick={() => onComplete?.()}
              className="w-full py-2.5 rounded-xl text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors"
            >
              Skip for now
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

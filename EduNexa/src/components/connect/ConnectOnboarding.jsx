import React, { useState } from 'react';
import { Search, MessageSquare, Users, ArrowRight } from 'lucide-react';

const SLIDES = [
  {
    key: 'discover',
    title: 'Find Teachers in Your District',
    description:
      'Browse teachers across all 25 districts of Sri Lanka by subject, medium (Tamil, Sinhala, English), and class mode.',
    icon: Search,
  },
  {
    key: 'connect',
    title: 'Message & Book Directly',
    description:
      'Chat directly with teachers, confirm class schedules, and book online or physical sessions in one place.',
    icon: MessageSquare,
  },
  {
    key: 'teach',
    title: 'Built for Teachers & Students',
    description:
      'Create a student profile to start learning, or publish your teacher profile with your photo, subjects, and fees.',
    icon: Users,
  },
];

export default function ConnectOnboarding({ onComplete }) {
  const [index, setIndex] = useState(0);
  const current = SLIDES[index] || SLIDES[0];
  const Icon = current.icon;
  const isLast = index === SLIDES.length - 1;

  const handleNext = () => {
    if (isLast) onComplete?.();
    else setIndex((prev) => Math.min(SLIDES.length - 1, prev + 1));
  };

  return (
    <div className="min-h-screen w-full bg-[#F8FAFC] flex justify-center">
      <div className="w-full md:max-w-md min-h-screen bg-white md:border-x md:border-slate-200 flex flex-col justify-between px-6 py-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <img
              src="/icons/connect-icon-192.png"
              alt="EduNexa Connect"
              className="w-8 h-8 rounded-lg border border-slate-200"
            />
            <span className="text-sm font-bold tracking-tight text-[#0F172A]">
              EduNexa Connect
            </span>
          </div>

          {!isLast && (
            <button
              type="button"
              onClick={() => onComplete?.()}
              className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A] px-2.5 py-1.5 rounded-lg hover:bg-slate-100 transition-colors"
            >
              Skip
            </button>
          )}
        </div>

        <div className="flex-1 flex flex-col items-center justify-center text-center py-10">
          <div className="w-24 h-24 rounded-full bg-[#F8FAFC] border border-slate-200 text-[#0F172A] flex items-center justify-center">
            <Icon className="w-10 h-10 stroke-[1.75]" />
          </div>

          <h2 className="mt-8 text-2xl font-bold tracking-tight text-[#0F172A]">
            {current.title}
          </h2>
          <p className="mt-3 text-sm text-[#64748B] leading-relaxed max-w-xs">
            {current.description}
          </p>

          <div className="mt-8 flex items-center justify-center gap-2" aria-label="Onboarding progress">
            {SLIDES.map((s, i) => {
              const active = i === index;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setIndex(i)}
                  aria-label={`Slide ${i + 1}: ${s.title}`}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    active ? 'w-6 bg-[#0F172A]' : 'w-1.5 bg-slate-200 hover:bg-slate-300'
                  }`}
                />
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={handleNext}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-white font-semibold text-sm transition-colors active:scale-[0.99]"
          >
            <span>{isLast ? 'Get Started' : 'Next'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          {!isLast && (
            <button
              type="button"
              onClick={() => onComplete?.()}
              className="w-full py-2 rounded-xl text-xs font-semibold text-[#64748B] hover:text-[#0F172A] transition-colors"
            >
              Skip for now
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

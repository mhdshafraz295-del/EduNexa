import React, { useEffect, useState } from 'react';

/**
 * Native-feel isolated Splash Screen for EduNexa Connect (/connect).
 * Completely decoupled from any SaaS auth, tenant, or subscription state.
 */
export default function ConnectSplashScreen({ onComplete, durationMs = 1650 }) {
  const [phase, setPhase] = useState('enter'); // 'enter' | 'visible' | 'exit'

  useEffect(() => {
    const rafId = requestAnimationFrame(() => setPhase('visible'));

    const exitTimer = setTimeout(() => {
      setPhase('exit');
    }, Math.max(800, durationMs - 320));

    const doneTimer = setTimeout(() => {
      onComplete?.();
    }, durationMs);

    return () => {
      cancelAnimationFrame(rafId);
      clearTimeout(exitTimer);
      clearTimeout(doneTimer);
    };
  }, [durationMs, onComplete]);

  const handleSkip = () => {
    setPhase('exit');
    setTimeout(() => onComplete?.(), 180);
  };

  return (
    <div
      onClick={handleSkip}
      role="status"
      aria-label="Loading EduNexa Connect"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-between bg-white px-6 py-12 select-none cursor-pointer transition-opacity duration-300 ease-out ${
        phase === 'exit' ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* Top subtle ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-72 h-72 rounded-full bg-[#F5B700]/15 blur-3xl"
      />

      <div className="h-6" />

      {/* Center Brand Lockup */}
      <div className="relative flex flex-col items-center text-center">
        <div
          className={`relative rounded-[28px] p-1 bg-gradient-to-br from-[#FFD966] via-[#F5B700] to-[#D99B00] shadow-[0_18px_45px_rgba(245,183,0,0.32)] transition-all duration-500 ease-out ${
            phase === 'enter' ? 'scale-75 opacity-0 translate-y-3' : 'scale-100 opacity-100 translate-y-0'
          }`}
        >
          <img
            src="/icons/connect-logo.png"
            alt="EduNexa Connect"
            className="w-28 h-28 sm:w-32 sm:h-32 rounded-[24px] object-cover block"
          />
        </div>

        <div
          className={`mt-6 transition-all duration-500 delay-100 ease-out ${
            phase === 'enter' ? 'opacity-0 translate-y-3' : 'opacity-100 translate-y-0'
          }`}
        >
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#0B1120]">
            EduNexa <span className="text-[#D99B00]">Connect</span>
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm font-medium text-slate-500 max-w-xs">
            Verified Tutors &amp; Students Across All 25 Districts of Sri Lanka
          </p>
        </div>

        {/* Sleek native progress bar */}
        <div className="mt-8 w-36 h-1 rounded-full bg-slate-100 overflow-hidden">
          <div
            className={`h-full rounded-full bg-[#F5B700] transition-all ease-out ${
              phase === 'enter' ? 'w-0 duration-300' : 'w-full duration-[1250ms]'
            }`}
          />
        </div>
      </div>

      {/* Bottom micro-footer */}
      <div
        className={`text-center transition-opacity duration-500 delay-150 ${
          phase === 'enter' ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <p className="text-[11px] font-semibold tracking-wide uppercase text-slate-400">
          Tap anywhere to continue
        </p>
      </div>
    </div>
  );
}

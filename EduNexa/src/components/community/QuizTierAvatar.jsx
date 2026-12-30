import React from 'react';
import ProtectedCommunityImage from './ProtectedCommunityImage';

const SIZE_CLASSES = {
  xs: { outer: 'w-6 h-6', inner: 'w-full h-full', text: 'text-[10px]', pad: 'p-[1.5px]' },
  sm: { outer: 'w-7 h-7', inner: 'w-full h-full', text: 'text-[11px]', pad: 'p-[2px]' },
  md: { outer: 'w-10 h-10', inner: 'w-full h-full', text: 'text-xs', pad: 'p-[2px]' },
  lg: { outer: 'w-14 h-14', inner: 'w-full h-full', text: 'text-sm', pad: 'p-[2.5px]' },
};

export function getQuizTierMeta(dailyQuizScore = 0, dailyStreak = 0) {
  const score = Number(dailyQuizScore) || 0;
  const streak = Number(dailyStreak) || 0;
  if (score >= 4 || streak >= 7) {
    return {
      tier: 'GOLD',
      label: score >= 4 ? '4/4 Gold Scholar' : `${streak}-Day Gold Streak`,
      ringClass: 'quiz-ring-gold',
    };
  }
  if (score >= 2) {
    return {
      tier: 'EMERALD',
      label: `${score}/4 Emerald Tier`,
      ringClass: 'bg-gradient-to-tr from-emerald-500 via-teal-400 to-cyan-400',
    };
  }
  if (score === 1) {
    return {
      tier: 'BLUE',
      label: '1/4 Blue Tier',
      ringClass: 'bg-sky-400',
    };
  }
  return {
    tier: 'NONE',
    label: '',
    ringClass: '',
  };
}

/**
 * Reusable Avatar wrapper that renders Daily Quiz Tier glow rings:
 * - 4/4 today or 7+ day streak: Animated glowing Gold ring (#FFD700 / #F59E0B)
 * - 2-3 correct: Emerald / Cyan ring
 * - 1 correct: Subtle Blue ring
 * - 0 / not attempted: Normal avatar border (no ring)
 */
export default function QuizTierAvatar({
  url,
  name = 'Member',
  size = 'sm',
  dailyQuizScore = 0,
  dailyStreak = 0,
  bgClass = 'bg-emerald-700',
  fallback = null,
  className = '',
  title,
}) {
  const sz = SIZE_CLASSES[size] || SIZE_CLASSES.sm;
  const tierMeta = getQuizTierMeta(dailyQuizScore, dailyStreak);
  const initial = (name || 'M').charAt(0).toUpperCase();
  const computedTitle = title || (tierMeta.label ? `${name} • ${tierMeta.label}` : name);

  const avatarCircle = (
    <div
      className={`${sz.inner} rounded-full overflow-hidden flex items-center justify-center text-white font-bold ${sz.text} ${bgClass}`}
    >
      <ProtectedCommunityImage
        url={url}
        alt={name}
        className="w-full h-full rounded-full object-cover"
        fallback={fallback || <span>{initial}</span>}
      />
    </div>
  );

  if (tierMeta.tier === 'NONE') {
    return (
      <div
        title={computedTitle}
        className={`${sz.outer} rounded-full shrink-0 overflow-hidden ${className}`}
      >
        {avatarCircle}
      </div>
    );
  }

  return (
    <div
      title={computedTitle}
      className={`${sz.outer} rounded-full shrink-0 ${sz.pad} ${tierMeta.ringClass} ${className}`}
    >
      <div className="w-full h-full rounded-full bg-white p-[1px] overflow-hidden">
        {avatarCircle}
      </div>
    </div>
  );
}

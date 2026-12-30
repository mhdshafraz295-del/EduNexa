import React from 'react';
import ProtectedCommunityImage from './ProtectedCommunityImage';

const SIZE_CLASSES = {
  xs: { outer: 'w-6 h-6', text: 'text-[10px]', pad: 'p-[2px]', starSize: 'text-[8px]' },
  sm: { outer: 'w-7 h-7', text: 'text-[11px]', pad: 'p-[2px]', starSize: 'text-[8.5px]' },
  md: { outer: 'w-10 h-10', text: 'text-xs', pad: 'p-[2.5px]', starSize: 'text-[10px]' },
  lg: { outer: 'w-14 h-14', text: 'text-sm', pad: 'p-[2.5px]', starSize: 'text-[11px]' },
};

export function getQuizTierMeta(dailyQuizScore = 0, dailyStreak = 0) {
  const score = Number(dailyQuizScore) || 0;
  const streak = Number(dailyStreak) || 0;
  if (score >= 4 || streak >= 7) {
    return {
      tier: 'GOLD',
      label: score >= 4 ? '4/4 Gold Star Scholar' : `${streak}-Day Gold Streak`,
    };
  }
  if (score === 3) {
    return {
      tier: 'EMERALD_STAR',
      label: '3/4 Starlight Emerald Tier',
    };
  }
  if (score === 2) {
    return {
      tier: 'EMERALD_SUBTLE',
      label: '2/4 Emerald Tier',
    };
  }
  if (score === 1) {
    return {
      tier: 'BLUE',
      label: '1/4 Blue Tier',
    };
  }
  return {
    tier: 'NONE',
    label: '',
  };
}

/**
 * Reusable Avatar wrapper that renders Daily Quiz Tier glow rings:
 * - 4/4 (or 7+ day streak): Radiant rotating Gold conic gradient + pulsing halo + twinkling ✦ sparkles
 * - 3/4: Radiant shimmering Starlight Emerald/Cyan ring with pulsing glow
 * - 2/4: Subtle static Emerald/Teal gradient ring
 * - 1/4: Subtle thin Blue ring
 * - 0 / not attempted: Normal avatar border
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
      className={`w-full h-full rounded-full overflow-hidden flex items-center justify-center text-white font-bold ${sz.text} ${bgClass}`}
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

  if (tierMeta.tier === 'GOLD') {
    return (
      <div
        title={computedTitle}
        className={`relative ${sz.outer} rounded-full shrink-0 quiz-ring-gold-halo ${className}`}
      >
        {/* Rotating multi-stop gold conic gradient ring */}
        <div className="absolute inset-0 rounded-full quiz-ring-gold-gradient pointer-events-none" />
        {/* Inner avatar mask */}
        <div className={`relative w-full h-full rounded-full ${sz.pad}`}>
          <div className="w-full h-full rounded-full bg-white p-[1px] overflow-hidden">
            {avatarCircle}
          </div>
        </div>
        {/* 3 tiny twinkling gold star sparkles around outer edge */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -top-1 -right-0.5 leading-none text-[#FFD700] quiz-star-sparkle ${sz.starSize}`}
          style={{ animationDelay: '0ms' }}
        >
          ✦
        </span>
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -bottom-0.5 -left-1 leading-none text-[#FFF3B0] quiz-star-sparkle ${sz.starSize}`}
          style={{ animationDelay: '600ms' }}
        >
          ✦
        </span>
        {(size === 'md' || size === 'lg') && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute top-1/2 -right-1.5 -translate-y-1/2 leading-none text-[#F59E0B] quiz-star-sparkle ${sz.starSize}`}
            style={{ animationDelay: '1200ms' }}
          >
            ✦
          </span>
        )}
      </div>
    );
  }

  if (tierMeta.tier === 'EMERALD_STAR') {
    return (
      <div
        title={computedTitle}
        className={`relative ${sz.outer} rounded-full shrink-0 quiz-ring-emerald-halo ${className}`}
      >
        <div className="absolute inset-0 rounded-full quiz-ring-emerald-gradient pointer-events-none" />
        <div className={`relative w-full h-full rounded-full ${sz.pad}`}>
          <div className="w-full h-full rounded-full bg-white p-[1px] overflow-hidden">
            {avatarCircle}
          </div>
        </div>
      </div>
    );
  }

  const staticRingBg =
    tierMeta.tier === 'EMERALD_SUBTLE'
      ? 'bg-gradient-to-tr from-emerald-500 to-teal-400'
      : 'bg-sky-400/90';

  return (
    <div
      title={computedTitle}
      className={`${sz.outer} rounded-full shrink-0 ${sz.pad} ${staticRingBg} ${className}`}
    >
      <div className="w-full h-full rounded-full bg-white p-[1px] overflow-hidden">
        {avatarCircle}
      </div>
    </div>
  );
}

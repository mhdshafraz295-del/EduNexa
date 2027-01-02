import React from 'react';

/**
 * Reusable Animated Purple Mascot ("Agent Bhai")
 * States: 'idle' | 'thinking' | 'sending' | 'celebrating' | 'speaking'
 * Sizes: 'xs' (24px) | 'sm' (32px) | 'md' (42px) | 'lg' (72px) | 'hero'
 */
const SIZE_MAP = {
  xs: 'w-6 h-6',
  sm: 'w-8 h-8',
  md: 'w-11 h-11',
  lg: 'w-20 h-20',
  hero: 'w-32 h-32 sm:w-36 sm:h-36',
};

export default function AgentBhaiMascot({
  state = 'idle',
  isSpeaking = false,
  size = 'md',
  className = '',
}) {
  const sizeClass = SIZE_MAP[size] || SIZE_MAP.md;
  const talking = Boolean(isSpeaking || state === 'speaking');

  const animClass = talking
    ? 'bhai-talk-bob'
    : state === 'celebrating'
    ? 'bhai-celebrate'
    : state === 'thinking'
    ? 'bhai-think'
    : state === 'sending'
    ? 'bhai-send'
    : 'bhai-float';

  return (
    <div className={`relative inline-flex items-center justify-center select-none shrink-0 ${sizeClass} ${className}`}>
      {/* Pulsing Purple & Gold Sound-Wave Rings while Speaking */}
      {talking && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#A78BFA]/70 bhai-wave-ring-1"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#F59E0B]/65 bhai-wave-ring-2"
          />
        </>
      )}

      <svg
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`relative z-10 w-full h-full overflow-visible ${animClass}`}
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="bhaiBodyGrad" cx="38%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#DDD6FE" />
            <stop offset="55%" stopColor="#A78BFA" />
            <stop offset="100%" stopColor="#7C3AED" />
          </radialGradient>
          <radialGradient id="bhaiGlowGrad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#A78BFA" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#A78BFA" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Soft ambient shadow */}
        <ellipse cx="50" cy="91" rx="22" ry="5" fill="#7C3AED" fillOpacity="0.18" />

        {/* Sparkles (Idle / Celebrating) */}
        {(state === 'idle' || state === 'celebrating') && (
          <g className={state === 'celebrating' ? 'bhai-sparkle-burst' : 'bhai-sparkle'}>
            <path
              d="M82 14L84.2 20.8L91 23L84.2 25.2L82 32L79.8 25.2L73 23L79.8 20.8L82 14Z"
              fill="#F59E0B"
            />
            {state === 'celebrating' && (
              <>
                <circle cx="19" cy="20" r="3.2" fill="#F59E0B" />
                <circle cx="88" cy="40" r="2.6" fill="#A78BFA" />
                <path
                  d="M16 36L17.5 40.5L22 42L17.5 43.5L16 48L14.5 43.5L10 42L14.5 40.5L16 36Z"
                  fill="#F59E0B"
                />
              </>
            )}
          </g>
        )}

        {/* Thinking cloud */}
        {state === 'thinking' && (
          <g className="bhai-thought">
            <circle cx="75" cy="30" r="2.5" fill="#C4B5FD" />
            <circle cx="81" cy="24" r="3.5" fill="#DDD6FE" />
            <ellipse cx="89" cy="17" rx="7" ry="5" fill="#EDE9FE" stroke="#C4B5FD" strokeWidth="1.2" />
          </g>
        )}

        {/* Left Arm */}
        {state === 'celebrating' ? (
          <path
            d="M27 52C17 44 13 33 17 28C21 24 28 32 32 42"
            fill="url(#bhaiBodyGrad)"
          />
        ) : (
          <path
            d="M26 54C18 57 15 64 19 67C23 70 29 65 32 59"
            fill="url(#bhaiBodyGrad)"
          />
        )}

        {/* Right Arm (Waves on idle, raised on celebrating) */}
        {state === 'celebrating' ? (
          <path
            d="M73 52C83 44 87 33 83 28C79 24 72 32 68 42"
            fill="url(#bhaiBodyGrad)"
          />
        ) : state === 'thinking' ? (
          <path
            d="M72 56C78 60 76 68 70 67C65 66 64 60 66 56"
            fill="url(#bhaiBodyGrad)"
          />
        ) : (
          <path
            d="M73 51C82 44 88 36 84 31C80 27 72 34 68 44"
            fill="url(#bhaiBodyGrad)"
            className="bhai-wave-arm"
          />
        )}

        {/* Main rounded ghost-blob body */}
        <path
          d="M50 18C32 18 22 31 22 50V74C22 80 28 84 33 81C36 79 39 83 43 83C47 83 49 79 53 81C57 83 61 83 65 80C69 78 78 82 78 74V50C78 31 68 18 50 18Z"
          fill="url(#bhaiBodyGrad)"
        />

        {/* Soft specular forehead highlight */}
        <ellipse cx="40" cy="30" rx="8" ry="4" transform="rotate(-22 40 30)" fill="#FFFFFF" fillOpacity="0.35" />

        {/* Blush cheeks */}
        <ellipse cx="33" cy="54" rx="4.2" ry="2.4" fill="#F472B6" fillOpacity="0.45" />
        <ellipse cx="67" cy="54" rx="4.2" ry="2.4" fill="#F472B6" fillOpacity="0.45" />

        {/* Facial Expressions by State */}
        {talking ? (
          <>
            {/* Bright friendly blinking eyes while speaking */}
            <g className="bhai-eyes">
              <circle cx="40" cy="46" r="4.8" fill="#0B132B" />
              <circle cx="60" cy="46" r="4.8" fill="#0B132B" />
              <circle cx="38.5" cy="44.3" r="1.6" fill="#FFFFFF" />
              <circle cx="58.5" cy="44.3" r="1.6" fill="#FFFFFF" />
            </g>
            {/* Animated Lip-Sync Mouth */}
            <g className="bhai-lip-sync">
              <ellipse cx="50" cy="57" rx="5.6" ry="4.4" fill="#0B132B" />
              <ellipse cx="50" cy="59.2" rx="3.1" ry="1.6" fill="#FB7185" />
            </g>
          </>
        ) : state === 'thinking' ? (
          <>
            {/* Focused closed thinking eyes */}
            <path d="M35 47Q40 51 45 47" stroke="#0B132B" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M55 47Q60 51 65 47" stroke="#0B132B" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M46 57Q50 55 54 57" stroke="#0B132B" strokeWidth="2.4" strokeLinecap="round" />
          </>
        ) : state === 'celebrating' ? (
          <>
            {/* Joyful happy arc eyes */}
            <path d="M35 48Q40 41 45 48" stroke="#0B132B" strokeWidth="3" strokeLinecap="round" />
            <path d="M55 48Q60 41 65 48" stroke="#0B132B" strokeWidth="3" strokeLinecap="round" />
            {/* Big happy smile */}
            <path d="M43 54C43 61 57 61 57 54Z" fill="#0B132B" />
            <path d="M46 58C48 60 52 60 54 58" fill="#FB7185" />
          </>
        ) : (
          <>
            {/* Bright friendly eyes with natural blink */}
            <g className="bhai-eyes">
              <circle cx="40" cy="46" r="4.8" fill="#0B132B" />
              <circle cx="60" cy="46" r="4.8" fill="#0B132B" />
              <circle cx="38.5" cy="44.3" r="1.6" fill="#FFFFFF" />
              <circle cx="58.5" cy="44.3" r="1.6" fill="#FFFFFF" />
            </g>
            {/* Friendly open smile */}
            <path d="M44 54C44 60 56 60 56 54Z" fill="#0B132B" />
          </>
        )}
      </svg>

      <style>{`
        @keyframes bhaiFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-4px); }
        }
        @keyframes bhaiTalkBob {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          25% { transform: translateY(-3px) rotate(-1.5deg); }
          75% { transform: translateY(-2px) rotate(1.5deg); }
        }
        @keyframes bhaiLipSync {
          0%   { transform: scaleY(0.32) scaleX(1.06); }
          22%  { transform: scaleY(1.12) scaleX(0.95); }
          45%  { transform: scaleY(0.45) scaleX(1.03); }
          70%  { transform: scaleY(0.98) scaleX(0.96); }
          88%  { transform: scaleY(0.55) scaleX(1.02); }
          100% { transform: scaleY(0.32) scaleX(1.06); }
        }
        @keyframes bhaiBlink {
          0%, 44%, 48%, 92%, 100% { transform: scaleY(1) translateX(0px) rotate(0deg); }
          22% { transform: scaleY(1) translateX(1.2px) rotate(1.5deg); }
          46% { transform: scaleY(0.14) translateX(0px) rotate(0deg); }
          70% { transform: scaleY(1) translateX(-1.2px) rotate(-1.5deg); }
          95% { transform: scaleY(0.12) translateX(0px) rotate(0deg); }
        }
        @keyframes bhaiSoundWave {
          0%   { transform: scale(0.92); opacity: 0.78; }
          100% { transform: scale(1.48); opacity: 0; }
        }
        @keyframes bhaiThink {
          0%, 100% { transform: translateY(0px) rotate(-2deg); }
          50% { transform: translateY(-3px) rotate(2deg); }
        }
        @keyframes bhaiSend {
          0% { transform: scale(1) translateY(0px); }
          40% { transform: scale(1.08) translateY(-5px) rotate(5deg); }
          100% { transform: scale(1) translateY(0px); }
        }
        @keyframes bhaiCelebrate {
          0%, 100% { transform: translateY(0px) scale(1); }
          35% { transform: translateY(-7px) scale(1.08); }
          65% { transform: translateY(-2px) scale(0.98); }
        }
        @keyframes bhaiWave {
          0%, 100% { transform: rotate(0deg); }
          25% { transform: rotate(10deg); }
          50% { transform: rotate(-6deg); }
          75% { transform: rotate(8deg); }
        }
        @keyframes bhaiPulseSoft {
          0%, 100% { opacity: 0.7; transform: scale(0.95); }
          50% { opacity: 1; transform: scale(1.1); }
        }
        .bhai-float { animation: bhaiFloat 2.8s ease-in-out infinite; }
        .bhai-talk-bob { animation: bhaiTalkBob 0.7s ease-in-out infinite; }
        .bhai-lip-sync { transform-origin: 50px 56.5px; animation: bhaiLipSync 0.24s ease-in-out infinite; }
        .bhai-eyes { transform-origin: 50px 46px; animation: bhaiBlink 3.6s ease-in-out infinite; }
        .bhai-wave-ring-1 { animation: bhaiSoundWave 1.25s ease-out infinite; }
        .bhai-wave-ring-2 { animation: bhaiSoundWave 1.25s ease-out 0.55s infinite; }
        .bhai-think { animation: bhaiThink 1.6s ease-in-out infinite; }
        .bhai-send { animation: bhaiSend 0.55s ease-out; }
        .bhai-celebrate { animation: bhaiCelebrate 0.75s ease-in-out 2; }
        .bhai-wave-arm { transform-origin: 70px 48px; animation: bhaiWave 2.2s ease-in-out infinite; }
        .bhai-sparkle { transform-origin: 82px 23px; animation: bhaiPulseSoft 2s ease-in-out infinite; }
        .bhai-sparkle-burst { transform-origin: 50px 30px; animation: bhaiPulseSoft 0.8s ease-in-out infinite; }
        .bhai-thought { animation: bhaiFloat 1.5s ease-in-out infinite; }
      `}</style>
    </div>
  );
}

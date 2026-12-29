import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

const CARD_VARIANTS = {
  indigo:
    'bg-gradient-to-br from-indigo-100/80 via-indigo-50/60 to-white border-indigo-200/90 hover:border-indigo-300 hover:shadow-md',
  emerald:
    'bg-gradient-to-br from-emerald-100/80 via-emerald-50/60 to-white border-emerald-200/90 hover:border-emerald-300 hover:shadow-md',
  amber:
    'bg-gradient-to-br from-amber-100/80 via-amber-50/60 to-white border-amber-200/90 hover:border-amber-300 hover:shadow-md',
  violet:
    'bg-gradient-to-br from-violet-100/80 via-violet-50/60 to-white border-violet-200/90 hover:border-violet-300 hover:shadow-md',
  rose:
    'bg-gradient-to-br from-rose-100/80 via-rose-50/60 to-white border-rose-200/90 hover:border-rose-300 hover:shadow-md',
};

const ICON_VARIANTS = {
  indigo: 'bg-indigo-100 border-indigo-200/70 ring-1 ring-indigo-200/70 text-indigo-700',
  emerald: 'bg-emerald-100 border-emerald-200/70 ring-1 ring-emerald-200/70 text-emerald-700',
  amber: 'bg-amber-100 border-amber-200/70 ring-1 ring-amber-200/70 text-amber-700',
  violet: 'bg-violet-100 border-violet-200/70 ring-1 ring-violet-200/70 text-violet-700',
  rose: 'bg-rose-100 border-rose-200/70 ring-1 ring-rose-200/70 text-rose-700',
};

const TITLE_VARIANTS = {
  indigo: 'text-indigo-700',
  emerald: 'text-emerald-700',
  amber: 'text-amber-700',
  violet: 'text-violet-700',
  rose: 'text-rose-700',
};

const LINK_VARIANTS = {
  indigo: { text: 'text-indigo-700 hover:text-indigo-900', arrow: 'text-indigo-700' },
  emerald: { text: 'text-emerald-700 hover:text-emerald-900', arrow: 'text-emerald-700' },
  amber: { text: 'text-amber-700 hover:text-amber-900', arrow: 'text-amber-700' },
  violet: { text: 'text-violet-700 hover:text-violet-900', arrow: 'text-violet-700' },
  rose: { text: 'text-rose-700 hover:text-rose-900', arrow: 'text-rose-700' },
};

const COLOR_TO_VARIANT = {
  indigo: 'indigo',
  blue: 'indigo',
  slate: 'indigo',
  emerald: 'emerald',
  green: 'emerald',
  amber: 'amber',
  yellow: 'amber',
  orange: 'amber',
  violet: 'violet',
  purple: 'violet',
  rose: 'rose',
  red: 'rose',
};

export default function StatCard({
  title,
  mobileTitle,
  value,
  icon: Icon,
  subtitle,
  trend,
  linkTo,
  linkLabel = 'View Details',
  variant,
  mobileVariant,
  color,
  className = '',
}) {
  const resolvedVariant =
    (variant && CARD_VARIANTS[variant] && variant) ||
    (mobileVariant && CARD_VARIANTS[mobileVariant] && mobileVariant) ||
    (color && COLOR_TO_VARIANT[color]) ||
    'amber';

  const cardColorClass = CARD_VARIANTS[resolvedVariant];
  const iconColorClass = ICON_VARIANTS[resolvedVariant];
  const titleColorClass = TITLE_VARIANTS[resolvedVariant];
  const linkColor = LINK_VARIANTS[resolvedVariant];
  const effectiveSubtitle = subtitle || trend;

  return (
    <div
      className={`h-full border shadow-xs rounded-xl p-3.5 sm:p-5 flex flex-col justify-between transition-all duration-150 ease-out min-w-0 ${cardColorClass} ${className}`}
    >
      <div className="flex items-start justify-between gap-2.5 sm:gap-3">
        <div className="flex-1 min-w-0">
          <p className={`text-[11px] sm:text-xs font-semibold uppercase tracking-wider leading-tight whitespace-normal md:truncate ${titleColorClass}`}>
            {mobileTitle ? (
              <>
                <span className="md:hidden">{mobileTitle}</span>
                <span className="hidden md:inline">{title}</span>
              </>
            ) : (
              title
            )}
          </p>
          <h3 className="text-lg sm:text-2xl font-bold text-slate-900 mt-1 sm:mt-1.5 tracking-tight leading-tight break-words">
            {value}
          </h3>
          {effectiveSubtitle && (
            <p className="text-[11px] sm:text-xs text-slate-600 mt-1 leading-snug line-clamp-2 sm:truncate">
              {effectiveSubtitle}
            </p>
          )}
        </div>

        {Icon && (
          <div
            className={`w-8 h-8 sm:w-10 sm:h-10 rounded-lg border flex items-center justify-center shrink-0 ${iconColorClass}`}
          >
            <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        )}
      </div>

      {linkTo && (
        <div className="mt-3 sm:mt-4 pt-2.5 sm:pt-3 border-t border-slate-200/70">
          <Link
            to={linkTo}
            className={`inline-flex items-center gap-1.5 text-xs font-semibold transition-colors duration-150 ease-out group ${linkColor.text}`}
          >
            <span>{linkLabel}</span>
            <ArrowRight
              className={`w-3.5 h-3.5 transition-transform duration-150 ease-out group-hover:translate-x-0.5 ${linkColor.arrow}`}
            />
          </Link>
        </div>
      )}
    </div>
  );
}

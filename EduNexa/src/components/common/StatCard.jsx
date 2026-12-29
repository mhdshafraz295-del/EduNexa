import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

const MOBILE_CARD_VARIANTS = {
  indigo: 'bg-gradient-to-br from-indigo-50 to-white border-indigo-100 hover:border-indigo-200',
  emerald: 'bg-gradient-to-br from-emerald-50 to-white border-emerald-100 hover:border-emerald-200',
  amber: 'bg-gradient-to-br from-amber-50 to-white border-amber-100 hover:border-amber-200',
  violet: 'bg-gradient-to-br from-violet-50 to-white border-violet-100 hover:border-violet-200',
};

const MOBILE_ICON_VARIANTS = {
  indigo: 'bg-indigo-100 border-indigo-200/70 text-indigo-600',
  emerald: 'bg-emerald-100 border-emerald-200/70 text-emerald-600',
  amber: 'bg-amber-100 border-amber-200/70 text-amber-600',
  violet: 'bg-violet-100 border-violet-200/70 text-violet-600',
};

export default function StatCard({
  title,
  mobileTitle,
  value,
  icon: Icon,
  subtitle,
  linkTo,
  linkLabel = 'View Details',
  mobileVariant,
  className = '',
}) {
  const cardColorClass = mobileVariant && MOBILE_CARD_VARIANTS[mobileVariant]
    ? `${MOBILE_CARD_VARIANTS[mobileVariant]} md:bg-gradient-to-br md:from-amber-50/90 md:via-orange-50/30 md:to-white md:border-amber-200/80 md:hover:border-amber-300`
    : 'bg-gradient-to-br from-amber-50/90 via-orange-50/30 to-white border-amber-200/80 hover:border-amber-300';

  const iconColorClass = mobileVariant && MOBILE_ICON_VARIANTS[mobileVariant]
    ? `${MOBILE_ICON_VARIANTS[mobileVariant]} md:bg-amber-50 md:border-amber-200/80 md:text-amber-700`
    : 'bg-amber-50 border-amber-200/80 text-amber-700';

  return (
    <div
      className={`h-full border shadow-xs rounded-xl p-3.5 sm:p-5 flex flex-col justify-between transition-all duration-150 ease-out min-w-0 ${cardColorClass} ${className}`}
    >
      <div className="flex items-start justify-between gap-2.5 sm:gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-[11px] sm:text-xs font-medium uppercase tracking-wider text-slate-500 leading-tight whitespace-normal md:truncate">
            {mobileTitle ? (
              <>
                <span className="md:hidden">{mobileTitle}</span>
                <span className="hidden md:inline">{title}</span>
              </>
            ) : (
              title
            )}
          </p>
          <h3 className="text-lg sm:text-2xl font-semibold text-slate-900 mt-1 sm:mt-1.5 tracking-tight leading-tight break-words">
            {value}
          </h3>
          {subtitle && (
            <p className="text-[11px] sm:text-xs text-slate-500 mt-1 leading-snug line-clamp-2 sm:truncate">
              {subtitle}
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
        <div className="mt-3 sm:mt-4 pt-2.5 sm:pt-3 border-t border-slate-100">
          <Link
            to={linkTo}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 transition-colors duration-150 ease-out group"
          >
            <span>{linkLabel}</span>
            <ArrowRight className="w-3.5 h-3.5 text-amber-600 transition-transform duration-150 ease-out group-hover:translate-x-0.5" />
          </Link>
        </div>
      )}
    </div>
  );
}

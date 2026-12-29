import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export default function StatCard({
  title,
  value,
  icon: Icon,
  subtitle,
  linkTo,
  linkLabel = 'View Details',
  className = '',
}) {
  return (
    <div
      className={`bg-gradient-to-br from-amber-50/90 via-orange-50/30 to-white border border-amber-200/80 shadow-xs rounded-xl p-5 flex flex-col justify-between transition-all duration-150 ease-out hover:border-amber-300 min-w-0 ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500 truncate">
            {title}
          </p>
          <h3 className="text-2xl font-semibold text-slate-900 mt-1.5 tracking-tight">
            {value}
          </h3>
          {subtitle && (
            <p className="text-xs text-slate-500 mt-1 truncate">{subtitle}</p>
          )}
        </div>

        {Icon && (
          <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-200/80 text-slate-900 flex items-center justify-center shrink-0">
            <Icon className="w-5 h-5 text-amber-700" />
          </div>
        )}
      </div>

      {linkTo && (
        <div className="mt-4 pt-3 border-t border-slate-100">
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

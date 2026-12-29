import React from 'react';
import ChartSkeleton from './ChartSkeleton';
import ChartEmptyState from './ChartEmptyState';

export default function AnalyticsCard({
  title,
  subtitle,
  icon: Icon,
  badge,
  action,
  loading = false,
  error = null,
  isEmpty = false,
  emptyMessage = 'No analytics data available yet.',
  emptyDescription,
  height = 260,
  children,
  className = '',
}) {
  return (
    <div
      className={`bg-white border border-slate-200/90 rounded-xl p-5 flex flex-col justify-between transition-all duration-150 ease-out hover:border-slate-300 min-w-0 ${className}`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 pb-3.5 mb-2 border-b border-slate-100">
        <div className="flex items-center gap-2.5 min-w-0">
          {Icon && (
            <div className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-700 shrink-0">
              <Icon className="w-4 h-4" />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-slate-900 tracking-tight truncate">{title}</h3>
              {badge && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-200 shrink-0">
                  {badge}
                </span>
              )}
            </div>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5 truncate">{subtitle}</p>}
          </div>
        </div>

        {action && <div className="shrink-0">{action}</div>}
      </div>

      {/* Content Area */}
      <div className="flex-1 w-full flex items-center justify-center min-w-0">
        {loading ? (
          <ChartSkeleton height={height} />
        ) : error ? (
          <div className="w-full py-8 text-center bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs font-medium">
            {error}
          </div>
        ) : isEmpty ? (
          <ChartEmptyState
            title={emptyMessage}
            description={emptyDescription}
            height={height}
          />
        ) : (
          <div className="w-full min-w-0">{children}</div>
        )}
      </div>
    </div>
  );
}

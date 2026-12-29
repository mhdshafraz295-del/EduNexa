import React from 'react';

export default function PageHeader({
  title,
  description,
  subtitle,
  badge,
  action,
  secondaryAction,
  children,
  className = '',
}) {
  const effectiveDescription = description || subtitle;
  const effectiveAction = action || children;

  return (
    <div className={`flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 min-w-0 ${className}`}>
      <div className="min-w-0">
        {badge && (
          <div className="mb-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-amber-50 text-amber-900 border border-amber-200">
              {badge}
            </span>
          </div>
        )}
        <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
          {title}
        </h1>
        {effectiveDescription && (
          <p className="text-sm text-slate-600 mt-1 max-w-2xl leading-relaxed">
            {effectiveDescription}
          </p>
        )}
      </div>

      {(effectiveAction || secondaryAction) && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {secondaryAction}
          {effectiveAction}
        </div>
      )}
    </div>
  );
}

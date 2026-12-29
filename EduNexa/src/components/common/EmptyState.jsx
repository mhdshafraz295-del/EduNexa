import React from 'react';

export default function EmptyState({
  icon: Icon,
  title = 'No Data Found',
  description = 'There are no records to display at this moment.',
  action,
  className = '',
}) {
  return (
    <div className={`p-8 md:p-12 text-center bg-white rounded-xl border border-dashed border-slate-200 flex flex-col items-center justify-center ${className}`}>
      {Icon && (
        <div className="w-11 h-11 rounded-lg bg-slate-50 border border-slate-200 text-slate-400 flex items-center justify-center mb-3.5">
          <Icon className="w-5 h-5" />
        </div>
      )}
      <h4 className="text-base font-semibold text-slate-900 tracking-tight">
        {title}
      </h4>
      <p className="text-sm text-slate-500 max-w-md mt-1 leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

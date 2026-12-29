import React from 'react';

export default function GlassCard({
  children,
  className = '',
  hoverEffect = false,
  padding = 'p-6',
  ...props
}) {
  return (
    <div
      className={`bg-white border border-slate-200/90 rounded-xl shadow-xs ${padding} ${
        hoverEffect ? 'transition-all duration-150 ease-out hover:border-slate-300 hover:shadow-sm' : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

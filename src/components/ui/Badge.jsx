import React from 'react';

const TONES = {
  neutral: 'bg-slate-100 text-slate-700 border-slate-200/80',
  primary: 'bg-[#E9F7F4] text-[#0B6E75] border-[#BCE5DD]',
  cyan: 'bg-cyan-50 text-cyan-800 border-cyan-200/80',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
  warning: 'bg-orange-50 text-orange-700 border-orange-200/80',
  danger: 'bg-rose-50 text-rose-700 border-rose-200/80',
  violet: 'bg-violet-50 text-violet-700 border-violet-200/80'
};

export function Badge({ children, tone = 'neutral', icon: Icon, className = '', style }) {
  return (
    <span
      style={style}
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold leading-none ${
        TONES[tone] || TONES.neutral
      } ${className}`}
    >
      {Icon && <Icon className="h-3.5 w-3.5 shrink-0" />}
      <span>{children}</span>
    </span>
  );
}

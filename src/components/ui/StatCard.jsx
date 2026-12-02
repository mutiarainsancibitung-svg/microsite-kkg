import React from 'react';
import { motion } from 'framer-motion';

const COLOR_MAP = {
  indigo: { card: 'bg-[#F0FAF7] border-[#CBECE3]', icon: 'bg-[#2BB673] text-white' },
  cyan: { card: 'bg-[#EEF8FA] border-[#C5E8F0]', icon: 'bg-[#0E8A8D] text-white' },
  emerald: { card: 'bg-[#ECFDF5] border-[#C6F6DC]', icon: 'bg-[#10B981] text-white' },
  amber: { card: 'bg-[#FFF5EC] border-[#FFE0C2]', icon: 'bg-[#F97316] text-white' },
  violet: { card: 'bg-[#F4F2FF] border-[#DDD6FE]', icon: 'bg-[#7C3AED] text-white' },
  rose: { card: 'bg-[#FFF1F3] border-[#FFD1DA]', icon: 'bg-[#E11D48] text-white' }
};

export function StatCard({ icon: Icon, label, value, tone = 'indigo', subtitle, compactValue = false }) {
  const palette = COLOR_MAP[tone] || COLOR_MAP.indigo;

  return (
    <motion.div
      whileHover={{ y: -2 }}
      transition={{ type: 'spring', stiffness: 360, damping: 28 }}
      className={`rounded-2xl border p-4 shadow-corporate transition-shadow hover:shadow-corporate-lg ${palette.card}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-sm ${palette.icon}`}>
          {Icon && <Icon className="h-5 w-5" />}
        </div>
        {subtitle && (
          <span className="rounded-lg bg-white/80 px-2 py-0.5 text-[11px] font-semibold text-slate-700 border border-slate-200/60">
            {subtitle}
          </span>
        )}
      </div>
      <div className="mt-3.5">
        <p className="text-xs font-semibold text-slate-600">{label}</p>
        <p
          className={`mt-1 font-display font-extrabold tracking-tight text-[#0B3B45] tabular-nums ${
            compactValue ? 'text-sm leading-snug' : 'text-2xl'
          }`}
        >
          {value}
        </p>
      </div>
    </motion.div>
  );
}

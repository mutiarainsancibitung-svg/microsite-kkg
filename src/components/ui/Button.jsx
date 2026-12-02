import React from 'react';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary:
    'bg-gradient-to-r from-[#2BB673] to-[#0E8A8D] text-white shadow-sm shadow-teal-700/15 hover:from-[#24a165] hover:to-[#0b7578] border border-transparent',
  accent:
    'bg-gradient-to-r from-[#F97316] to-[#EE6C4D] text-white shadow-sm shadow-orange-600/20 hover:from-[#ea580c] hover:to-[#dc5638] border border-transparent',
  secondary: 'bg-[#E9F7F4] text-[#0B5E61] border border-[#BDE5DD] hover:bg-[#D7F1EB]',
  outline: 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50 hover:border-teal-300 shadow-sm',
  ghost: 'bg-transparent text-slate-600 border border-transparent hover:bg-teal-50/70 hover:text-[#0B3B45]',
  danger: 'bg-rose-600 text-white shadow-sm shadow-rose-600/20 hover:bg-rose-500 border border-transparent',
  'danger-soft': 'bg-rose-50 text-rose-700 border border-rose-200/80 hover:bg-rose-100',
  success: 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/20 hover:bg-emerald-500 border border-transparent',
  light: 'bg-white text-[#0B3B45] border border-white hover:bg-slate-50 shadow-sm'
};

const SIZES = {
  xs: 'h-8 px-2.5 text-xs gap-1.5 rounded-lg',
  sm: 'h-9 px-3.5 text-xs gap-1.5 rounded-xl',
  md: 'h-10 px-4 text-sm gap-2 rounded-xl',
  lg: 'h-11 px-5 text-sm gap-2 rounded-xl'
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon: Icon,
  rightIcon: RightIcon,
  className = '',
  type = 'button',
  ...props
}) {
  const isDisabled = disabled || loading;

  return (
    <motion.button
      whileTap={isDisabled ? undefined : { scale: 0.98 }}
      type={type}
      disabled={isDisabled}
      className={`inline-flex items-center justify-center font-semibold tracking-tight transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/40 disabled:cursor-not-allowed disabled:opacity-55 ${
        VARIANTS[variant] || VARIANTS.primary
      } ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-4 w-4 animate-spin shrink-0" />
      ) : Icon ? (
        <Icon className="h-4 w-4 shrink-0" />
      ) : null}
      {children && <span>{children}</span>}
      {!loading && RightIcon && <RightIcon className="h-4 w-4 shrink-0" />}
    </motion.button>
  );
}

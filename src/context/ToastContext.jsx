import React, { createContext, useCallback, useContext, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

const ToastContext = createContext(null);

const TOAST_STYLES = {
  success: {
    icon: CheckCircle2,
    wrap: 'border-emerald-200 bg-white text-slate-900',
    badge: 'bg-emerald-50 text-emerald-600'
  },
  danger: {
    icon: XCircle,
    wrap: 'border-rose-200 bg-white text-slate-900',
    badge: 'bg-rose-50 text-rose-600'
  },
  warning: {
    icon: AlertTriangle,
    wrap: 'border-amber-200 bg-white text-slate-900',
    badge: 'bg-amber-50 text-amber-600'
  },
  info: {
    icon: Info,
    wrap: 'border-[#CBEAE4] bg-white text-[#0B3B45]',
    badge: 'bg-[#E9F7F4] text-[#0E8A8D]'
  }
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (message, type = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-4), { id, message, type }]);
      setTimeout(() => removeToast(id), 4200);
    },
    [removeToast]
  );

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 top-4 z-[9999] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2.5"
      >
        <AnimatePresence mode="popLayout">
          {toasts.map((item) => {
            const cfg = TOAST_STYLES[item.type] || TOAST_STYLES.info;
            const Icon = cfg.icon;
            return (
              <motion.div
                key={item.id}
                layout
                initial={{ opacity: 0, x: 36, scale: 0.96 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 36, scale: 0.95 }}
                transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-corporate-lg ${cfg.wrap}`}
              >
                <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${cfg.badge}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <p className="flex-1 pt-0.5 text-sm font-medium leading-snug text-slate-800">{item.message}</p>
                <button
                  type="button"
                  onClick={() => removeToast(item.id)}
                  aria-label="Tutup notifikasi"
                  className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}

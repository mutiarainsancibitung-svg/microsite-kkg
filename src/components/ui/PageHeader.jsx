import React from 'react';
import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';

export function PageHeader({ kicker, title, description, actions, className = '' }) {
  return (
    <div className={`mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center ${className}`}>
      <div className="min-w-0">
        {kicker && (
          <span className="mb-1.5 inline-flex items-center rounded-lg bg-[#E9F7F4] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0B6E75]">
            {kicker}
          </span>
        )}
        <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#0B3B45]">{title}</h2>
        {description && <p className="mt-1 text-sm text-slate-600">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function Breadcrumbs({ items = [] }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-slate-500">
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <React.Fragment key={idx}>
            {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-slate-400" />}
            {item.to && !isLast ? (
              <Link to={item.to} className="rounded-md px-1.5 py-0.5 text-slate-600 transition-colors hover:bg-slate-200/70 hover:text-slate-900">
                {item.label}
              </Link>
            ) : (
              <span className={`rounded-md px-1.5 py-0.5 ${isLast ? 'bg-indigo-50 text-indigo-700 font-bold' : ''}`}>
                {item.label}
              </span>
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}

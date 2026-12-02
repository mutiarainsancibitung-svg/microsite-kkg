import React from 'react';
import { resolveIconMeta } from '../../config/iconRegistry';

export function DynamicIcon({ value, className = 'h-5 w-5', strokeWidth = 2 }) {
  const meta = resolveIconMeta(value);
  if (meta.type === 'emoji') {
    return (
      <span className="inline-flex items-center justify-center leading-none select-none" aria-hidden="true">
        {meta.value}
      </span>
    );
  }
  const IconComp = meta.Component;
  return <IconComp className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
}

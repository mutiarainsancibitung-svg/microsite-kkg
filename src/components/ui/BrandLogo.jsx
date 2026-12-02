import React, { useEffect, useMemo, useState } from 'react';
import { getLogoCandidates } from '../../services/driveUrlUtils';
import { initials } from '../../services/apiService';

export function BrandLogo({ app, size = 'md', darkShell = false }) {
  const candidates = useMemo(() => getLogoCandidates(app), [app]);
  const [candidateIndex, setCandidateIndex] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setCandidateIndex(0);
    setFailed(false);
  }, [candidates.join('|')]);

  const sizes = {
    sm: 'h-9 w-9 text-xs rounded-xl',
    md: 'h-10 w-10 text-sm rounded-xl',
    lg: 'h-14 w-14 text-lg rounded-2xl'
  };

  const activeSrc = !failed && candidates[candidateIndex] ? candidates[candidateIndex] : '';

  const handleError = () => {
    if (candidateIndex + 1 < candidates.length) {
      setCandidateIndex((prev) => prev + 1);
    } else {
      setFailed(true);
    }
  };

  if (activeSrc) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center overflow-hidden border bg-white p-1 shadow-sm ${
          darkShell ? 'border-white/20' : 'border-slate-200'
        } ${sizes[size] || sizes.md}`}
      >
        <img
          src={activeSrc}
          alt={`Logo ${app?.schoolName || 'Sekolah'}`}
          referrerPolicy="no-referrer"
          onError={handleError}
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center bg-gradient-to-br from-[#2BB673] to-[#0E8A8D] font-display font-extrabold text-white shadow-sm ${
        sizes[size] || sizes.md
      }`}
      aria-hidden="true"
    >
      {initials(app?.name || 'KL')}
    </div>
  );
}

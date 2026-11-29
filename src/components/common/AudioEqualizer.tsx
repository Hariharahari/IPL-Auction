'use client';

import React from 'react';

interface AudioEqualizerProps {
  className?: string;
  barColor?: string;
}

export const AudioEqualizer: React.FC<AudioEqualizerProps> = ({
  className = '',
  barColor = 'bg-emerald-400',
}) => {
  return (
    <span
      className={`inline-flex items-end gap-[2px] h-3 px-0.5 shrink-0 ${className}`}
      title="Speaking"
      aria-label="Active speaker"
    >
      <span
        className={`w-[2.5px] rounded-full ${barColor} animate-[eqBar1_0.75s_ease-in-out_infinite]`}
        style={{ minHeight: '3px' }}
      />
      <span
        className={`w-[2.5px] rounded-full ${barColor} animate-[eqBar2_0.6s_ease-in-out_infinite]`}
        style={{ minHeight: '3px' }}
      />
      <span
        className={`w-[2.5px] rounded-full ${barColor} animate-[eqBar3_0.85s_ease-in-out_infinite]`}
        style={{ minHeight: '3px' }}
      />
    </span>
  );
};

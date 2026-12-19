import React from 'react';

interface ProgressBarProps {
  value: number; // 0-100
  color?: 'purple' | 'green' | 'gold' | 'red';
  height?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  label?: string;
  className?: string;
}

const FILL_COLORS = {
  purple: 'bg-[#7139D8]',
  green: 'bg-[#24B47E]',
  gold: 'bg-[#F3B64A]',
  red: 'bg-[#E54861]',
};

const TRACK_COLORS = {
  purple: 'bg-[#EFEAF9]',
  green: 'bg-[#E4F7EF]',
  gold: 'bg-[#FDF2DC]',
  red: 'bg-[#FDE8EC]',
};

const HEIGHTS = {
  sm: 'h-1.5',
  md: 'h-2',
  lg: 'h-3',
};

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  color = 'purple',
  height = 'md',
  showLabel = false,
  label,
  className = '',
}) => {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div className={className}>
      {(showLabel || label) && (
        <div className="flex items-center justify-between text-xs mb-1.5">
          <span className="text-[#6B6285] font-medium">
            {label ?? 'Progress'}
          </span>
          <span className="font-bold text-[#1E1633]">{clamped}%</span>
        </div>
      )}
      <div
        className={`w-full rounded-full overflow-hidden ${TRACK_COLORS[color]} ${HEIGHTS[height]}`}
      >
        <div
          className={`h-full rounded-full transition-all duration-500 ease-out ${FILL_COLORS[color]}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
};

import React from 'react';

interface CircularProgressProps {
  value: number; // 0-100
  size?: number;
  strokeWidth?: number;
  label?: string;
  sublabel?: string;
  accent?: 'purple' | 'green';
}

export const CircularProgress: React.FC<CircularProgressProps> = ({
  value,
  size = 112,
  strokeWidth = 10,
  label,
  sublabel = 'Progress',
  accent = 'purple',
}) => {
  const clamped = Math.max(0, Math.min(100, value));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const gradId = React.useId();

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            {accent === 'green' ? (
              <>
                <stop offset="0%" stopColor="#24B47E" />
                <stop offset="100%" stopColor="#52D6A4" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#7139D8" />
                <stop offset="100%" stopColor="#A982F5" />
              </>
            )}
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#EFEAF9"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-xl font-extrabold text-[#1E1633] leading-none">
          {label ?? `${clamped}%`}
        </span>
        {sublabel && (
          <span className="text-[11px] font-medium text-[#7C7396] mt-1">
            {sublabel}
          </span>
        )}
      </div>
    </div>
  );
};

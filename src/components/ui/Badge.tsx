import React from 'react';

type BadgeTone =
  | 'purple'
  | 'deep'
  | 'green'
  | 'gold'
  | 'red'
  | 'blue'
  | 'neutral';

interface BadgeProps {
  children: React.ReactNode;
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  purple: 'bg-[#F1EBFF] text-[#7139D8] border-[#E4D8FF]',
  deep: 'bg-[#38205F] text-white border-[#38205F]',
  green: 'bg-[#E8F8F1] text-[#1A8F63] border-[#C9EEDF]',
  gold: 'bg-[#FEF6E6] text-[#B97B12] border-[#FCE4B4]',
  red: 'bg-[#FEECEF] text-[#D13A54] border-[#FAD0D7]',
  blue: 'bg-[#EAF3FF] text-[#2866C6] border-[#CFE2FF]',
  neutral: 'bg-[#F3F1F8] text-[#5B5273] border-[#E6E2F0]',
};

export const Badge: React.FC<BadgeProps> = ({
  children,
  tone = 'neutral',
  dot = false,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap shrink-0 ${TONE_CLASSES[tone]} ${className}`}
    >
      {dot && (
        <span className="w-1.5 h-1.5 rounded-full bg-current opacity-85" />
      )}
      {children}
    </span>
  );
};

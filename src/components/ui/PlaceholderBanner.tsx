import React from 'react';
import { Info } from 'lucide-react';
import { Badge } from './Badge';

interface PlaceholderBannerProps {
  milestone: string;
  description: string;
}

export const PlaceholderBanner: React.FC<PlaceholderBannerProps> = ({
  milestone,
  description,
}) => {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#F1EBFF]/80 border border-[#E0D4FC] text-xs text-[#38205F]">
      <div className="flex items-start sm:items-center gap-2.5">
        <Info className="w-4 h-4 text-[#7139D8] shrink-0 mt-0.5 sm:mt-0" />
        <p className="leading-relaxed">{description}</p>
      </div>
      <Badge tone="purple" className="shrink-0 self-start sm:self-center">
        {milestone} Preview
      </Badge>
    </div>
  );
};

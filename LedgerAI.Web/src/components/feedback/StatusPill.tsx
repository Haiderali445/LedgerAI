import React from 'react';
import { Badge } from '@/components/ui/Badge';
import type { SemanticTone } from '@/constants/statusMaps';

export interface StatusPillProps {
  label: string;
  tone?: SemanticTone;
}

export const StatusPill: React.FC<StatusPillProps> = ({ label, tone = 'neutral' }) => {
  const variant = tone === 'accent' ? 'accent' : tone;
  return (
    <Badge variant={variant} size="sm">
      {label}
    </Badge>
  );
};

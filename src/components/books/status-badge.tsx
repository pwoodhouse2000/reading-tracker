import { Badge } from '@/components/ui/badge';
import { STATUS_LABELS } from '@/lib/constants';

interface StatusBadgeProps {
  status: 'TO_READ' | 'NEXT_UP' | 'READING' | 'PAUSED' | 'FINISHED' | 'DNF';
}

const statusConfig = {
  DNF: { className: 'bg-stone-100 text-stone-700 border-stone-200' },
  TO_READ: {
    className: 'bg-slate-100/90 text-slate-700 border-slate-200 backdrop-blur-sm',
  },
  NEXT_UP: {
    className: 'bg-amber-100/90 text-amber-800 border-amber-200 backdrop-blur-sm',
  },
  READING: {
    className: 'bg-blue-100/90 text-blue-800 border-blue-200 backdrop-blur-sm',
  },
  PAUSED: {
    className: 'bg-orange-100/90 text-orange-800 border-orange-200 backdrop-blur-sm',
  },
  FINISHED: {
    className: 'bg-emerald-100/90 text-emerald-800 border-emerald-200 backdrop-blur-sm',
  },
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const config = statusConfig[status];

  return (
    <Badge className={`${config.className} border text-xs font-medium shadow-sm`}>
      {STATUS_LABELS[status]}
    </Badge>
  );
}

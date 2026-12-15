import { Star } from 'lucide-react';
import { cn } from '@/utils';

// Badge del plan pago (Plus), símil plata. Se usa en todos los lugares donde
// se muestra que un especialista tiene el plan. El valor del plan sigue siendo
// PREMIUM: solo cambia lo que se ve.
export function BadgePlus({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap',
        'bg-plata border border-plata-borde text-plata-texto shadow-[inset_0_1px_0_rgba(255,255,255,0.7)]',
        className,
      )}
      data-testid="badge-plus"
    >
      <Star size={11} className="fill-current" aria-hidden="true" />
      Plus
    </span>
  );
}

import { UserX } from 'lucide-react';
import { cn } from '@/utils';

// Badge chico al lado del nombre de una persona con la cuenta desactivada.
export function CuentaDesactivadaBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-gray-200 text-gray-700',
        className,
      )}
    >
      <UserX size={11} aria-hidden="true" />
      Cuenta desactivada
    </span>
  );
}

// Aviso en bloque: explica qué ya no se puede hacer con esa persona.
export function CuentaDesactivadaAviso({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      role="status"
      className={cn(
        'flex items-start gap-2 rounded-xl bg-gray-100 border border-gray-200 px-3 py-2 text-sm text-gray-700',
        className,
      )}
    >
      <UserX size={16} className="flex-shrink-0 mt-0.5 text-gray-500" aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}

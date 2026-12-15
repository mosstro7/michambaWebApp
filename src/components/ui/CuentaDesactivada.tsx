import { UserX } from 'lucide-react';
import { cn } from '@/utils';

// Badge chico al lado del nombre de una persona con la cuenta desactivada.
export function CuentaDesactivadaBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-superficie-marcada text-texto-cuerpo',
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
        'flex items-start gap-2 rounded-xl bg-superficie-hundida border border-borde px-3 py-2 text-sm text-texto-cuerpo',
        className,
      )}
    >
      <UserX size={16} className="flex-shrink-0 mt-0.5 text-icono-secundario" aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}

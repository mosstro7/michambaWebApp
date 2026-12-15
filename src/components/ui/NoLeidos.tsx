import { cn } from '@/utils';

// Contador de mensajes sin leer: tarjetas de chat, TabBar y Navbar.
// Más de 99 se muestra "99+".
export function NoLeidosBadge({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      className={cn(
        'inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full',
        'bg-no-leidos text-texto-invertido text-[11px] font-bold leading-none tabular-nums',
        className,
      )}
      aria-label={`${count} mensaje${count !== 1 ? 's' : ''} sin leer`}
      data-testid="no-leidos"
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}

// Hora del último mensaje en una tarjeta de chat: la hora si es de hoy,
// "Ayer", o la fecha corta.
export function horaMensaje(iso: string): string {
  const d = new Date(iso);
  const hoy = new Date();
  const mismoDia = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (mismoDia(d, hoy)) {
    // h23: "14:13" y no "02:13 p. m." (es-AR usa 12 horas por defecto).
    return new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
  }
  const ayer = new Date(hoy);
  ayer.setDate(hoy.getDate() - 1);
  if (mismoDia(d, ayer)) return 'Ayer';
  return new Intl.DateTimeFormat('es-AR', {
    day: 'numeric',
    month: 'short',
    ...(d.getFullYear() !== hoy.getFullYear() ? { year: '2-digit' } : {}),
  }).format(d);
}

import { Star } from 'lucide-react';
import type { InfoChat } from '@/hooks/useEstadosChats';
import { cn } from '@/utils';

// Estado del trabajo en una tarjeta de chat ("En progreso", "Finalizado",
// "Cancelado por el cliente"...) y, si falta, el aviso de reseña pendiente.
export function EstadoTrabajoBadges({ info, className }: { info?: InfoChat; className?: string }) {
  if (!info?.estado && !info?.resenaPendiente) return null;
  return (
    <span className={cn('flex flex-wrap items-center gap-1.5', className)}>
      {info.estado && (
        <span
          className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full uppercase whitespace-nowrap', info.estado.className)}
          data-testid="estado-trabajo"
        >
          {info.estado.label}
        </span>
      )}
      {info.resenaPendiente && (
        <span
          className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase whitespace-nowrap bg-alerta-suave text-alerta-texto border border-alerta-borde-fuerte"
          data-testid="resena-pendiente"
        >
          <Star size={10} className="text-estrella-borde fill-estrella" aria-hidden="true" />
          Falta tu reseña
        </span>
      )}
    </span>
  );
}

// Subtítulo que separa los trabajos terminados de los activos.
export function TituloTerminados({ cantidad }: { cantidad: number }) {
  return (
    <h2 className="flex items-center gap-2 pt-4 pb-1 text-sm font-bold uppercase tracking-wide text-texto-secundario" data-testid="titulo-terminados">
      Terminados
      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-superficie-hundida text-texto-secundario">{cantidad}</span>
    </h2>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Star } from 'lucide-react';
import { getCalificacionesPendientes, type CalificacionPendiente } from '@/lib/api';
import { Avatar } from './Avatar';
import { DesenlaceBadge } from './Resenas';
import { cn } from '@/utils';

// Trabajos terminados sin reseña propia. Cada uno lleva al chat (donde está el
// botón para reseñar) o, si nunca se abrió, al detalle del pedido. Vacía o con
// error no se muestra.
export function ResenasPendientes({ className }: { className?: string }) {
  const [items, setItems] = useState<CalificacionPendiente[]>([]);

  useEffect(() => {
    getCalificacionesPendientes()
      .then(setItems)
      .catch((err) => console.error('[ResenasPendientes]', err));
  }, []);

  if (items.length === 0) return null;

  return (
    <section className={cn('rounded-2xl border border-alerta-borde bg-alerta-suave/60 p-4 space-y-3', className)}>
      <h2 className="flex items-center gap-2 text-sm font-bold text-alerta-oscuro">
        <Star size={16} className="text-estrella-borde fill-estrella" aria-hidden="true" />
        Reseñas pendientes ({items.length})
      </h2>
      <ul className="space-y-2">
        {items.map((p) => {
          const nombre = `${p.contraparte.nombre} ${p.contraparte.apellido}`.trim();
          return (
            <li key={p.propuestaId}>
              <Link
                to={p.chatId ? `/chats/${p.chatId}` : `/order/${p.pedido.id}`}
                state={{ titulo: p.pedido.titulo }}
                className="flex items-center gap-3 rounded-xl bg-superficie border border-alerta-tenue px-3 py-2.5 hover:border-alerta-borde-fuerte transition-colors"
              >
                <Avatar
                  nombre={p.contraparte.nombre}
                  apellido={p.contraparte.apellido}
                  src={p.contraparte.fotoUrl ?? undefined}
                  size="sm"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-texto truncate">{p.pedido.titulo}</p>
                  <p className="text-xs text-texto-secundario truncate">{nombre}</p>
                  <DesenlaceBadge desenlace={p.desenlace} className="mt-1" />
                </div>
                <span className="flex items-center gap-0.5 text-xs font-semibold text-primario flex-shrink-0">
                  Reseñar
                  <ChevronRight size={14} aria-hidden="true" />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

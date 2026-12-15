import { useEffect, useState } from 'react';
import { getCalificacionesCliente, type CalificacionesCliente } from '@/lib/api';
import type { ClienteResumen } from '@/types';
import { FormModal } from './Modal';
import { Avatar } from './Avatar';
import { DesenlaceBadge, RatingStars, StarDisplay } from './Resenas';
import { formatDate } from '@/utils';

// "Cliente: Nombre ★ 3,0 · 2" para el ESPECIALISTA. Sin cliente.calificacion
// (el backend no se la manda al rol CLIENTE) no se muestra nada: ni hueco ni
// "sin calificación". Tocar el nombre abre la lista de reseñas (los clientes no
// tienen perfil público); con reseñas, las estrellas también.
export function ClienteReputacion({ cliente, className }: { cliente?: ClienteResumen | null; className?: string }) {
  const [open, setOpen] = useState(false);
  if (!cliente?.calificacion) return null;
  const nombre = `${cliente.nombre} ${cliente.apellido}`.trim();
  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-texto-secundario">
        <span>
          Cliente:{' '}
          <button
            type="button"
            onClick={(e) => {
              // La tarjeta del feed es un link: el toque no tiene que abrir el pedido.
              e.preventDefault();
              e.stopPropagation();
              setOpen(true);
            }}
            className="font-medium text-texto-cuerpo underline decoration-dotted underline-offset-2 hover:text-primario"
            aria-label={`Ver reseñas de ${nombre}`}
            data-testid="cliente-nombre"
          >
            {nombre}
          </button>
        </span>
        <RatingStars calificacion={cliente.calificacion} onClick={() => setOpen(true)} />
      </div>
      {open && (
        // El modal va por portal, pero los eventos de React igual suben por este
        // árbol: se cortan acá para que un click adentro no active un <Link> padre.
        <span onClick={(e) => e.stopPropagation()}>
          <CalificacionesClienteModal clienteId={cliente.id} nombre={nombre} onClose={() => setOpen(false)} />
        </span>
      )}
    </div>
  );
}

// Reseñas que los especialistas le dejaron a un cliente. Solo para ESPECIALISTA
// (el backend responde 403 a un CLIENTE, aunque pida su propio id).
export function CalificacionesClienteModal({
  clienteId,
  nombre,
  onClose,
}: {
  clienteId: string;
  nombre: string;
  onClose: () => void;
}) {
  const [data, setData] = useState<CalificacionesCliente | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getCalificacionesCliente(clienteId)
      .then(setData)
      .catch((err: Error) => setError(err.message || 'No se pudieron cargar las reseñas'));
  }, [clienteId]);

  return (
    <FormModal title={`Reseñas de ${nombre}`} onClose={onClose}>
      {error ? (
        <p className="text-sm text-error-texto">{error}</p>
      ) : !data ? (
        <div className="flex justify-center py-8">
          <div className="w-6 h-6 border-4 border-primario border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <div className="space-y-3">
          <RatingStars calificacion={{ promedio: data.promedio, cantidad: data.cantidad }} className="text-sm" />
          {data.calificaciones.length === 0 ? (
            <p className="text-sm text-texto-secundario">Todavía no tiene reseñas de especialistas.</p>
          ) : (
            <ul className="space-y-3">
              {data.calificaciones.map((c) => (
                <li key={c.id} className="rounded-xl border border-borde-suave bg-superficie-suave p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <StarDisplay value={c.puntuacion} size={14} />
                    <span className="text-xs text-texto-tenue">{formatDate(c.creadoEn)}</span>
                  </div>
                  <DesenlaceBadge desenlace={c.desenlace} />
                  {c.comentario && (
                    <p className="text-sm text-texto-cuerpo italic break-words">"{c.comentario}"</p>
                  )}
                  <div className="flex items-center gap-2 text-xs text-texto-secundario">
                    <Avatar
                      nombre={c.especialista.nombre}
                      apellido={c.especialista.apellido}
                      src={c.especialista.fotoUrl ?? undefined}
                      size="sm"
                    />
                    {c.especialista.nombre} {c.especialista.apellido}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </FormModal>
  );
}

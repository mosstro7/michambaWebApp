import { useState } from 'react';
import { crearCalificacion, isApiError } from '@/lib/api';
import type { DesenlaceTrabajo } from '@/types';
import { FormModal } from './Modal';
import { Button } from './Button';
import { DesenlaceBadge, PUNTAJE_LABEL, StarInput } from './Resenas';

const MAX_COMENTARIO = 500;

// Reseña opcional desde el chat (POST /calificaciones). Estrellas obligatorias,
// comentario opcional. La dirección la decide el backend por el rol.
export function ResenaModal({
  propuestaId,
  desenlace,
  nombreContraparte,
  onClose,
  onCreada,
  onDuplicada,
  onNoDisponible,
}: {
  propuestaId: string;
  desenlace: DesenlaceTrabajo;
  nombreContraparte: string | null;
  onClose: () => void;
  onCreada: () => void;
  // 409 CALIFICACION_DUPLICADA: ya la había dejado (otra pestaña).
  onDuplicada: () => void;
  // 409 CALIFICACION_NO_DISPONIBLE: la propuesta ya no admite reseña.
  onNoDisponible: () => void;
}) {
  const [puntuacion, setPuntuacion] = useState(0);
  const [comentario, setComentario] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!puntuacion) return;
    setError('');
    setIsSubmitting(true);
    try {
      await crearCalificacion(propuestaId, puntuacion, comentario);
      onCreada();
    } catch (err) {
      if (isApiError(err, 'CALIFICACION_DUPLICADA')) {
        onDuplicada();
        return;
      }
      if (isApiError(err, 'CALIFICACION_NO_DISPONIBLE')) {
        onNoDisponible();
        return;
      }
      setError((err as Error).message || 'No se pudo enviar la reseña');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormModal title="Dejar reseña" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="space-y-1 text-center">
          {nombreContraparte && (
            <p className="text-sm text-texto-medio">
              ¿Cómo fue tu experiencia con <span className="font-semibold text-texto">{nombreContraparte}</span>?
            </p>
          )}
          <DesenlaceBadge desenlace={desenlace} />
        </div>
        {error && (
          <div className="rounded-lg bg-error-suave px-4 py-3 text-sm text-error-fuerte border border-error-borde">{error}</div>
        )}
        <div className="space-y-2">
          <StarInput value={puntuacion} onChange={setPuntuacion} disabled={isSubmitting} />
          <p className="text-xs text-center text-texto-tenue h-4">
            {puntuacion > 0 ? PUNTAJE_LABEL[puntuacion] : 'Elegí de 1 a 5 estrellas'}
          </p>
        </div>
        <div>
          <label htmlFor="resena-comentario" className="block text-sm font-medium text-texto-cuerpo mb-1">
            Comentario <span className="text-texto-tenue font-normal">(opcional)</span>
          </label>
          <textarea
            id="resena-comentario"
            value={comentario}
            onChange={(e) => setComentario(e.target.value.slice(0, MAX_COMENTARIO))}
            maxLength={MAX_COMENTARIO}
            disabled={isSubmitting}
            placeholder="Contá cómo fue el trato y el trabajo..."
            className="w-full px-4 py-3 rounded-xl border border-borde-fuerte focus:ring-2 focus:ring-foco focus:border-transparent min-h-[100px] text-sm"
          />
          <p className="text-[11px] text-texto-tenue text-right mt-1">
            {comentario.length}/{MAX_COMENTARIO}
          </p>
        </div>
        <div className="flex gap-3">
          <Button type="button" variant="outline" className="flex-1" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" className="flex-1" isLoading={isSubmitting} disabled={!puntuacion}>
            Enviar reseña
          </Button>
        </div>
      </form>
    </FormModal>
  );
}

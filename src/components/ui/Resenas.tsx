import { useState } from 'react';
import { Star } from 'lucide-react';
import type { DesenlaceTrabajo, Reputacion } from '@/types';
import { cn } from '@/utils';

// ─── Cómo terminó el trabajo ────────────────────────────────────────────────

const DESENLACE: Record<DesenlaceTrabajo, { label: string; className: string }> = {
  FINALIZADO: { label: 'Trabajo finalizado', className: 'bg-primario-suave text-primario-fuerte border-primario-borde' },
  CANCELADO_POR_CLIENTE: { label: 'Cancelado por el cliente', className: 'bg-error-suave text-error-fuerte border-error-borde' },
  ESPECIALISTA_SE_RETIRO: { label: 'El especialista se retiró', className: 'bg-retirado-suave text-retirado border-retirado-borde' },
};

export function DesenlaceBadge({ desenlace, className }: { desenlace?: DesenlaceTrabajo | null; className?: string }) {
  if (!desenlace) return null;
  const d = DESENLACE[desenlace];
  if (!d) return null;
  return (
    <span
      className={cn(
        'inline-flex items-center text-[11px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap',
        d.className,
        className,
      )}
    >
      {d.label}
    </span>
  );
}

// ─── Estrellas ──────────────────────────────────────────────────────────────

const decimal = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function formatPromedio(promedio: number) {
  return decimal.format(promedio);
}

// "★ 4,8 · 6" o "Sin reseñas". Sin calificacion (respuesta vieja) no muestra nada.
export function RatingStars({
  calificacion,
  className,
  onClick,
}: {
  calificacion?: Reputacion | null;
  className?: string;
  onClick?: () => void;
}) {
  if (!calificacion) return null;
  const { promedio, cantidad } = calificacion;
  const sinResenas = promedio === null || cantidad === 0;
  const contenido = sinResenas ? (
    <span className="text-texto-tenue">Sin reseñas</span>
  ) : (
    <>
      <Star size={13} className="text-estrella fill-estrella flex-shrink-0" aria-hidden="true" />
      <span className="font-semibold text-texto-oscuro">{formatPromedio(promedio)}</span>
      <span className="text-texto-tenue">·</span>
      <span className="text-texto-secundario">{cantidad}</span>
    </>
  );
  const label = sinResenas
    ? 'Sin reseñas'
    : `${formatPromedio(promedio)} de 5, ${cantidad} reseña${cantidad !== 1 ? 's' : ''}`;
  const base = cn('inline-flex items-center gap-1 text-xs whitespace-nowrap', className);

  if (onClick && !sinResenas) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onClick();
        }}
        className={cn(base, 'rounded-full hover:bg-alerta-suave px-1 -mx-1 underline-offset-2 hover:underline')}
        aria-label={`${label}. Ver reseñas`}
      >
        {contenido}
      </button>
    );
  }
  return (
    <span className={base} aria-label={label}>
      {contenido}
    </span>
  );
}

// Fila de 5 estrellas de solo lectura.
export function StarDisplay({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <div className="flex gap-0.5" role="img" aria-label={`${value} de 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          size={size}
          aria-hidden="true"
          className={n <= Math.round(value) ? 'text-estrella fill-estrella' : 'text-estrella-vacia fill-estrella-vacia'}
        />
      ))}
    </div>
  );
}

// Selector de 1 a 5 estrellas.
export function StarInput({
  value,
  onChange,
  disabled,
  size = 36,
}: {
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean;
  size?: number;
}) {
  const [hovered, setHovered] = useState(0);
  return (
    <div className="flex gap-1 justify-center" role="radiogroup" aria-label="Puntaje">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} estrella${n !== 1 ? 's' : ''}`}
          disabled={disabled}
          onClick={() => onChange(n)}
          onMouseEnter={() => setHovered(n)}
          onMouseLeave={() => setHovered(0)}
          className="p-0.5 disabled:opacity-50"
        >
          <Star
            size={size}
            className={cn(
              'transition-colors',
              n <= (hovered || value) ? 'text-estrella fill-estrella' : 'text-estrella-vacia',
            )}
          />
        </button>
      ))}
    </div>
  );
}

export const PUNTAJE_LABEL = ['', 'Muy malo', 'Malo', 'Regular', 'Bueno', 'Excelente'];

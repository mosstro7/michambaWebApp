import { ReactNode } from 'react';
import { cn } from '@/utils';

interface EncabezadoSeccionProps {
  titulo: string;
  subtitulo?: ReactNode;
  /** A la izquierda del título (el botón de volver). */
  volver?: ReactNode;
  /** A la derecha del título (botones, filtros). */
  acciones?: ReactNode;
  /** Si las acciones no entran al lado del título, bajan a otra línea. */
  envolver?: boolean;
  className?: string;
}

// Título de pantalla: Playfair, subtítulo y una línea fina de acento que lo
// separa del contenido. El aire de abajo de la línea lo pone la pantalla.
export function EncabezadoSeccion({ titulo, subtitulo, volver, acciones, envolver, className }: EncabezadoSeccionProps) {
  return (
    <header
      className={cn(
        'flex justify-between gap-3 border-b border-acento/55 pb-4',
        envolver ? 'flex-wrap items-start' : 'items-center',
        className,
      )}
    >
      <div className="flex items-center min-w-0">
        {volver}
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">{titulo}</h1>
          {subtitulo && <p className="mt-0.5 text-texto-secundario text-sm">{subtitulo}</p>}
        </div>
      </div>
      {acciones}
    </header>
  );
}

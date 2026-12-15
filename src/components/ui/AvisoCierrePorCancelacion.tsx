import { AlertTriangle } from 'lucide-react';
import type { CanceladoPor } from '@/types';
import { textoCierrePorCancelacion } from '@/lib/propuestas';
import { cn } from '@/utils';

// Aviso fuerte de que un trabajo o una propuesta se cortó: rojo, con ícono de
// alerta y en negrita (antes era gris y pasaba desapercibido).
export function AvisoAlerta({
  titulo,
  detalle,
  className,
}: {
  titulo: string;
  detalle?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      data-testid="aviso-rojo"
      className={cn('flex items-start gap-2.5 rounded-xl bg-error-suave border border-error-borde-fuerte px-3 py-2.5', className)}
    >
      <AlertTriangle size={18} className="flex-shrink-0 mt-0.5 text-error" aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-sm font-bold text-error-fuerte">{titulo}</p>
        {detalle && <p className="text-xs text-error-fuerte/80 mt-0.5">{detalle}</p>}
      </div>
    </div>
  );
}

// Para el especialista: su propuesta PENDIENTE quedó cerrada porque el pedido se
// canceló o se dio de baja. No hubo trabajo: no lleva reseña ni consume cupo.
// El motivo de la baja no se muestra: el especialista no lo recibe.
export function AvisoCierrePorCancelacion({
  canceladoPor,
  className,
}: {
  canceladoPor?: CanceladoPor | null;
  className?: string;
}) {
  return (
    <AvisoAlerta
      titulo={textoCierrePorCancelacion(canceladoPor)}
      detalle="Tu propuesta quedó cerrada y no te consume cupo."
      className={className}
    />
  );
}

// Para el especialista: el trabajo que le habían aceptado se canceló.
export function AvisoTrabajoCancelado({
  canceladoPor,
  className,
}: {
  canceladoPor?: CanceladoPor | null;
  className?: string;
}) {
  return (
    <AvisoAlerta
      titulo={canceladoPor === 'ADMIN' ? 'Pedido dado de baja por moderación' : 'El cliente canceló el trabajo'}
      detalle="Se canceló después de que aceptaran tu propuesta."
      className={className}
    />
  );
}

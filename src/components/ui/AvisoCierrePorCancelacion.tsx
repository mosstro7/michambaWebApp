import { Ban, ShieldAlert } from 'lucide-react';
import type { CanceladoPor } from '@/types';
import { textoCierrePorCancelacion } from '@/lib/propuestas';
import { cn } from '@/utils';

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
  const Icono = canceladoPor === 'ADMIN' ? ShieldAlert : Ban;
  return (
    <div
      role="status"
      className={cn('flex items-start gap-2 rounded-xl bg-gray-100 border border-gray-200 px-3 py-2.5 text-sm', className)}
    >
      <Icono size={16} className="flex-shrink-0 mt-0.5 text-gray-500" aria-hidden="true" />
      <div>
        <p className="font-semibold text-gray-800">{textoCierrePorCancelacion(canceladoPor)}</p>
        <p className="text-xs text-gray-500">Tu propuesta quedó cerrada y no te consume cupo.</p>
      </div>
    </div>
  );
}

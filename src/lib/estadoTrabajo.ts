import { OrderStatus, ProposalStatus, type CanceladoPor, type Chat, type DesenlaceTrabajo } from '@/types';
import { esAbandonada, esCanceladaPorCliente, esCerradaPorCancelacion, type VistaPropuesta } from './propuestas';

type PropuestaEstado = { estado: ProposalStatus | string; desenlace?: DesenlaceTrabajo | null };

export interface EstadoTrabajo {
  label: string;
  className: string; // colores del badge
  // true: pendiente o en progreso (va arriba). false: terminado de alguna forma.
  activo: boolean;
}

const GRIS = 'bg-gray-200 text-gray-700';
const ROJO = 'bg-red-100 text-red-700';
const AMBAR = 'bg-amber-100 text-amber-800';
const TEAL = 'bg-teal-100 text-teal-800';
const AMARILLO = 'bg-yellow-100 text-yellow-800';

// Estado del trabajo de un chat (pedido + propuesta del especialista de ese
// chat), con el mismo criterio que estadoVisible de las propuestas pero con
// textos de trabajo: "En progreso", "Finalizado", "Cancelado por el cliente"...
// Sin propuesta (chat abierto antes de proponer) decide el estado del pedido.
export function estadoTrabajo(
  p: PropuestaEstado | null | undefined,
  vista: VistaPropuesta,
  pedidoEstado?: string,
  canceladoPor?: CanceladoPor | null,
): EstadoTrabajo {
  const esp = vista === 'especialista';
  const dadoDeBaja = { label: 'Dado de baja', className: GRIS, activo: false };

  if (!p) {
    if (pedidoEstado === OrderStatus.FINALIZADO) return { label: 'Finalizado', className: TEAL, activo: false };
    if (pedidoEstado === OrderStatus.CANCELADO) {
      if (canceladoPor === 'ADMIN') return dadoDeBaja;
      return { label: esp ? 'Pedido cancelado' : 'Cancelaste el pedido', className: GRIS, activo: false };
    }
    if (pedidoEstado === OrderStatus.EN_PROGRESO) {
      return { label: esp ? 'Eligieron a otro' : 'Elegiste a otro', className: GRIS, activo: false };
    }
    return { label: 'Sin propuesta', className: GRIS, activo: true };
  }

  if (esCerradaPorCancelacion(p)) {
    if (canceladoPor === 'ADMIN') return dadoDeBaja;
    return { label: esp ? 'Pedido cancelado' : 'Cancelaste el pedido', className: GRIS, activo: false };
  }
  if (esAbandonada(p)) {
    return { label: esp ? 'Te retiraste' : 'Se retiró', className: AMBAR, activo: false };
  }
  if (esCanceladaPorCliente(p, pedidoEstado)) {
    if (canceladoPor === 'ADMIN') return dadoDeBaja;
    return { label: esp ? 'Cancelado por el cliente' : 'Cancelaste el trabajo', className: ROJO, activo: false };
  }
  switch (p.estado) {
    case ProposalStatus.ACEPTADA:
      return p.desenlace === 'FINALIZADO' || pedidoEstado === OrderStatus.FINALIZADO
        ? { label: 'Finalizado', className: TEAL, activo: false }
        : { label: 'En progreso', className: 'bg-teal-600 text-white', activo: true };
    case ProposalStatus.RECHAZADA:
      return { label: esp ? 'Eligieron a otro' : 'Elegiste a otro', className: GRIS, activo: false };
    case ProposalStatus.RETIRADA:
      return { label: esp ? 'Retiraste la propuesta' : 'Retiró la propuesta', className: GRIS, activo: false };
    default:
      return { label: 'Propuesta pendiente', className: AMARILLO, activo: true };
  }
}

// La propuesta del chat: la más nueva de ese especialista en ese pedido (puede
// haber varias si se retiró y volvió a proponer).
export function propuestaDelChat<T extends { pedidoId?: string; especialistaId: string; createdAt: string }>(
  chat: Chat,
  propuestas: T[],
  pedidoIdDe: (p: T) => string | undefined,
): T | null {
  const pedidoId = chat.pedido?.id ?? chat.pedidoId;
  let mejor: T | null = null;
  for (const p of propuestas) {
    if (pedidoIdDe(p) !== pedidoId || p.especialistaId !== chat.especialistaId) continue;
    if (!mejor || p.createdAt > mejor.createdAt) mejor = p;
  }
  return mejor;
}

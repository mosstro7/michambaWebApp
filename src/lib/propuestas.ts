import { OrderStatus, ProposalStatus, type CanceladoPor, type DesenlaceTrabajo } from '@/types';

type PropuestaEstado = { estado: ProposalStatus | string; desenlace?: DesenlaceTrabajo | null };

// Se retiró después de ser aceptado: no se reactiva ni se edita.
export function esAbandonada(p: PropuestaEstado) {
  return p.estado === ProposalStatus.RETIRADA && p.desenlace === 'ESPECIALISTA_SE_RETIRO';
}

// El pedido se canceló (cliente) o se dio de baja (admin) mientras la propuesta
// estaba PENDIENTE: CANCELADA sin desenlace. No hubo trabajo: sin reseña, chat
// cerrado y no consume cupo. La reseña se decide siempre por desenlace, nunca
// por estado.
export function esCerradaPorCancelacion(p: PropuestaEstado) {
  return p.estado === ProposalStatus.CANCELADA && !p.desenlace;
}

// Texto para el especialista de una propuesta cerrada por cancelación. Sin
// canceladoPor (dato que todavía no llegó) se asume el cliente.
export function textoCierrePorCancelacion(canceladoPor?: CanceladoPor | null) {
  return canceladoPor === 'ADMIN' ? 'Pedido dado de baja por moderación' : 'El cliente canceló el pedido';
}

// El cliente canceló con la propuesta aceptada (CANCELADA con desenlace). Tolera
// las históricas que siguen ACEPTADA en un pedido CANCELADO (con o sin desenlace).
export function esCanceladaPorCliente(p: PropuestaEstado, pedidoEstado?: string) {
  return (
    (p.estado === ProposalStatus.CANCELADA && !!p.desenlace) ||
    (p.estado === ProposalStatus.ACEPTADA &&
      (p.desenlace === 'CANCELADO_POR_CLIENTE' || pedidoEstado === OrderStatus.CANCELADO))
  );
}

export type VistaPropuesta = 'cliente' | 'especialista';

export interface EstadoVisible {
  label: string;
  className: string; // colores para un badge
}

// Etiqueta del estado de una propuesta según quién la mira.
export function estadoVisible(
  p: PropuestaEstado,
  vista: VistaPropuesta,
  pedidoEstado?: string,
  canceladoPor?: CanceladoPor | null,
): EstadoVisible {
  if (esCerradaPorCancelacion(p)) {
    return canceladoPor === 'ADMIN'
      ? { label: 'Dado de baja', className: 'bg-gray-200 text-gray-700' }
      : { label: 'Pedido cancelado', className: 'bg-gray-200 text-gray-700' };
  }
  if (esAbandonada(p)) {
    return vista === 'especialista'
      ? { label: 'Te retiraste del trabajo', className: 'bg-amber-100 text-amber-800' }
      : { label: 'Se retiró', className: 'bg-amber-100 text-amber-800' };
  }
  if (esCanceladaPorCliente(p, pedidoEstado)) {
    return { label: 'Cancelada', className: 'bg-red-100 text-red-700' };
  }
  switch (p.estado) {
    case ProposalStatus.ACEPTADA:
      return p.desenlace === 'FINALIZADO' || pedidoEstado === OrderStatus.FINALIZADO
        ? { label: 'Finalizada', className: 'bg-teal-100 text-teal-800' }
        : { label: 'Aceptada', className: 'bg-teal-100 text-teal-700' };
    case ProposalStatus.RECHAZADA:
      return { label: 'Rechazada', className: 'bg-red-100 text-red-600' };
    case ProposalStatus.RETIRADA:
      return { label: 'Retirada', className: 'bg-gray-200 text-gray-600' };
    default:
      return { label: 'Pendiente', className: 'bg-yellow-100 text-yellow-700' };
  }
}

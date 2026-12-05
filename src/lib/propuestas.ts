import { OrderStatus, ProposalStatus, type DesenlaceTrabajo } from '@/types';

type PropuestaEstado = { estado: ProposalStatus | string; desenlace?: DesenlaceTrabajo | null };

// Se retiró después de ser aceptado: no se reactiva ni se edita.
export function esAbandonada(p: PropuestaEstado) {
  return p.estado === ProposalStatus.RETIRADA && p.desenlace === 'ESPECIALISTA_SE_RETIRO';
}

// El cliente canceló con la propuesta aceptada. Tolera las históricas que siguen
// ACEPTADA en un pedido CANCELADO (con o sin desenlace cargado).
export function esCanceladaPorCliente(p: PropuestaEstado, pedidoEstado?: string) {
  return (
    p.estado === ProposalStatus.CANCELADA ||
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
export function estadoVisible(p: PropuestaEstado, vista: VistaPropuesta, pedidoEstado?: string): EstadoVisible {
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

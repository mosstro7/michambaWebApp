import { useEffect, useMemo, useState } from 'react';
import { getCalificacionesPendientes } from '@/lib/api';
import { estadoTrabajo, propuestaDelChat, type EstadoTrabajo } from '@/lib/estadoTrabajo';
import type { Chat, ProposalWithOrder } from '@/types';

export interface InfoChat {
  // undefined mientras no llegaron las propuestas: la tarjeta no muestra badge.
  estado?: EstadoTrabajo;
  resenaPendiente: boolean;
}

// Reseñas pendientes del usuario, por chat (para marcar las tarjetas).
function useResenasPendientes(): Set<string> {
  const [ids, setIds] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    getCalificacionesPendientes()
      .then((items) => setIds(new Set(items.map((i) => i.chatId).filter((id): id is string => !!id))))
      .catch((err) => console.error('[useEstadosChats] reseñas pendientes:', err));
  }, []);
  return ids;
}

// ESPECIALISTA: el estado sale de sus propias propuestas (GET /proposals/mine,
// que Mis Trabajos ya pide), que traen pedido.estado y canceladoPor.
export function useEstadosChatsEspecialista(
  chats: Chat[],
  propuestas: ProposalWithOrder[] | null,
): Map<string, InfoChat> {
  const pendientes = useResenasPendientes();
  return useMemo(() => {
    const m = new Map<string, InfoChat>();
    for (const chat of chats) {
      const p = propuestas ? propuestaDelChat(chat, propuestas, (x) => x.pedidoId ?? x.pedido?.id) : null;
      const pedidoEstado = p?.pedido?.estado ?? chat.pedido?.estado;
      m.set(chat.id, {
        estado: propuestas ? estadoTrabajo(p, 'especialista', pedidoEstado, p?.pedido?.canceladoPor) : undefined,
        resenaPendiente: pendientes.has(chat.id),
      });
    }
    return m;
  }, [chats, propuestas, pendientes]);
}

// CLIENTE: GET /chats trae la propuesta del especialista de cada chat
// (estado y desenlace) y pedido.canceladoPor, así que no hace falta pedir nada más.
export function useEstadosChatsCliente(chats: Chat[]): Map<string, InfoChat> {
  const pendientes = useResenasPendientes();
  return useMemo(() => {
    const m = new Map<string, InfoChat>();
    for (const chat of chats) {
      m.set(chat.id, {
        estado: estadoTrabajo(chat.propuesta ?? null, 'cliente', chat.pedido?.estado, chat.pedido?.canceladoPor),
        resenaPendiente: pendientes.has(chat.id),
      });
    }
    return m;
  }, [chats, pendientes]);
}

// Activos primero (por actividad, como viene la lista) y después los
// terminados; entre los terminados, arriba los que tienen la reseña pendiente.
export function separarPorEstado<T extends { id: string }>(
  items: T[],
  info: (item: T) => InfoChat | undefined,
): { activos: T[]; terminados: T[] } {
  const activos: T[] = [];
  const conResena: T[] = [];
  const resto: T[] = [];
  for (const it of items) {
    const i = info(it);
    if (!i?.estado || i.estado.activo) activos.push(it);
    else if (i.resenaPendiente) conResena.push(it);
    else resto.push(it);
  }
  return { activos, terminados: [...conResena, ...resto] };
}

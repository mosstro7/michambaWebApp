import { useEffect, useMemo, useState } from 'react';
import { getCalificacionesPendientes, getMyOrders, getProposalsByOrder } from '@/lib/api';
import { estadoTrabajo, propuestaDelChat, type EstadoTrabajo } from '@/lib/estadoTrabajo';
import type { CanceladoPor, Chat, Proposal, ProposalWithOrder } from '@/types';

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

// CLIENTE: GET /chats no trae la propuesta ni canceladoPor, y GET /chats/:id
// marca el chat como leído. Se piden las propuestas de cada pedido con chats
// (GET /proposals?orderId=, solo lectura) y canceladoPor de GET /orders/mine.
export function useEstadosChatsCliente(chats: Chat[]): Map<string, InfoChat> {
  const pendientes = useResenasPendientes();
  const [propuestas, setPropuestas] = useState<Record<string, Proposal[]>>({});
  const [canceladoPor, setCanceladoPor] = useState<Record<string, CanceladoPor | null | undefined>>({});
  const [listo, setListo] = useState(false);

  // Clave estable: solo se vuelve a pedir si cambian los pedidos (un mensaje
  // nuevo reordena la lista pero no cambia los pedidos).
  const pedidoIds = useMemo(
    () => [...new Set(chats.map((c) => c.pedido?.id ?? c.pedidoId).filter((id): id is string => !!id))].sort(),
    [chats],
  );
  const clave = pedidoIds.join(',');

  useEffect(() => {
    if (pedidoIds.length === 0) {
      setListo(true);
      return;
    }
    let vigente = true;
    Promise.all([
      Promise.all(
        pedidoIds.map((id) =>
          getProposalsByOrder(id)
            .then((ps) => [id, ps] as const)
            .catch(() => [id, null] as const),
        ),
      ),
      getMyOrders().catch(() => []),
    ]).then(([porPedido, pedidos]) => {
      if (!vigente) return;
      const props: Record<string, Proposal[]> = {};
      for (const [id, ps] of porPedido) if (ps) props[id] = ps;
      setPropuestas(props);
      setCanceladoPor(Object.fromEntries(pedidos.map((o) => [o.id, o.canceladoPor])));
      setListo(true);
    });
    return () => {
      vigente = false;
    };
  }, [clave]);

  return useMemo(() => {
    const m = new Map<string, InfoChat>();
    for (const chat of chats) {
      const pedidoId = chat.pedido?.id ?? chat.pedidoId ?? '';
      const ps = propuestas[pedidoId];
      // Si las propuestas de ese pedido no se pudieron leer, sin badge (mejor
      // nada que un estado inventado).
      const estado =
        listo && ps
          ? // GET /proposals?orderId= no trae pedidoId en cada propuesta: ya son todas de ese pedido.
            estadoTrabajo(propuestaDelChat(chat, ps, () => pedidoId), 'cliente', chat.pedido?.estado, canceladoPor[pedidoId])
          : undefined;
      m.set(chat.id, { estado, resenaPendiente: pendientes.has(chat.id) });
    }
    return m;
  }, [chats, propuestas, canceladoPor, listo, pendientes]);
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

import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Chat, estaInactivo } from '@/types';
import { useChatStore } from '@/store/chatStore';
import { useAuthStore } from '@/store/authStore';
import { CuentaDesactivadaBadge } from '@/components/ui/CuentaDesactivada';
import { NoLeidosBadge, horaMensaje } from '@/components/ui/NoLeidos';
import { useEstadosChatsCliente, type InfoChat } from '@/hooks/useEstadosChats';
import { EstadoTrabajoBadges, TituloTerminados } from '@/components/ui/EstadoTrabajoBadge';
import { ArrowRight } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { EncabezadoSeccion } from '@/components/ui/EncabezadoSeccion';
import { cn } from '@/utils';

interface PedidoChats {
  pedidoId: string;
  titulo: string;
  chats: Chat[];
}

// Agrupa los chats de GET /chats por pedido. El orden de los grupos sigue al
// de la lista (el chat con el último mensaje más nuevo arriba).
function agruparPorPedido(chats: Chat[]): PedidoChats[] {
  const grupos = new Map<string, PedidoChats>();
  for (const chat of chats) {
    const pedidoId = chat.pedido?.id ?? chat.pedidoId ?? chat.id;
    let g = grupos.get(pedidoId);
    if (!g) {
      g = { pedidoId, titulo: chat.pedido?.titulo || 'Pedido', chats: [] };
      grupos.set(pedidoId, g);
    }
    g.chats.push(chat);
  }
  return [...grupos.values()];
}

export function ContactArea() {
  // Los chats viven en el store: el socket de notificaciones los actualiza en
  // vivo (chat:actualizado) sin recargar la pantalla.
  const chatsStore = useChatStore((s) => s.chats);
  const chats = useMemo(() => chatsStore ?? [], [chatsStore]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    useChatStore
      .getState()
      .load()
      .catch((err) => setError(err.message || 'Error al cargar'))
      .finally(() => setIsLoading(false));
  }, []);

  // Estado del trabajo de cada chat. Un pedido va a "Terminados" cuando todos
  // sus chats terminaron; los que tienen una reseña pendiente van primero.
  const infoChats = useEstadosChatsCliente(chats);
  const { activos, terminados } = useMemo(() => {
    const grupos = agruparPorPedido(chats);
    const activo = (g: PedidoChats) =>
      g.chats.some((c) => {
        const e = infoChats.get(c.id)?.estado;
        return !e || e.activo;
      });
    const conResena = (g: PedidoChats) => g.chats.some((c) => infoChats.get(c.id)?.resenaPendiente);
    const term = grupos.filter((g) => !activo(g));
    return {
      activos: grupos.filter(activo),
      terminados: [...term.filter(conResena), ...term.filter((g) => !conResena(g))],
    };
  }, [chats, infoChats]);

  if (isLoading) {
    return (
      <div className="flex justify-center items-center py-20">
        <div className="w-8 h-8 border-4 border-primario border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="py-20 text-center">
        <p className="text-error-texto font-medium">{error}</p>
        <Button onClick={() => window.location.reload()} className="mt-4" variant="outline">
          Reintentar
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6 pt-4 pb-20">
      <EncabezadoSeccion titulo="Área de Contacto" subtitulo="Tus chats con especialistas, por pedido" />

      {activos.length + terminados.length === 0 ? (
        <div className="py-16 text-center space-y-2">
          <p className="text-texto-secundario font-medium">No tenés chats activos</p>
          <p className="text-sm text-texto-tenue">
            Aquí verás los chats que inicies con especialistas en tus pedidos.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {activos.map((g) => (
            <OrderContactGroup key={g.pedidoId} titulo={g.titulo} chats={g.chats} info={infoChats} />
          ))}
          {terminados.length > 0 && (
            <div className="space-y-6">
              <TituloTerminados cantidad={terminados.length} />
              {terminados.map((g) => (
                <OrderContactGroup key={g.pedidoId} titulo={g.titulo} chats={g.chats} info={infoChats} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function OrderContactGroup({ titulo, chats, info }: { titulo: string; chats: Chat[]; info: Map<string, InfoChat> }) {
  return (
    // Un bloque por pedido: el título y sus chats adentro del mismo marco.
    <section className="bg-superficie border border-borde rounded-3xl shadow-sm overflow-hidden" data-testid="grupo-pedido">
      <h2 className="font-titulo font-semibold text-texto px-4 pt-4 pb-3 break-words">{titulo}</h2>
      <div className="border-t border-borde-suave divide-y divide-borde-suave">
        {chats.map((chat) => (
          <SpecialistChatRow key={chat.id} chat={chat} info={info.get(chat.id)} />
        ))}
      </div>
    </section>
  );
}

function SpecialistChatRow({ chat, info }: { chat: Chat; info?: InfoChat }) {
  const terminado = info?.estado ? !info.estado.activo : false;
  const especialista = chat.especialista;
  const nombreEspecialista = especialista
    ? `${especialista.nombre} ${especialista.apellido}`.trim()
    : 'Especialista';
  const ultimoMensaje = chat.ultimoMensaje?.contenido || chat.ultimoMensaje?.content;
  const noLeidos = chat.mensajesNoLeidos ?? 0;
  const miId = useAuthStore((s) => s.user?.id);
  const esMio = !!miId && chat.ultimoMensaje?.remitenteId === miId;

  return (
    <Link
      to={`/chats/${chat.id}`}
      data-testid="chat-card"
      data-chat-id={chat.id}
      className={cn(
        // El anillo de foco va hacia adentro: el bloque recorta lo que sobresale.
        'flex items-center gap-3 p-4 transition-colors hover:bg-superficie-hover focus-visible:-outline-offset-2',
        terminado && 'bg-superficie-suave/80',
        noLeidos > 0 && 'bg-primario-suave/40',
      )}
    >
      <Avatar
        nombre={especialista?.nombre || 'E'}
        apellido={especialista?.apellido}
        src={especialista?.fotoUrl ?? undefined}
        size="md"
      />
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-2">
          <p className="flex-1 min-w-0 font-semibold text-texto truncate">{nombreEspecialista}</p>
          {chat.ultimoMensaje?.createdAt && (
            <span
              className={cn('flex-shrink-0 text-xs', noLeidos > 0 ? 'text-primario font-semibold' : 'text-texto-tenue')}
              data-testid="chat-hora"
            >
              {horaMensaje(chat.ultimoMensaje.createdAt)}
            </span>
          )}
        </div>
        {estaInactivo(especialista) && <CuentaDesactivadaBadge className="mb-0.5" />}
        <div className="flex items-center gap-2">
          <p
            className={cn('flex-1 min-w-0 text-sm truncate', noLeidos > 0 ? 'text-texto font-semibold' : 'text-texto-tenue')}
            data-testid="chat-ultimo"
          >
            {ultimoMensaje ? `${esMio ? 'Vos: ' : ''}${ultimoMensaje}` : 'Sin mensajes aún'}
          </p>
          <NoLeidosBadge count={noLeidos} className="flex-shrink-0" />
        </div>
        <EstadoTrabajoBadges info={info} className="mt-1.5" />
      </div>
      <ArrowRight size={16} className="text-primario-medio flex-shrink-0" />
    </Link>
  );
}

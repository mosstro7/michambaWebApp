import { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getMyProposals } from '@/lib/api';
import { useChatStore } from '@/store/chatStore';
import { NoLeidosBadge, horaMensaje } from '@/components/ui/NoLeidos';
import { useEstadosChatsEspecialista, separarPorEstado, type InfoChat } from '@/hooks/useEstadosChats';
import { EstadoTrabajoBadges, TituloTerminados } from '@/components/ui/EstadoTrabajoBadge';
import { Chat, ProposalWithOrder, Role, estaInactivo } from '@/types';
import { CuentaDesactivadaBadge } from '@/components/ui/CuentaDesactivada';
import { esAbandonada, esCanceladaPorCliente, esCerradaPorCancelacion, estadoVisible } from '@/lib/propuestas';
import { AvisoAlerta, AvisoCierrePorCancelacion, AvisoTrabajoCancelado } from '@/components/ui/AvisoCierrePorCancelacion';
import { useAuthStore } from '@/store/authStore';
import { useCupo } from '@/hooks/useCupo';
import { CupoPropuestas } from '@/components/ui/CupoPropuestas';
import { PedirPremium } from '@/components/ui/PedirPremium';
import { ResenasPendientes } from '@/components/ui/ResenasPendientes';
import { formatCurrency, cn } from '@/utils';
import { MapPin, User, ArrowRight, MessageCircle, FileText } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { EncabezadoSeccion } from '@/components/ui/EncabezadoSeccion';

type Tab = 'trabajos' | 'propuestas';

// Qué hay en cada pestaña: una línea debajo de las pestañas.
const EXPLICACION: Record<Tab, string> = {
  trabajos: 'Tus chats con clientes, por trabajo: arriba los que siguen en curso.',
  propuestas: 'Todo lo que enviaste y en qué quedó cada propuesta.',
};

export function MyJobs() {
  const [activeTab, setActiveTab] = useState<Tab>('trabajos');
  // Los chats viven en el store: el socket de notificaciones los actualiza en
  // vivo (chat:actualizado) sin recargar la pantalla.
  const chatsStore = useChatStore((s) => s.chats);
  const chats = useMemo(() => chatsStore ?? [], [chatsStore]);
  const [allProposals, setAllProposals] = useState<ProposalWithOrder[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const isEspecialista = useAuthStore((s) => s.user?.rol === Role.ESPECIALISTA);
  const { plan, cupo, solicitudPlan, setSolicitudPlan, refresh: refreshCupo } = useCupo(isEspecialista);

  useEffect(() => {
    Promise.all([useChatStore.getState().load(), getMyProposals()])
      .then(([, proposalsData]) => {
        setAllProposals(proposalsData);
      })
      .catch((err) => setError(err.message || 'Error al cargar'))
      .finally(() => setIsLoading(false));
  }, []);

  // Estado del trabajo de cada chat (de sus propias propuestas) y separación:
  // primero los activos, después los terminados.
  const infoChats = useEstadosChatsEspecialista(chats, isLoading ? null : allProposals);
  const { activos, terminados } = useMemo(
    () => separarPorEstado(chats, (c) => infoChats.get(c.id)),
    [chats, infoChats],
  );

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

  const propuestas = allProposals;

  return (
    <div className="space-y-0 pt-4 pb-20">
      <div className="mb-5">
        <EncabezadoSeccion titulo="Mis Trabajos" subtitulo="Seguimiento de tus propuestas y trabajos activos" />
        {isEspecialista && <CupoPropuestas plan={plan} cupo={cupo} className="mt-5" />}
        {isEspecialista && (
          <PedirPremium
            plan={plan}
            solicitud={solicitudPlan}
            onSolicitudChange={setSolicitudPlan}
            onRecargar={refreshCupo}
            className="mt-2"
          />
        )}
      </div>

      <ResenasPendientes className="mb-5" />

      {/* Tabs */}
      <div className="flex border-b border-borde" role="tablist">
        <TabButton
          active={activeTab === 'trabajos'}
          icon={<MessageCircle size={15} />}
          label="Conversaciones"
          count={activos.length}
          countLabel={`${activos.length} activo${activos.length !== 1 ? 's' : ''}`}
          onClick={() => setActiveTab('trabajos')}
        />
        <TabButton
          active={activeTab === 'propuestas'}
          icon={<FileText size={15} />}
          label="Mis Propuestas"
          count={propuestas.length}
          onClick={() => setActiveTab('propuestas')}
        />
      </div>
      <p className="text-xs text-texto-secundario mt-2 mb-4" data-testid="tab-explicacion">
        {EXPLICACION[activeTab]}
      </p>

      {activeTab === 'trabajos' ? (
        chats.length === 0 ? (
          <EmptyState
            message="Todavía no tenés conversaciones"
            detail="Acá vas a ver tus chats cuando un cliente te elija o te escriba."
          />
        ) : (
          <div className="space-y-3">
            {activos.length === 0 && (
              <p className="text-sm text-texto-tenue text-center py-4">No tenés conversaciones en curso.</p>
            )}
            {activos.map((chat) => (
              <ChatJobCard key={chat.id} chat={chat} info={infoChats.get(chat.id)} />
            ))}
            {terminados.length > 0 && (
              <>
                <TituloTerminados cantidad={terminados.length} />
                {terminados.map((chat) => (
                  <ChatJobCard key={chat.id} chat={chat} info={infoChats.get(chat.id)} />
                ))}
              </>
            )}
          </div>
        )
      ) : propuestas.length === 0 ? (
        <EmptyState
          message="No enviaste propuestas aún"
          detail="Explorá el feed y postulate a pedidos que te interesen."
        />
      ) : (
        <div className="space-y-3">
          {propuestas.map((p) => (
            <ProposalRow key={p.id} proposal={p} />
          ))}
        </div>
      )}
    </div>
  );
}

function TabButton({
  active,
  icon,
  label,
  count,
  countLabel,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  count: number;
  // Aclaración del número (title y lector de pantalla), p. ej. "2 activos".
  countLabel?: string;
  onClick: () => void;
}) {
  return (
    <button
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        // whitespace-nowrap: con "Conversaciones" las dos pestañas apenas entran en 375 px.
        'flex items-center gap-1.5 px-3 sm:px-4 py-3 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors',
        active
          ? 'border-primario-medio text-primario'
          : 'border-transparent text-texto-secundario hover:text-texto-cuerpo',
      )}
    >
      {icon}
      {label}
      <span
        title={countLabel}
        aria-label={countLabel}
        className={cn(
          'text-[10px] font-bold px-1.5 py-0.5 rounded-full ml-0.5',
          active ? 'bg-primario-tenue text-primario' : 'bg-superficie-hundida text-texto-secundario',
        )}
      >
        {count}
      </span>
    </button>
  );
}

function EmptyState({ message, detail }: { message: string; detail: string }) {
  return (
    <div className="py-16 text-center space-y-2">
      <p className="text-texto-secundario font-medium">{message}</p>
      <p className="text-sm text-texto-tenue">{detail}</p>
    </div>
  );
}

// ─── Tarjeta de chat activo ──────────────────────────────────────────────────

function ChatJobCard({ chat, info }: { chat: Chat; info?: InfoChat }) {
  const terminado = info?.estado ? !info.estado.activo : false;
  const pedido = chat.pedido;
  const cliente = pedido?.cliente;
  const nombreCliente = cliente ? `${cliente.nombre} ${cliente.apellido}`.trim() : null;
  const ultimoMensaje = chat.ultimoMensaje?.contenido || chat.ultimoMensaje?.content;
  const noLeidos = chat.mensajesNoLeidos ?? 0;
  const miId = useAuthStore((s) => s.user?.id);
  const esMio = !!miId && chat.ultimoMensaje?.remitenteId === miId;

  return (
    <Link to={`/chats/${chat.id}`} data-testid="chat-card" data-chat-id={chat.id}>
      <Card
        className={cn(
          'hover:border-primario-vivo transition-colors',
          terminado && 'bg-superficie-suave/80',
          noLeidos > 0 && 'border-primario-vivo bg-primario-suave/40',
        )}
      >
        <div className="flex items-start gap-3">
          {cliente ? (
            <Avatar
              nombre={cliente.nombre}
              apellido={cliente.apellido}
              src={cliente.fotoUrl ?? undefined}
              size="md"
            />
          ) : (
            <div className="w-12 h-12 bg-superficie-hundida rounded-full flex items-center justify-center flex-shrink-0">
              <User size={20} className="text-icono" />
            </div>
          )}

          <div className="flex-1 min-w-0">
            <div className="flex items-baseline gap-2">
              <h2 className="flex-1 min-w-0 font-titulo font-semibold text-texto truncate">{pedido?.titulo || 'Pedido'}</h2>
              {chat.ultimoMensaje?.createdAt && (
                <span
                  className={cn('flex-shrink-0 text-xs', noLeidos > 0 ? 'text-primario font-semibold' : 'text-texto-tenue')}
                  data-testid="chat-hora"
                >
                  {horaMensaje(chat.ultimoMensaje.createdAt)}
                </span>
              )}
            </div>
            {nombreCliente ? (
              <p className="text-sm text-primario font-medium">
                {nombreCliente}
                {estaInactivo(cliente) && <CuentaDesactivadaBadge className="ml-2 align-middle" />}
              </p>
            ) : (
              <p className="text-sm text-texto-tenue italic">Cliente</p>
            )}
            <div className="flex items-center gap-2 mt-1">
              <p
                className={cn('flex-1 min-w-0 text-sm truncate', noLeidos > 0 ? 'text-texto font-semibold' : 'text-texto-tenue')}
                data-testid="chat-ultimo"
              >
                {ultimoMensaje ? `${esMio ? 'Vos: ' : ''}${ultimoMensaje}` : 'Sin mensajes aún'}
              </p>
              <NoLeidosBadge count={noLeidos} className="flex-shrink-0" />
            </div>
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-borde-suave flex items-center justify-between gap-2 text-sm text-texto-secundario">
          <EstadoTrabajoBadges info={info} className="min-w-0" />
          <span className="flex items-center gap-1 flex-shrink-0 ml-auto">
            Abrir chat
            <ArrowRight size={16} className="text-primario-medio" />
          </span>
        </div>
      </Card>
    </Link>
  );
}

// ─── Fila de propuesta enviada ───────────────────────────────────────────────

function ProposalRow({ proposal }: { proposal: ProposalWithOrder }) {
  const pedido = proposal.pedido;
  const navigate = useNavigate();
  const isPedidoCancelado = esCanceladaPorCliente(proposal, pedido?.estado);
  const cerradaPorCancelacion = esCerradaPorCancelacion(proposal);
  const abandonada = esAbandonada(proposal);
  const estado = estadoVisible(proposal, 'especialista', pedido?.estado, pedido?.canceladoPor);

  return (
    <Card
      className={cn(
        'transition-colors',
        isPedidoCancelado || cerradaPorCancelacion || abandonada ? 'border-error-borde' : 'hover:border-borde-fuerte',
      )}
    >
      {isPedidoCancelado && <AvisoTrabajoCancelado canceladoPor={pedido?.canceladoPor} className="mb-4" />}
      {cerradaPorCancelacion && <AvisoCierrePorCancelacion canceladoPor={pedido?.canceladoPor} className="mb-4" />}
      {abandonada && <AvisoAlerta titulo="Te retiraste del trabajo" detalle="Fue después de que te aceptaran." className="mb-4" />}
      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="font-sans font-bold text-texto truncate">
              {pedido?.titulo || 'Pedido'}
            </h2>
            {proposal.version != null && (
              <span className="text-[10px] font-semibold text-texto-tenue bg-superficie-hundida px-1.5 py-0.5 rounded-full flex-shrink-0">
                v{proposal.version}
              </span>
            )}
          </div>
          {pedido?.barrio && (
            <p className="text-xs text-texto-tenue flex items-center gap-1 mt-0.5">
              <MapPin size={11} />
              {pedido.barrio}
            </p>
          )}
          <div className="flex items-center gap-2 mt-2">
            <span
              className={cn(
                'text-[10px] font-bold px-2 py-1 rounded-full',
                estado.className,
              )}
            >
              {estado.label}
            </span>
            <span className="text-sm font-bold text-texto">
              {formatCurrency(proposal.precioOferta)}
            </span>
          </div>
        </div>

        <Button
          size="sm"
          variant="outline"
          className="flex-shrink-0 rounded-lg"
          onClick={() => navigate(`/order/${proposal.pedidoId ?? proposal.pedido?.id}`)}
          rightIcon={<ArrowRight size={14} />}
        >
          Ver detalle
        </Button>
      </div>
    </Card>
  );
}

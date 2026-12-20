import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import {
  getChatMessages,
  getChat,
  getOrder,
  acceptProposal,
  updateProposalStatus,
  createReport,
  cancelOrder,
  isApiError,
  propuestaActualizada,
} from '@/lib/api';
import { CuentaDesactivadaAviso, CuentaDesactivadaBadge } from '@/components/ui/CuentaDesactivada';
import { useAuthStore } from '@/store/authStore';
import { useChat } from '@/hooks/useChat';
import { Button } from '@/components/ui/Button';
import { ConfirmModal, SuccessModal, FormModal, Portal } from '@/components/ui/Modal';
import { FinalizarModal } from '@/components/ui/FinalizarModal';
import { ChevronLeft, Send, Wifi, WifiOff, Flag, FileText, X, Lock, Star, CheckCircle, Check } from 'lucide-react';
import { ResenaModal } from '@/components/ui/ResenaModal';
import { formatDateTime, formatCurrency, cn } from '@/utils';
import { Avatar } from '@/components/ui/Avatar';
import { OficioChips } from '@/components/ui/CategoryMultiSelect';
import {
  esAbandonada,
  esCanceladaPorCliente,
  esCerradaPorCancelacion,
  estadoVisible,
  textoCierrePorCancelacion,
  textoPropuestaActualizada,
} from '@/lib/propuestas';
import { AvisoCierrePorCancelacion } from '@/components/ui/AvisoCierrePorCancelacion';
import {
  Chat as ChatType,
  Role,
  ProposalStatus,
  OrderStatus,
  estaInactivo,
  type CanceladoPor,
  type Category,
  type PersonaResumen,
} from '@/types';

type ChatProposal = NonNullable<ChatType['propuesta']>;

export function Chat() {
  const { id: chatId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuthStore();

  const tituloFromState = (location.state as any)?.titulo as string | undefined;

  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [chatInfo, setChatInfo] = useState<ChatType | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [mobileProposalOpen, setMobileProposalOpen] = useState(false);
  const [localFinalizado, setLocalFinalizado] = useState(false);
  const [toastError, setToastError] = useState<string | null>(null);
  const [resenaOpen, setResenaOpen] = useState(false);
  // Propuesta que ya reseñé en esta pantalla (o que dio 409 duplicada): hasta
  // que el chat se relea, muestra "Ya dejaste tu reseña" en lugar del botón.
  const [resenaHechaId, setResenaHechaId] = useState<string | null>(null);
  const [resenaEnviada, setResenaEnviada] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const typingDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSocketError = useCallback((msg: string) => setToastError(msg), []);

  // Reconexión del socket o vuelta a la pestaña: se releen mensajes y chat.
  const resyncRef = useRef<() => void>(() => {});
  const handleResync = useCallback(() => resyncRef.current(), []);

  const { messages, setMessages, isTyping, connected, sendMessage, emitTyping } = useChat(chatId, handleSocketError, handleResync);

  useEffect(() => {
    resyncRef.current = () => {
      if (!chatId) return;
      getChatMessages(chatId)
        .then((delServidor) =>
          // Los temporales que el servidor todavía no confirmó se conservan al final.
          setMessages((prev) => [
            ...delServidor,
            ...prev.filter(
              (m) =>
                m.id.startsWith('temp-') &&
                !delServidor.some((s) => s.remitenteId === m.remitenteId && s.contenido === m.contenido),
            ),
          ]),
        )
        .catch((err) => console.error('[Chat] resync mensajes:', err));
      getChat(chatId)
        .then(setChatInfo)
        .catch((err) => console.error('[Chat] resync chat:', err));
    };
  }, [chatId, setMessages]);

  useEffect(() => {
    if (!chatId) return;
    setIsLoading(true);
    getChatMessages(chatId)
      .then(setMessages)
      .catch((err) => setError(err.message || 'Error al cargar mensajes'))
      .finally(() => setIsLoading(false));
  }, [chatId, setMessages]);

  useEffect(() => {
    if (!chatId) return;
    getChat(chatId)
      .then(setChatInfo)
      .catch((err) => console.error('[Chat] getChat:', err));
  }, [chatId]);

  // GET /chats/:id no trae pedido.canceladoPor: si la propuesta quedó cerrada
  // por una cancelación, se lee del pedido para decir si fue el cliente o una baja.
  const [canceladoPorPedido, setCanceladoPorPedido] = useState<CanceladoPor | null>(null);
  const pedidoIdChat = chatInfo?.pedido?.id;
  const necesitaCanceladoPor =
    !!chatInfo?.propuesta &&
    esCerradaPorCancelacion(chatInfo.propuesta) &&
    chatInfo.pedido?.canceladoPor === undefined;
  useEffect(() => {
    if (!pedidoIdChat || !necesitaCanceladoPor) return;
    getOrder(pedidoIdChat)
      .then((o) => setCanceladoPorPedido(o.canceladoPor ?? null))
      .catch((err) => console.error('[Chat] getOrder:', err));
  }, [pedidoIdChat, necesitaCanceladoPor]);

  const reloadChat = useCallback(() => {
    if (!chatId) return;
    getChat(chatId)
      .then(setChatInfo)
      .catch((err) => console.error('[Chat] reloadChat:', err));
  }, [chatId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  // La otra persona del chat: la del chat si vino, si no el remitente de algún
  // mensaje suyo. Solo el especialista trae oficios.
  const otraPersona = useMemo<(PersonaResumen & { oficios?: Category[] }) | null>(() => {
    const persona = user?.rol === Role.ESPECIALISTA ? chatInfo?.pedido?.cliente : chatInfo?.especialista;
    if (persona) return persona;
    return messages.find((m) => m.remitenteId !== user?.id)?.remitente ?? null;
  }, [chatInfo, messages, user?.id, user?.rol]);
  const interlocutor = otraPersona ? `${otraPersona.nombre} ${otraPersona.apellido}`.trim() : null;
  const interlocutorInactivo = estaInactivo(otraPersona);
  const oficiosInterlocutor = user?.rol === Role.CLIENTE ? otraPersona?.oficios ?? [] : [];

  useEffect(() => {
    if (!toastError) return;
    const t = setTimeout(() => setToastError(null), 4000);
    return () => clearTimeout(t);
  }, [toastError]);

  const tituloPedido = chatInfo?.pedido?.titulo ?? tituloFromState;
  const proposal = chatInfo?.propuesta ?? null;
  const resena = chatInfo?.resena ?? null;
  const hasProposal = proposal !== null;
  const orderEstado = chatInfo?.pedido?.estado;
  const cerradaPorCancelacion = !!proposal && esCerradaPorCancelacion(proposal);
  const canceladoPor = chatInfo?.pedido?.canceladoPor ?? canceladoPorPedido;
  // Manda el cerrado del backend (la misma regla que frena send_message). Sin
  // el campo (respuesta vieja), la regla de antes con los estados.
  const isClosed =
    chatInfo?.cerrado !== undefined
      ? chatInfo.cerrado
      : proposal?.estado === ProposalStatus.RECHAZADA ||
        proposal?.estado === ProposalStatus.RETIRADA ||
        proposal?.estado === ProposalStatus.CANCELADA ||
        orderEstado === OrderStatus.CANCELADO ||
        orderEstado === OrderStatus.FINALIZADO ||
        localFinalizado;

  const especialistaId = chatInfo?.especialistaId;
  const especialistaProfileLink =
    user?.rol === Role.CLIENTE && especialistaId
      ? `/especialistas/${especialistaId}`
      : null;

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    sendMessage(trimmed);
    setInput('');
    inputRef.current?.focus();
  };

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setInput(e.target.value);
      if (typingDebounceRef.current) clearTimeout(typingDebounceRef.current);
      typingDebounceRef.current = setTimeout(emitTyping, 300);
    },
    [emitTyping],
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
      <div className="py-20 text-center space-y-4">
        <h2 className="text-xl font-bold text-error-texto">{error}</h2>
        <Button onClick={() => navigate(-1)}>Volver</Button>
      </div>
    );
  }

  return (
    // Alto = viewport - Navbar (4rem). Debajo de md también se resta la TabBar
    // fija (h-20 = 5rem), que si no tapa el input; Layout ya deja ese pb-20 en
    // <main>, así que Navbar + chat + pb-20 suman 100dvh y no queda scroll.
    // En md y arriba se resta además el md:pt-4 (1rem) de <main>.
    <div className="flex flex-col h-[calc(100dvh-9rem)] md:h-[calc(100dvh-5rem)]">
      {/* Header */}
      <div className="flex items-center gap-2 px-4 py-3 border-b border-borde-suave bg-superficie flex-shrink-0">
        <button
          onClick={() => navigate(-1)}
          className="p-1 -ml-1 text-icono-secundario hover:text-icono-activo"
          aria-label="Volver"
        >
          <ChevronLeft size={24} />
        </button>
        {otraPersona && (
          <Avatar
            nombre={otraPersona.nombre}
            apellido={otraPersona.apellido}
            src={otraPersona.fotoUrl ?? undefined}
            size="sm"
          />
        )}
        <div className="flex-1 min-w-0">
          {especialistaProfileLink ? (
            <Link
              to={especialistaProfileLink}
              className="font-bold text-base leading-tight truncate hover:text-primario hover:underline transition-colors block"
            >
              {interlocutor ?? tituloPedido ?? 'Chat'}
            </Link>
          ) : (
            <h1 className="font-bold text-base leading-tight truncate">
              {interlocutor ?? tituloPedido ?? 'Chat'}
            </h1>
          )}
          {tituloPedido && (
            <p className="text-xs text-texto-tenue truncate">{tituloPedido}</p>
          )}
          {interlocutorInactivo && <CuentaDesactivadaBadge className="mt-0.5" />}
          {/* Oficios del especialista: solo en desktop, en 375 px no entran en el header. */}
          {oficiosInterlocutor.length > 0 && (
            <div className="hidden md:block mt-1">
              <OficioChips oficios={oficiosInterlocutor} />
            </div>
          )}
        </div>
        {/* Propuesta button — mobile only, visible when proposal is loaded */}
        {hasProposal && (
          <button
            onClick={() => setMobileProposalOpen(true)}
            className="md:hidden flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-primario-suave text-primario text-xs font-semibold flex-shrink-0"
          >
            <FileText size={14} />
            Propuesta
          </button>
        )}
        {/* En mobile solo el ícono: con el avatar, el texto le quitaba lugar al nombre. */}
        <span
          className="flex items-center gap-1 text-xs flex-shrink-0"
          title={connected ? 'Conectado' : 'Reconectando...'}
          aria-label={connected ? 'Conectado' : 'Reconectando...'}
        >
          {connected ? (
            <Wifi size={14} className="text-primario-medio" />
          ) : (
            <WifiOff size={14} className="text-icono" />
          )}
          <span className={cn('hidden sm:inline', connected ? 'text-primario-medio' : 'text-texto-tenue')}>
            {connected ? 'Conectado' : 'Reconectando...'}
          </span>
        </span>
        {/* Flag — always visible; desktop users without sidebar can still report */}
        <button
          onClick={() => setReportOpen(true)}
          className="p-1.5 text-icono hover:text-error transition-colors flex-shrink-0"
          title="Reportar conversación"
        >
          <Flag size={18} />
        </button>
      </div>

      {/* Body: sidebar + chat */}
      <div className="flex flex-1 min-h-0">
        {/* Sidebar — desktop only, shown when proposal is ready */}
        {hasProposal && (
          <aside className="hidden md:flex flex-col w-[300px] min-w-[300px] border-r border-borde bg-superficie overflow-y-auto">
            <div className="p-4 border-b border-borde-suave">
              <h2 className="text-sm font-bold text-texto-cuerpo">
                {localFinalizado || orderEstado === OrderStatus.FINALIZADO
                  ? 'Pedido finalizado'
                  : orderEstado === OrderStatus.CANCELADO
                  ? canceladoPor === 'ADMIN'
                    ? 'Pedido dado de baja'
                    : 'Pedido cancelado'
                  : proposal && esAbandonada(proposal)
                  ? user?.rol === Role.ESPECIALISTA
                    ? 'Te retiraste del trabajo'
                    : 'El especialista se retiró'
                  : 'Propuesta activa'}
              </h2>
            </div>
            <div className="flex-1 p-4">
              <ProposalPanelContent
                proposal={proposal}
                pedido={chatInfo?.pedido}
                userRole={user?.rol}
                contraparteInactiva={interlocutorInactivo}
                canceladoPor={canceladoPor}
                onUpdated={reloadChat}
                onRecargar={reloadChat}
                onFinalizado={() => setLocalFinalizado(true)}
              />
            </div>
            <div className="p-4 border-t border-borde-suave">
              <button
                onClick={() => setReportOpen(true)}
                className="flex w-full items-center gap-2 text-sm text-texto-tenue hover:text-error-texto transition-colors"
              >
                <Flag size={15} />
                Reportar conversación
              </button>
            </div>
          </aside>
        )}

        {/* Chat column */}
        <div className="flex-1 flex flex-col min-w-0">
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-superficie-hundida shadow-inner">
            {messages.length === 0 && !isLoading && (
              <p className="text-center text-texto-tenue text-sm mt-10">
                No hay mensajes aún. ¡Empezá la conversación!
              </p>
            )}

            {messages.map((msg) => {
              const isOwn = msg.remitenteId === user?.id;
              const text = msg.contenido || msg.content || '';
              const senderName = msg.remitente
                ? `${msg.remitente.nombre} ${msg.remitente.apellido}`.trim()
                : isOwn
                ? 'Vos'
                : 'Usuario';

              return (
                <div key={msg.id} className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}>
                  {!isOwn && (
                    <span className="text-xs text-texto-secundario mb-1 ml-1 font-medium">{senderName}</span>
                  )}
                  <div
                    className={`max-w-[78%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed break-words ${
                      isOwn
                        ? 'bg-primario text-texto-invertido rounded-br-sm'
                        : 'bg-superficie border border-borde text-texto rounded-bl-sm shadow-sm'
                    } ${msg.id.startsWith('temp-') ? 'opacity-70' : ''}`}
                  >
                    {text}
                  </div>
                  <span className="text-[10px] text-texto-tenue mt-1 mx-1">
                    {formatDateTime(msg.createdAt)}
                  </span>
                </div>
              );
            })}

            {isTyping && (
              <div className="flex items-start">
                <div className="bg-superficie border border-borde rounded-2xl rounded-bl-sm px-4 py-3 shadow-sm">
                  <div className="flex gap-1 items-center h-4">
                    <span className="w-2 h-2 bg-icono rounded-full animate-bounce [animation-delay:0ms]" />
                    <span className="w-2 h-2 bg-icono rounded-full animate-bounce [animation-delay:150ms]" />
                    <span className="w-2 h-2 bg-icono rounded-full animate-bounce [animation-delay:300ms]" />
                  </div>
                </div>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* Reseña desde el chat: solo cuando el trabajo terminó (resena no null). */}
          {resena && (resena.disponible && resenaHechaId !== resena.propuestaId ? (
            <div className="px-4 py-3 bg-alerta-suave border-t border-alerta-borde flex items-center justify-between gap-3 flex-shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Star size={18} className="text-estrella-borde fill-estrella flex-shrink-0" aria-hidden="true" />
                <p className="text-sm text-alerta-oscuro min-w-0">
                  <span className="font-semibold">El trabajo terminó.</span>{' '}
                  <span className="hidden sm:inline">Contá cómo te fue.</span>
                </p>
              </div>
              <Button size="sm" className="flex-shrink-0" onClick={() => setResenaOpen(true)}>
                Dejar reseña
              </Button>
            </div>
          ) : (
            <div className="px-4 py-2 bg-superficie border-t border-borde-suave flex items-center gap-2 text-sm text-primario flex-shrink-0">
              <CheckCircle size={16} className="flex-shrink-0" aria-hidden="true" />
              Ya dejaste tu reseña
            </div>
          ))}

          {toastError && (
            <div className="px-4 py-2.5 bg-error-suave border-t border-error-tenue flex items-center justify-between gap-3 flex-shrink-0">
              <p className="text-sm text-error-fuerte">{toastError}</p>
              <button onClick={() => setToastError(null)} className="text-error hover:text-error-oscuro flex-shrink-0" aria-label="Cerrar aviso">
                <X size={16} />
              </button>
            </div>
          )}

          {isClosed ? (
            <div className="flex items-center gap-3 px-4 py-4 border-t border-borde-suave bg-superficie-suave flex-shrink-0">
              <Lock size={15} className="text-icono flex-shrink-0" />
              <p className="text-sm text-texto-secundario">
                {cerradaPorCancelacion
                  ? textoChatCerradoPorCancelacion(user?.rol, canceladoPor)
                  : getClosedBannerText(proposal?.estado, orderEstado, user?.rol, !!proposal && esAbandonada(proposal))}
              </p>
            </div>
          ) : (
            <form
              onSubmit={handleSend}
              className="flex items-center gap-2 px-4 py-3 border-t border-borde-suave bg-superficie flex-shrink-0"
            >
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={handleInputChange}
                placeholder="Escribí un mensaje..."
                className="flex-1 px-4 py-2.5 rounded-full border border-borde-fuerte focus:outline-none focus:ring-2 focus:ring-foco focus:border-transparent text-sm"
              />
              <button
                type="submit"
                disabled={!input.trim() || !connected}
                className="w-11 h-11 rounded-full bg-primario text-texto-invertido flex items-center justify-center disabled:opacity-40 hover:bg-primario-hover transition-colors flex-shrink-0"
                aria-label="Enviar mensaje"
              >
                <Send size={18} />
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Mobile proposal drawer */}
      {mobileProposalOpen && proposal && (
        <Portal>
        <div className="fixed inset-0 z-[100] md:hidden flex flex-col justify-end">
          <div
            className="absolute inset-0 bg-velo/40"
            onClick={() => setMobileProposalOpen(false)}
          />
          <div className="relative bg-superficie rounded-t-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between px-4 pt-4 pb-3 border-b border-borde-suave">
              <h2 className="text-sm font-bold text-texto">Propuesta activa</h2>
              <button
                onClick={() => setMobileProposalOpen(false)}
                className="p-1 text-icono hover:text-icono-fuerte"
                aria-label="Cerrar"
              >
                <X size={20} />
              </button>
            </div>
            <div className="p-4 space-y-4">
              <ProposalPanelContent
                proposal={proposal}
                pedido={chatInfo?.pedido}
                userRole={user?.rol}
                contraparteInactiva={interlocutorInactivo}
                canceladoPor={canceladoPor}
                onUpdated={() => {
                  reloadChat();
                  setMobileProposalOpen(false);
                }}
                onRecargar={reloadChat}
                onFinalizado={() => setLocalFinalizado(true)}
              />
              <div className="pt-3 border-t border-borde-suave">
                <button
                  onClick={() => {
                    setMobileProposalOpen(false);
                    setReportOpen(true);
                  }}
                  className="flex items-center gap-2 text-sm text-texto-tenue hover:text-error-texto transition-colors"
                >
                  <Flag size={15} />
                  Reportar conversación
                </button>
              </div>
            </div>
          </div>
        </div>
        </Portal>
      )}

      {reportOpen && chatId && (
        <ReportModal chatId={chatId} onClose={() => setReportOpen(false)} />
      )}

      {resenaOpen && resena && (
        <ResenaModal
          propuestaId={resena.propuestaId}
          desenlace={resena.desenlace}
          nombreContraparte={interlocutor}
          onClose={() => setResenaOpen(false)}
          onCreada={() => {
            setResenaOpen(false);
            setResenaHechaId(resena.propuestaId);
            setResenaEnviada(true);
            reloadChat();
          }}
          onDuplicada={() => {
            setResenaOpen(false);
            setResenaHechaId(resena.propuestaId);
            reloadChat();
          }}
          onNoDisponible={() => {
            setResenaOpen(false);
            setChatInfo((prev) => (prev ? { ...prev, resena: null } : prev));
            reloadChat();
          }}
        />
      )}

      {resenaEnviada && (
        <SuccessModal
          title="¡Gracias por tu reseña!"
          onClose={() => setResenaEnviada(false)}
        />
      )}
    </div>
  );
}

// La propuesta estaba PENDIENTE cuando el pedido se canceló o se dio de baja.
function textoChatCerradoPorCancelacion(userRole?: Role, canceladoPor?: CanceladoPor | null): string {
  if (userRole === Role.ESPECIALISTA) {
    return `${textoCierrePorCancelacion(canceladoPor)}: la conversación quedó cerrada y tu propuesta no te consume cupo.`;
  }
  return canceladoPor === 'ADMIN'
    ? 'Un administrador dio de baja este pedido: la conversación quedó cerrada.'
    : 'Cancelaste este pedido: la conversación quedó cerrada.';
}

function getClosedBannerText(
  proposalEstado?: ProposalStatus,
  orderEstado?: string,
  userRole?: Role,
  abandonada = false,
): string {
  if (orderEstado === OrderStatus.FINALIZADO) {
    return '¡Trabajo finalizado! El pedido fue completado y calificado exitosamente.';
  }
  if (orderEstado === OrderStatus.CANCELADO) {
    return userRole === Role.CLIENTE
      ? 'Cancelaste el trabajo — el pedido fue cerrado definitivamente.'
      : 'El cliente canceló el trabajo — el pedido fue cerrado.';
  }
  if (abandonada) {
    return userRole === Role.ESPECIALISTA
      ? 'Te retiraste de este trabajo — la conversación quedó cerrada.'
      : 'El especialista se retiró del trabajo — la conversación quedó cerrada.';
  }
  if (proposalEstado === ProposalStatus.RETIRADA) {
    return userRole === Role.ESPECIALISTA
      ? 'Retiraste esta propuesta — la conversación fue cerrada.'
      : 'El especialista retiró su propuesta — la conversación fue cerrada.';
  }
  return userRole === Role.ESPECIALISTA
    ? 'Esta conversación fue cerrada — el pedido fue asignado a otro especialista.'
    : 'Esta conversación está cerrada — la propuesta fue rechazada.';
}

// ─── Contenido del panel de propuesta (sidebar + drawer comparten este componente) ──

// Badge del estado en el panel; la PENDIENTE no lleva.
function panelBadge(proposal: ChatProposal, userRole?: Role, pedidoEstado?: string, canceladoPor?: CanceladoPor | null) {
  if (proposal.estado === ProposalStatus.PENDIENTE) return null;
  return estadoVisible(proposal, userRole === Role.ESPECIALISTA ? 'especialista' : 'cliente', pedidoEstado, canceladoPor);
}

type ProposalAction = 'accept' | 'reject' | 'withdraw';

const CONFIRM_TEXT: Record<ProposalAction, { title: string; description?: string; danger?: boolean; aceptar?: boolean; confirmLabel: string }> = {
  accept: {
    title: '¿Aceptar esta oferta?',
    description: 'El pedido pasará a estado "En progreso" y se cerrará para los demás especialistas.',
    aceptar: true,
    confirmLabel: 'Aceptar oferta',
  },
  reject: {
    title: '¿Rechazar esta oferta?',
    description: 'El especialista será notificado del rechazo.',
    danger: true,
    confirmLabel: 'Rechazar oferta',
  },
  withdraw: {
    title: '¿Estás seguro?',
    description: 'Esta acción no se puede deshacer.',
    danger: true,
    confirmLabel: 'Retirar propuesta',
  },
};

function ProposalPanelContent({
  proposal,
  pedido,
  userRole,
  contraparteInactiva = false,
  canceladoPor,
  onUpdated,
  onRecargar,
  onFinalizado,
}: {
  proposal: ChatProposal;
  pedido?: { id: string; titulo?: string; estado?: string };
  userRole?: Role;
  // La otra persona del chat tiene la cuenta desactivada.
  contraparteInactiva?: boolean;
  canceladoPor?: CanceladoPor | null;
  onUpdated: () => void;
  // Relee el chat sin cerrar el panel (tras un error que cambió el estado).
  onRecargar: () => void;
  onFinalizado?: () => void;
}) {
  const [confirmAction, setConfirmAction] = useState<ProposalAction | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState('');
  // El especialista editó la propuesta después de que el cliente la vio.
  const [avisoActualizada, setAvisoActualizada] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelMotivo, setCancelMotivo] = useState('');
  const [cancelSuccess, setCancelSuccess] = useState<{ title: string; description: string } | null>(null);
  const [localCancelled, setLocalCancelled] = useState(false);
  const [localFinalizado, setLocalFinalizadoPanel] = useState(false);
  const [finalizarOpen, setFinalizarOpen] = useState(false);
  const [finalizarSuccess, setFinalizarSuccess] = useState(false);

  const isPendiente = proposal.estado === ProposalStatus.PENDIENTE;
  const isCliente = userRole === Role.CLIENTE;
  const isEspecialista = userRole === Role.ESPECIALISTA;
  // El trabajo en curso es el de la propuesta aceptada: en los chats de los demás
  // especialistas del pedido no van "Finalizar trabajo" ni "Cancelar trabajo".
  const esTrabajoEnCurso =
    pedido?.estado === OrderStatus.EN_PROGRESO && proposal.estado === ProposalStatus.ACEPTADA;
  const badge = panelBadge(proposal, userRole, pedido?.estado, canceladoPor);
  const cerradaPorCancelacion = esCerradaPorCancelacion(proposal);

  const runAction = async () => {
    if (!confirmAction) return;
    setActionError('');
    setAvisoActualizada('');
    setIsSubmitting(true);
    try {
      if (confirmAction === 'accept') {
        // La misma versión que muestran el panel y la confirmación.
        await acceptProposal(proposal.id, proposal.version);
        setSuccessMessage('Oferta aceptada');
      } else if (confirmAction === 'reject') {
        await updateProposalStatus(proposal.id, ProposalStatus.RECHAZADA);
        setSuccessMessage('Oferta rechazada');
      } else {
        await updateProposalStatus(proposal.id, ProposalStatus.RETIRADA);
        setSuccessMessage('Propuesta retirada');
      }
      setConfirmAction(null);
    } catch (err: any) {
      const actualizada = propuestaActualizada(err);
      if (actualizada) {
        setAvisoActualizada(textoPropuestaActualizada(actualizada));
        setConfirmAction(null);
        onRecargar();
        return;
      }
      setActionError(err.message || 'No se pudo completar la acción');
      // 409: otra aceptación ganó, la propuesta ya fue procesada o el
      // especialista fue desactivado (ESPECIALISTA_INACTIVO). 400: ya no está
      // pendiente. Se cierra la confirmación y se relee el chat; el mensaje
      // del backend queda arriba del panel.
      if (isApiError(err) && (err.status === 409 || err.status === 400)) {
        setConfirmAction(null);
        onRecargar();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelWork = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pedido?.id || !cancelMotivo.trim()) return;
    setActionError('');
    setIsSubmitting(true);
    try {
      await cancelOrder(pedido.id, cancelMotivo.trim());
      setLocalCancelled(true);
      setCancelOpen(false);
      setCancelMotivo('');
      setCancelSuccess({
        title: 'Trabajo cancelado',
        description: isCliente
          ? 'El pedido fue cerrado definitivamente.'
          : 'Tu propuesta fue retirada y el pedido volvió a estar disponible para otros especialistas.',
      });
    } catch (err: any) {
      setActionError(err.message || 'No se pudo cancelar el trabajo');
      // 409 "El pedido ya no está en progreso": se cierra el modal y se relee el
      // chat; el mensaje queda arriba del panel.
      if (isApiError(err) && err.status === 409) {
        setCancelOpen(false);
        setCancelMotivo('');
        onRecargar();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Banner rojo "cancelado por el cliente": solo si lo canceló el cliente. Cuando
  // el especialista se retira, el pedido vuelve a ABIERTO y la propuesta queda
  // abandonada (eso lo dice el badge), no cancelada por el cliente.
  // Una propuesta que estaba PENDIENTE cuando se canceló el pedido no tuvo
  // trabajo: lleva su propio aviso gris, no el banner rojo.
  const orderCancelled =
    !cerradaPorCancelacion &&
    ((localCancelled && isCliente) ||
      pedido?.estado === OrderStatus.CANCELADO ||
      esCanceladaPorCliente(proposal, pedido?.estado));
  const orderFinalizado = localFinalizado || pedido?.estado === OrderStatus.FINALIZADO;

  return (
    <div className="space-y-4">
      {orderFinalizado && (
        <div className="rounded-xl bg-primario-medio px-4 py-3 text-center">
          <p className="text-texto-invertido font-bold text-xs">
            Trabajo finalizado y calificado
          </p>
        </div>
      )}

      {cerradaPorCancelacion &&
        (isEspecialista ? (
          <AvisoCierrePorCancelacion canceladoPor={canceladoPor} />
        ) : (
          <div role="status" className="rounded-xl bg-superficie-hundida border border-borde px-3 py-2.5 text-sm font-semibold text-texto-oscuro">
            {canceladoPor === 'ADMIN' ? 'Pedido dado de baja por un administrador' : 'Cancelaste este pedido'}
          </div>
        ))}

      {orderCancelled && (
        <div className="rounded-xl bg-error px-4 py-3 text-center">
          <p className="text-texto-invertido font-bold text-xs">
            Trabajo cancelado por el cliente
          </p>
        </div>
      )}

      {avisoActualizada && isPendiente && (
        <div role="alert" className="rounded-lg bg-alerta-suave px-3 py-2.5 text-sm text-alerta-oscuro border border-alerta-borde">
          {avisoActualizada}
        </div>
      )}

      {actionError && (
        <div className="rounded-lg bg-error-suave px-3 py-2 text-xs text-error-fuerte border border-error-borde">
          {actionError}
        </div>
      )}

      <div className="flex items-start justify-between gap-2">
        <span className="text-2xl font-bold text-texto">
          {formatCurrency(proposal.precioOferta)}
        </span>
        <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
          {proposal.version != null && (
            <span className="text-xs font-semibold text-primario-medio bg-primario-suave px-2.5 py-1 rounded-full">
              v{proposal.version}
            </span>
          )}
          {badge && (
            <span className={cn('text-xs font-semibold px-2.5 py-1 rounded-full', badge.className)}>
              {badge.label}
            </span>
          )}
        </div>
      </div>

      <p className="text-sm text-texto-cuerpo italic bg-superficie-suave rounded-xl px-4 py-3 border border-borde-suave leading-relaxed">
        "{proposal.descripcion}"
      </p>

      {isPendiente && isCliente && contraparteInactiva && (
        <CuentaDesactivadaAviso>
          La cuenta de este especialista está desactivada: no se puede aceptar su propuesta.
        </CuentaDesactivadaAviso>
      )}

      {isPendiente && isCliente && (
        <div className="flex flex-col gap-2">
          <Button
            variant="aceptar"
            className="w-full"
            leftIcon={<Check size={18} aria-hidden="true" />}
            onClick={() => setConfirmAction('accept')}
            disabled={contraparteInactiva}
          >
            Aceptar oferta
          </Button>
          <Button
            variant="rechazar"
            className="w-full"
            onClick={() => setConfirmAction('reject')}
          >
            Rechazar oferta
          </Button>
        </div>
      )}

      {isPendiente && isEspecialista && (
        <Button
          variant="outline"
          className="w-full"
          onClick={() => setConfirmAction('withdraw')}
        >
          Retirar propuesta
        </Button>
      )}

      {esTrabajoEnCurso && isCliente && (
        <Button
          className="w-full"
          onClick={() => setFinalizarOpen(true)}
        >
          Finalizar trabajo
        </Button>
      )}

      {esTrabajoEnCurso && (
        <Button
          variant="danger"
          className="w-full mt-1"
          onClick={() => { setCancelOpen(true); setActionError(''); }}
        >
          Cancelar trabajo
        </Button>
      )}

      {cancelOpen && (
        <FormModal title="Cancelar trabajo" onClose={() => { setCancelOpen(false); setCancelMotivo(''); setActionError(''); }}>
          <form onSubmit={handleCancelWork} className="space-y-4">
            {actionError && (
              <div className="rounded-lg bg-error-suave px-4 py-3 text-sm text-error-fuerte border border-error-borde">
                {actionError}
              </div>
            )}
            <p className="text-sm text-texto-medio">
              {isCliente
                ? 'El pedido quedará cerrado definitivamente y no podrá reabrirse.'
                : 'Tu propuesta quedará retirada y el pedido volverá a estar disponible para otros especialistas.'}
            </p>
            <div>
              <label className="block text-sm font-medium text-texto-cuerpo mb-1">
                Motivo de cancelación
              </label>
              <textarea
                required
                value={cancelMotivo}
                onChange={(e) => setCancelMotivo(e.target.value)}
                placeholder="Explicá brevemente por qué cancelás..."
                className="w-full px-4 py-3 rounded-xl border border-borde-fuerte focus:ring-2 focus:ring-foco focus:border-transparent min-h-[100px] text-sm"
              />
            </div>
            <div className="flex gap-3 pt-1">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                disabled={isSubmitting}
                onClick={() => { setCancelOpen(false); setCancelMotivo(''); setActionError(''); }}
              >
                Volver
              </Button>
              <Button
                type="submit"
                variant="danger"
                className="flex-1"
                isLoading={isSubmitting}
                disabled={!cancelMotivo.trim()}
              >
                Confirmar cancelación
              </Button>
            </div>
          </form>
        </FormModal>
      )}

      {cancelSuccess && (
        <SuccessModal
          title={cancelSuccess.title}
          description={cancelSuccess.description}
          onClose={() => {
            setCancelSuccess(null);
            onUpdated();
          }}
        />
      )}

      {finalizarOpen && pedido?.id && (
        <FinalizarModal
          orderId={pedido.id}
          onClose={() => setFinalizarOpen(false)}
          onConflicto={onRecargar}
          onSuccess={() => {
            setFinalizarOpen(false);
            setFinalizarSuccess(true);
            setLocalFinalizadoPanel(true);
            onFinalizado?.();
          }}
        />
      )}

      {finalizarSuccess && (
        <SuccessModal
          title="¡Trabajo finalizado!"
          description="El pedido fue calificado exitosamente."
          onClose={() => {
            setFinalizarSuccess(false);
            onUpdated();
          }}
        />
      )}

      {confirmAction && (
        <ConfirmModal
          title={CONFIRM_TEXT[confirmAction].title}
          description={
            confirmAction === 'accept'
              ? `Vas a aceptar ${proposal.version != null ? `la versión ${proposal.version} por ` : ''}${formatCurrency(proposal.precioOferta)}. ${CONFIRM_TEXT.accept.description}`
              : CONFIRM_TEXT[confirmAction].description
          }
          confirmLabel={CONFIRM_TEXT[confirmAction].confirmLabel}
          danger={CONFIRM_TEXT[confirmAction].danger}
          aceptar={CONFIRM_TEXT[confirmAction].aceptar}
          isSubmitting={isSubmitting}
          onConfirm={runAction}
          onCancel={() => setConfirmAction(null)}
        />
      )}

      {successMessage && (
        <SuccessModal
          title={successMessage}
          onClose={() => {
            setSuccessMessage(null);
            onUpdated();
          }}
        />
      )}
    </div>
  );
}

// ─── Reportar conversación ────────────────────────────────────────────────────

function ReportModal({ chatId, onClose }: { chatId: string; onClose: () => void }) {
  const [motivo, setMotivo] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!motivo.trim()) return;
    setError('');
    setIsSubmitting(true);
    try {
      await createReport(chatId, motivo.trim());
      setSuccess(true);
    } catch (err: any) {
      setError(err.message || 'No se pudo enviar el reporte');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (success) {
    return (
      <SuccessModal
        title="Reporte enviado"
        description="El equipo de Mi&nbsp;Chamba revisará la conversación."
        onClose={onClose}
      />
    );
  }

  return (
    <FormModal title="Reportar conversación" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-lg bg-error-suave px-4 py-3 text-sm text-error-fuerte border border-error-borde">
            {error}
          </div>
        )}
        <div>
          <label className="block text-sm font-medium text-texto-cuerpo mb-1">
            Motivo del reporte
          </label>
          <textarea
            required
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Describí lo ocurrido en esta conversación..."
            className="w-full px-4 py-3 rounded-xl border border-borde-fuerte focus:ring-2 focus:ring-foco focus:border-transparent min-h-[120px]"
          />
        </div>
        <div className="flex gap-3 pt-1">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="danger"
            className="flex-1"
            isLoading={isSubmitting}
            disabled={!motivo.trim()}
          >
            Enviar reporte
          </Button>
        </div>
      </form>
    </FormModal>
  );
}

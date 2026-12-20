import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import {
  getOrder,
  getMe,
  createProposal,
  acceptProposal,
  getChatByOrder,
  createChat,
  updateProposal,
  updateProposalStatus,
  reactivarPropuesta,
  crearSolicitud,
  cancelarSolicitud,
  isApiError,
  propuestaActualizada,
  type OrderDetalle,
  type Solicitud,
} from '@/lib/api';
import { FinalizarModal } from '@/components/ui/FinalizarModal';
import { FormModal, Portal } from '@/components/ui/Modal';
import { CupoPropuestas, cupoAgotado } from '@/components/ui/CupoPropuestas';
import { useCupo } from '@/hooks/useCupo';
import { PedirPremium } from '@/components/ui/PedirPremium';
import { GaleriaFotos } from '@/components/pedido/FotosPedido';
import { useCategorias } from '@/hooks/useCategorias';
import { useAuthStore } from '@/store/authStore';
import {
  OrderStatus,
  ProposalStatus,
  Role,
  Proposal,
  ProposalVersionEntry,
  Chat,
  Category,
  estaInactivo,
  type CanceladoPor,
} from '@/types';
import { CuentaDesactivadaAviso, CuentaDesactivadaBadge } from '@/components/ui/CuentaDesactivada';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { getCategoryIcon } from '@/components/ui/CategoryIcon';
import { formatCurrency, formatDate, formatDateTime, cn } from '@/utils';
import {
  ChevronLeft,
  ChevronDown,
  MapPin,
  Calendar,
  Tag,
  MessageCircle,
  X,
  CheckCircle,
  AlertTriangle,
  Lock,
  Clock,
  ArrowRight,
  Shuffle,
  Pencil,
  Ban,
  Check,
} from 'lucide-react';
import {
  CancelarPedidoModal,
  EditarBloqueadoModal,
  EditarPedidoModal,
  ElegirOtraModal,
  PedidoCanceladoAviso,
} from '@/components/pedido/GestionPedido';
import { Avatar } from '@/components/ui/Avatar';
import { OficioChips } from '@/components/ui/CategoryMultiSelect';
import { esAbandonada, esCanceladaPorCliente, esCerradaPorCancelacion, estadoVisible, textoPropuestaActualizada } from '@/lib/propuestas';
import { AvisoAlerta, AvisoCierrePorCancelacion, AvisoTrabajoCancelado } from '@/components/ui/AvisoCierrePorCancelacion';
import { EstimacionRango } from '@/components/pedido/EstimacionPrecio';
import { RatingStars } from '@/components/ui/Resenas';
import { ClienteReputacion } from '@/components/ui/CalificacionesClienteModal';
import { ActividadLista } from '@/components/admin/ActividadLista';

type OrderWithProposals = OrderDetalle;

export function OrderDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuthStore();

  const isEspecialista = user?.rol === Role.ESPECIALISTA;
  // Viene en el state del link cuando se entra desde el feed.
  const puedeProponerFeed = (location.state as { puedeProponer?: boolean } | null)?.puedeProponer;

  const [order, setOrder] = useState<OrderWithProposals | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [noEsTuyo, setNoEsTuyo] = useState(false);
  // Oficios del especialista (GET /usuarios/me). undefined mientras carga o si falla.
  const [misOficios, setMisOficios] = useState<Category[] | undefined>();
  // El backend respondió 403 OFICIO_NO_CORRESPONDE al proponer.
  const [rechazoOficio, setRechazoOficio] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  // Cupo del plan gratuito para el botón de la página (el modal tiene el suyo).
  const {
    plan: planPagina,
    cupo: cupoPagina,
    solicitudPlan: solicitudPagina,
    setSolicitudPlan: setSolicitudPagina,
    refresh: refreshCupoPagina,
  } = useCupo(isEspecialista);
  const sinCupoPagina = cupoAgotado(planPagina, cupoPagina);
  const [chats, setChats] = useState<Chat[]>([]);
  const [miPropuesta, setMiPropuesta] = useState<Proposal | null>(null);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editSuccess, setEditSuccess] = useState(false);
  const [chatError, setChatError] = useState('');
  const [withdrawConfirmOpen, setWithdrawConfirmOpen] = useState(false);
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const [withdrawError, setWithdrawError] = useState('');
  const [isReactivating, setIsReactivating] = useState(false);
  const [reactivateError, setReactivateError] = useState('');
  const [finalizarOpen, setFinalizarOpen] = useState(false);
  // CLIENTE dueño, EN_PROGRESO: desistir de la propuesta aceptada.
  const [elegirOtraOpen, setElegirOtraOpen] = useState(false);
  const [cambioRubroOpen, setCambioRubroOpen] = useState(false);
  const [cancelandoSolicitud, setCancelandoSolicitud] = useState(false);
  const [solicitudError, setSolicitudError] = useState('');
  // CLIENTE dueño: editar y cancelar un pedido ABIERTO.
  const [editarOpen, setEditarOpen] = useState(false);
  const [editarBloqueadoOpen, setEditarBloqueadoOpen] = useState(false);
  const [cancelarOpen, setCancelarOpen] = useState<{ publicarOtro: boolean } | null>(null);
  // Mensaje del backend tras un 409 o confirmación de un cambio.
  const [avisoPedido, setAvisoPedido] = useState('');
  const [avisoOk, setAvisoOk] = useState(false);

  const setSolicitudPendiente = (s: Solicitud | null) =>
    setOrder((prev) => (prev ? { ...prev, solicitudPendiente: s } : prev));

  // Relee el pedido (p. ej. tras un 409: la solicitud ya no está como se creía).
  const recargarPedido = () => {
    if (!id) return;
    getOrder(id)
      .then(setOrder)
      .catch((err) => console.error('[OrderDetail] getOrder:', err));
  };

  const handleCancelarSolicitud = async () => {
    const s = order?.solicitudPendiente;
    if (!s) return;
    setCancelandoSolicitud(true);
    setSolicitudError('');
    try {
      await cancelarSolicitud(s.id);
      setSolicitudPendiente(null);
    } catch (err) {
      setSolicitudError((err as Error).message || 'No se pudo cancelar la solicitud');
      if (isApiError(err) && err.status === 409) recargarPedido();
    } finally {
      setCancelandoSolicitud(false);
    }
  };

  const handleFinalizarSuccess = () => {
    setFinalizarOpen(false);
    setOrder((prev) => prev ? { ...prev, estado: OrderStatus.FINALIZADO } : prev);
  };

  useEffect(() => {
    if (!id) return;
    setIsLoading(true);
    setNoEsTuyo(false);
    getOrder(id)
      .then((data) => setOrder(data))
      .catch((err) => {
        // Un CLIENTE que abre un pedido de otro cliente recibe 403.
        if (isApiError(err) && err.status === 403 && user?.rol === Role.CLIENTE) {
          setNoEsTuyo(true);
          return;
        }
        setError(err.message || 'Error al cargar el pedido');
      })
      .finally(() => setIsLoading(false));
  }, [id, user?.rol]);

  useEffect(() => {
    if (!isEspecialista) return;
    getMe()
      .then((me) => setMisOficios(me.oficios ?? []))
      .catch((err) => console.error('[OrderDetail] getMe:', err));
  }, [isEspecialista]);

  // Nombre real de la categoría del pedido (el pedido solo trae categoriaId).
  // Sin categorías, se muestra el ícono genérico.
  const { categorias } = useCategorias();
  const categoryName = categorias.find((c) => c.id === order?.categoriaId)?.nombre;

  // El backend responde 403 a un ESPECIALISTA sin propuesta en el pedido, así que
  // para él los chats se piden recién cuando el pedido cargó y tiene una propuesta
  // suya. El CLIENTE los pide al montar, en paralelo con el pedido. El ADMIN no
  // los usa en esta pantalla y el backend le responde 403: no se piden.
  // Al ESPECIALISTA GET /orders/:id le trae solo su propia propuesta (nunca las
  // ajenas), así que no hay nada que contar ni mostrar de otros.
  const tengoPropuesta = !!order?.propuestas?.some((p) => p.especialistaId === user?.id);
  const puedeVerChats = user?.rol === Role.CLIENTE || (isEspecialista && tengoPropuesta);

  useEffect(() => {
    if (!id || !puedeVerChats) return;
    getChatByOrder(id)
      .then(setChats)
      .catch((err) => {
        // Defensa: si igual llega un 403 (no es participante del pedido), no es
        // un error: simplemente no hay chats para mostrar.
        if (err?.status === 403) {
          setChats([]);
          return;
        }
        console.error('[OrderDetail] getChatByOrder:', err);
      });
  }, [id, puedeVerChats]);

  // ESPECIALISTA: puede tener más de una propuesta en el pedido (la abandonada
  // después de retirarse y la nueva). La principal es la más reciente; las
  // demás quedan como historial.
  const misPropuestas = isEspecialista && user?.id
    ? [...(order?.propuestas ?? [])]
        .filter((p) => p.especialistaId === user.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    : [];
  const propuestasAnteriores = misPropuestas.slice(1);

  useEffect(() => {
    if (!order || !isEspecialista || !user?.id) return;
    const mine = (order.propuestas ?? [])
      .filter((p) => p.especialistaId === user.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    setMiPropuesta(mine[0] ?? null);
  }, [order, isEspecialista, user?.id]);

  // ESPECIALISTA: chat propio para este pedido (creado por el cliente)
  const miChat = chats.find(
    (c) => c.especialistaId === user?.id,
  );

  const goToChat = () => {
    setChatError('');
    const navState = { titulo: order?.titulo };
    if (miChat) {
      navigate(`/chats/${miChat.id}`, { state: navState });
    } else {
      setChatError('No se pudo acceder al chat. Intentá de nuevo.');
    }
  };

  const handleWithdraw = async () => {
    if (!miPropuesta) return;
    setIsWithdrawing(true);
    setWithdrawError('');
    try {
      const updated = await updateProposalStatus(miPropuesta.id, ProposalStatus.RETIRADA);
      setMiPropuesta(updated);
      setWithdrawConfirmOpen(false);
    } catch (err: any) {
      setWithdrawError(err.message || 'No se pudo retirar la propuesta');
    } finally {
      setIsWithdrawing(false);
    }
  };

  // RETIRADA -> PENDIENTE directo, sin modal. Después queda "Editar propuesta".
  const handleReactivate = async () => {
    if (!miPropuesta) return;
    setIsReactivating(true);
    setReactivateError('');
    try {
      const updated = await reactivarPropuesta(miPropuesta.id);
      setMiPropuesta(updated);
    } catch (err: any) {
      // En el 409 el backend explica por qué no se puede reactivar.
      setReactivateError(err.message || 'No se pudo reactivar la propuesta');
      // Abandonada (se retiró después de aceptado): se relee el pedido para que
      // la tarjeta quede sin botones y aparezca "Enviar una propuesta nueva".
      if (isApiError(err, 'PROPUESTA_ABANDONADA')) recargarPedido();
    } finally {
      setIsReactivating(false);
    }
  };

  // ESPECIALISTA: recargar el pedido para que "Mi Propuesta" aparezca sola
  const handleProposalCreated = () => {
    if (!id) return;
    refreshCupoPagina();
    getOrder(id)
      .then((data) => setOrder(data))
      .catch((err) => console.error('[OrderDetail] getOrder tras crear propuesta:', err));
  };

  const handleAcceptProposal = async (proposalId: string, versionVista: number | null) => {
    try {
      await acceptProposal(proposalId, versionVista);
    } catch (err) {
      // 409 PROPUESTA_ACTUALIZADA: se espera la relectura, así la tarjeta ya muestra
      // la versión nueva cuando aparece el aviso y el botón vuelve a habilitarse.
      if (propuestaActualizada(err) && id) {
        await getOrder(id)
          .then(setOrder)
          .catch((e) => console.error('[OrderDetail] getOrder:', e));
        throw err;
      }
      // 409: otra aceptación ganó, la propuesta ya fue procesada o el
      // especialista fue desactivado (ESPECIALISTA_INACTIVO). 400: la propuesta
      // ya no está pendiente. En todos los casos el pedido cambió: se relee
      // para mostrar el estado real; el message del backend lo muestra la tarjeta.
      if (isApiError(err) && (err.status === 409 || err.status === 400)) recargarPedido();
      throw err;
    }
    if (id) {
      const updated = await getOrder(id);
      setOrder(updated);
    }
  };

  const handleRejectProposal = async (proposalId: string) => {
    await updateProposalStatus(proposalId, ProposalStatus.RECHAZADA);
    if (id) {
      const updated = await getOrder(id);
      setOrder(updated);
    }
  };

  // CLIENTE: iniciar o ir al chat con un especialista de una propuesta
  const handleChatWithSpecialist = async (proposal: Proposal) => {
    setChatError('');
    const navState = { titulo: order?.titulo };
    const especialistaId = proposal.especialistaId;
    const existing = chats.find((c) => c.especialistaId === especialistaId);
    if (existing) {
      navigate(`/chats/${existing.id}`, { state: navState });
      return;
    }
    if (!id) return;
    const chat = await createChat(id, especialistaId);
    setChats((prev) => [...prev, chat]);
    navigate(`/chats/${chat.id}`, { state: navState });
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center py-20">
        <div className="w-8 h-8 border-4 border-primario border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (noEsTuyo) {
    return (
      <div className="py-20 flex flex-col items-center text-center space-y-3">
        <div className="w-12 h-12 rounded-full bg-superficie-hundida flex items-center justify-center text-icono-secundario">
          <Lock size={22} aria-hidden="true" />
        </div>
        <h2 className="text-xl font-bold">Este pedido no es tuyo</h2>
        <p className="text-sm text-texto-secundario max-w-xs">
          Solo el cliente que lo publicó puede ver este pedido y sus propuestas.
        </p>
        <Button onClick={() => navigate('/')} className="mt-2">
          Ir a mis pedidos
        </Button>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="py-20 text-center">
        <h2 className="text-xl font-bold">{error || 'Pedido no encontrado'}</h2>
        <Button onClick={() => navigate('/')} className="mt-4">
          Volver al inicio
        </Button>
      </div>
    );
  }

  const CategoryIcon = getCategoryIcon(categoryName);
  const isOwner = user?.id === order.clienteId;
  const propuestas = order.propuestas ?? [];
  const pendientes = propuestas.filter((p) => p.estado === ProposalStatus.PENDIENTE).length;
  const miAbandonada = !!miPropuesta && esAbandonada(miPropuesta);
  const miCerradaPorCancelacion = !!miPropuesta && esCerradaPorCancelacion(miPropuesta);
  // Sin propuestas, o con todas terminadas (con desenlace): puede proponer.
  const puedeProponerNueva = misPropuestas.every((p) => !!p.desenlace);

  // ¿El rubro del pedido está entre los oficios del especialista? Manda la
  // lista de /usuarios/me; mientras no llega, el puedeProponer del feed. Sin
  // ninguno de los dos se deja proponer y decide el backend (403 de oficio).
  const sinOficios = misOficios !== undefined && misOficios.length === 0;
  const esDeMisOficios = rechazoOficio
    ? false
    : misOficios !== undefined
    ? misOficios.some((o) => o.id === order.categoriaId)
    : puedeProponerFeed ?? true;
  // ESPECIALISTA: el cliente del pedido tiene la cuenta desactivada y no recibe propuestas.
  const clienteInactivo = isEspecialista && estaInactivo(order.cliente);

  return (
    <div className="space-y-6 pt-4 pb-20">
      <div className="flex items-center">
        <button onClick={() => navigate(-1)} className="p-2 -ml-2 text-icono-secundario" aria-label="Volver">
          <ChevronLeft size={24} />
        </button>
        <h1 className="text-xl font-bold ml-2">Detalle del Pedido</h1>
      </div>

      <Card className="border-l-4 border-l-primario">
        <div className="flex items-center space-x-3 mb-4">
          <div className="p-2 bg-primario-suave rounded-lg text-primario">
            <CategoryIcon size={24} aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-bold">{order.titulo || categoryName}</h2>
            <div className="flex items-center text-xs text-texto-secundario space-x-3">
              {categoryName && (
                <span className="flex items-center">
                  <Tag size={12} className="mr-1" /> {categoryName}
                </span>
              )}
              <span className="flex items-center">
                <MapPin size={12} className="mr-1" /> {order.barrio}
              </span>
              <span className="flex items-center">
                <Calendar size={12} className="mr-1" /> {formatDate(order.createdAt)}
              </span>
            </div>
          </div>
        </div>
        <p className="text-texto-cuerpo bg-superficie-suave p-4 rounded-xl border border-borde-suave leading-relaxed whitespace-pre-line break-words">
          {order.descripcion}
        </p>
        {/* Solo llega al cliente dueño y al admin; el especialista no recibe la clave.
            Reemplaza al costo aproximado que antes escribía el cliente. */}
        {order.estimacion && (isOwner || user?.rol === Role.ADMIN) && (
          <EstimacionRango estimacion={order.estimacion} rubro={categoryName} className="mt-3" />
        )}
        {id && (
          <div className="mt-4">
            <GaleriaFotos
              pedidoId={id}
              fotos={order.fotos ?? []}
              // Misma regla que editar el pedido: dueño, ABIERTO y sin propuestas pendientes.
              editable={isOwner && order.estado === OrderStatus.ABIERTO && pendientes === 0}
              motivoNoEditable={
                isOwner && order.estado === OrderStatus.ABIERTO && pendientes > 0
                  ? 'Con propuestas pendientes no se pueden cambiar las fotos.'
                  : null
              }
              esAdmin={user?.rol === Role.ADMIN}
              onFotosChange={(fotos) => setOrder((prev) => (prev ? { ...prev, fotos } : prev))}
              onConflicto={(mensaje) => {
                setAvisoOk(false);
                setAvisoPedido(mensaje);
                recargarPedido();
              }}
            />
          </div>
        )}
        {/* Calificación del cliente: nunca para el rol CLIENTE (el backend tampoco la manda). */}
        {isEspecialista && <ClienteReputacion cliente={order.cliente} className="mt-3" />}
        {clienteInactivo && (
          <CuentaDesactivadaAviso className="mt-3">
            La cuenta del cliente de este pedido está desactivada: no recibe propuestas.
          </CuentaDesactivadaAviso>
        )}
      </Card>

      {/* CLIENTE dueño: cambio de rubro con aprobación del admin (solo ABIERTO) */}
      {isOwner && order.solicitudPendiente && (
        <div className="rounded-2xl bg-alerta-suave border border-alerta-borde p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-alerta-oscuro">
            <Clock size={16} aria-hidden="true" />
            Cambio de rubro en revisión
          </div>
          <p className="flex flex-wrap items-center gap-1.5 text-sm text-alerta-oscuro">
            <span>{order.solicitudPendiente.actuales[0]?.nombre ?? categoryName}</span>
            <ArrowRight size={14} aria-label="a" />
            <span className="font-semibold">{order.solicitudPendiente.propuestas[0]?.nombre}</span>
          </p>
          <p className="text-xs text-alerta-texto">Un administrador tiene que aprobarlo.</p>
          {solicitudError && <p className="text-xs text-error-texto">{solicitudError}</p>}
          <Button
            variant="rechazar"
            size="sm"
            isLoading={cancelandoSolicitud}
            onClick={handleCancelarSolicitud}
          >
            Cancelar solicitud
          </Button>
        </div>
      )}

      {avisoPedido && (
        <div
          role={avisoOk ? 'status' : 'alert'}
          className={cn(
            'rounded-lg px-4 py-3 text-sm border flex items-start justify-between gap-3',
            avisoOk ? 'bg-primario-suave text-primario-fuerte border-primario-borde' : 'bg-alerta-suave text-alerta-oscuro border-alerta-borde',
          )}
        >
          <span className="flex items-start gap-2">
            {avisoOk && <CheckCircle size={16} className="flex-shrink-0 mt-0.5" aria-hidden="true" />}
            {avisoPedido}
          </span>
          <button onClick={() => setAvisoPedido('')} className="opacity-70 hover:opacity-100 flex-shrink-0" aria-label="Cerrar aviso">
            <X size={16} />
          </button>
        </div>
      )}

      {/* CLIENTE dueño o ADMIN: quién canceló el pedido y el motivo */}
      {order.estado === OrderStatus.CANCELADO && (isOwner || user?.rol === Role.ADMIN) && (
        <PedidoCanceladoAviso pedido={order} vista={isOwner ? 'cliente' : 'admin'} />
      )}

      {isOwner && order.estado === OrderStatus.ABIERTO && (
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="accion"
            size="sm"
            leftIcon={<Pencil size={14} />}
            onClick={() => {
              setAvisoPedido('');
              if (pendientes > 0) setEditarBloqueadoOpen(true);
              else setEditarOpen(true);
            }}
          >
            Editar pedido
          </Button>
          {!order.solicitudPendiente && (
            <Button
              variant="accion"
              size="sm"
              leftIcon={<Shuffle size={14} />}
              onClick={() => setCambioRubroOpen(true)}
            >
              Cambiar rubro
            </Button>
          )}
          <Button
            variant="rechazar"
            size="sm"
            leftIcon={<Ban size={14} />}
            onClick={() => {
              setAvisoPedido('');
              setCancelarOpen({ publicarOtro: false });
            }}
          >
            Cancelar pedido
          </Button>
        </div>
      )}

      {editarOpen && (
        <EditarPedidoModal
          pedido={order}
          rubro={categoryName}
          onClose={() => setEditarOpen(false)}
          onGuardado={(actualizado) => {
            setEditarOpen(false);
            // La respuesta no trae propuestas ni solicitud: se conservan.
            setOrder((prev) => (prev ? { ...prev, ...actualizado } : prev));
            // Otro tipo de trabajo cambia el rango estimado: se relee el pedido.
            if ((actualizado.tipoTrabajo ?? null) !== (order.tipoTrabajo ?? null)) recargarPedido();
            setAvisoOk(true);
            setAvisoPedido('Guardamos los cambios del pedido.');
          }}
          onConflicto={(mensaje) => {
            setEditarOpen(false);
            setAvisoOk(false);
            setAvisoPedido(mensaje);
            recargarPedido();
          }}
        />
      )}

      {editarBloqueadoOpen && (
        <EditarBloqueadoModal
          pendientes={pendientes}
          onClose={() => setEditarBloqueadoOpen(false)}
          onCancelarYPublicar={() => {
            setEditarBloqueadoOpen(false);
            setCancelarOpen({ publicarOtro: true });
          }}
        />
      )}

      {cancelarOpen && id && (
        <CancelarPedidoModal
          pedidoId={id}
          pendientes={pendientes}
          publicarOtro={cancelarOpen.publicarOtro}
          onClose={() => setCancelarOpen(null)}
          onCancelado={() => {
            const publicarOtro = cancelarOpen.publicarOtro;
            setCancelarOpen(null);
            if (publicarOtro) {
              navigate('/new-order');
              return;
            }
            recargarPedido();
          }}
          onConflicto={(mensaje) => {
            setCancelarOpen(null);
            setAvisoOk(false);
            setAvisoPedido(mensaje);
            recargarPedido();
          }}
        />
      )}

      {cambioRubroOpen && id && (
        <CambioRubroModal
          pedidoId={id}
          categoriaActualId={order.categoriaId}
          onClose={() => setCambioRubroOpen(false)}
          onCreada={(s) => {
            setSolicitudPendiente(s);
            setCambioRubroOpen(false);
          }}
          onYaPendiente={() => {
            setCambioRubroOpen(false);
            recargarPedido();
          }}
        />
      )}

      {isOwner && order.estado === OrderStatus.EN_PROGRESO && (
        <div className="rounded-2xl bg-info-suave border border-info-borde p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <p className="font-semibold text-info-oscuro text-sm">Trabajo en progreso</p>
            <p className="text-xs text-info">Cuando esté terminado, podés finalizarlo y calificar.</p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 flex-shrink-0 w-full sm:w-auto">
            <Button
              variant="accion"
              size="sm"
              onClick={() => {
                setAvisoPedido('');
                setElegirOtraOpen(true);
              }}
            >
              Elegir otra propuesta
            </Button>
            <Button size="sm" onClick={() => setFinalizarOpen(true)}>
              Finalizar trabajo
            </Button>
          </div>
        </div>
      )}

      {elegirOtraOpen && id && (
        <ElegirOtraModal
          pedidoId={id}
          onClose={() => setElegirOtraOpen(false)}
          onReabierto={() => {
            setElegirOtraOpen(false);
            setAvisoOk(true);
            setAvisoPedido('Tu pedido volvió a estar abierto. Ya podés elegir otra propuesta.');
            recargarPedido();
          }}
          onConflicto={(mensaje) => {
            setElegirOtraOpen(false);
            setAvisoOk(false);
            setAvisoPedido(mensaje);
            recargarPedido();
          }}
        />
      )}

      {isOwner && order.estado === OrderStatus.FINALIZADO && (
        <div className="rounded-2xl bg-primario-suave border border-primario-borde px-4 py-3 flex items-center gap-3">
          <CheckCircle size={18} className="text-primario-medio flex-shrink-0" />
          <span className="text-sm font-semibold text-primario-fuerte">Trabajo finalizado y calificado</span>
        </div>
      )}

      {/* CLIENTE: lista de propuestas recibidas */}
      {isOwner && (
        <section className="space-y-4">
          <h3 className="font-bold text-lg">Propuestas Recibidas ({propuestas.length})</h3>
          {chatError && (
            <div className="rounded-lg bg-error-suave px-4 py-3 text-sm text-error-fuerte border border-error-borde">
              {chatError}
            </div>
          )}
          {propuestas.length > 0 ? (
            <div className="space-y-3">
              {propuestas.map((proposal) => (
                <ProposalCard
                  key={proposal.id}
                  proposal={proposal}
                  orderEstado={order.estado}
                  canceladoPor={order.canceladoPor}
                  canAccept={order.estado === OrderStatus.ABIERTO}
                  existingChat={chats.find((c) => c.especialistaId === proposal.especialistaId)}
                  onAccept={(versionVista) => handleAcceptProposal(proposal.id, versionVista)}
                  onReject={() => handleRejectProposal(proposal.id)}
                  onChat={() => handleChatWithSpecialist(proposal)}
                />
              ))}
            </div>
          ) : (
            <div className="text-center py-10 bg-superficie rounded-2xl border border-borde-suave">
              <p className="text-texto-secundario">Aún no has recibido propuestas.</p>
              <p className="text-xs text-texto-tenue mt-1">
                Te notificaremos cuando alguien se postule.
              </p>
            </div>
          )}
        </section>
      )}

      {/* ESPECIALISTA: tarjeta inline con la propuesta existente */}
      {isEspecialista && miPropuesta && (
        <section className="space-y-3">
          {editSuccess && (
            <div className="rounded-lg bg-primario-suave px-4 py-3 text-sm text-primario border border-primario-borde flex items-center gap-2">
              <CheckCircle size={16} />
              Oferta actualizada correctamente
            </div>
          )}
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-lg">Mi Propuesta</h3>
            {miPropuesta.version != null && (
              <span className="text-xs font-semibold text-primario-medio bg-primario-suave px-2.5 py-1 rounded-full">
                Propuesta v{miPropuesta.version}
              </span>
            )}
          </div>
          <Card
            className={cn(
              miCerradaPorCancelacion
                ? 'border-error-borde'
                : esCanceladaPorCliente(miPropuesta, order.estado)
                ? 'border-error-borde'
                : miPropuesta.estado === ProposalStatus.ACEPTADA
                ? 'border-primario-claro bg-primario-suave/40'
                : miPropuesta.estado === ProposalStatus.RECHAZADA
                ? 'border-error-borde bg-error-suave/20'
                : miAbandonada
                ? 'border-error-borde'
                : miPropuesta.estado === ProposalStatus.RETIRADA
                ? 'border-borde bg-superficie-suave/60'
                : '',
            )}
          >
            {miCerradaPorCancelacion && (
              <AvisoCierrePorCancelacion canceladoPor={order.canceladoPor} className="mb-4" />
            )}
            {esCanceladaPorCliente(miPropuesta, order.estado) && (
              <AvisoTrabajoCancelado canceladoPor={order.canceladoPor} className="mb-4" />
            )}
            {miPropuesta.estado === ProposalStatus.ACEPTADA && !esCanceladaPorCliente(miPropuesta, order.estado) && (
              <div className="flex items-center gap-2 text-primario text-sm font-medium mb-4">
                <CheckCircle size={16} />
                Propuesta aceptada — no se puede modificar
              </div>
            )}
            {miPropuesta.estado === ProposalStatus.RECHAZADA && (
              <div className="flex items-center gap-2 text-error-fuerte text-sm font-medium mb-4">
                <X size={16} />
                Esta oferta fue rechazada por el cliente
              </div>
            )}
            {miAbandonada ? (
              <AvisoAlerta
                titulo="Te retiraste del trabajo"
                detalle="Fue después de que te aceptaran. Esta propuesta ya no se puede reactivar ni editar."
                className="mb-4"
              />
            ) : miPropuesta.estado === ProposalStatus.RETIRADA && (
              <div className="flex items-center gap-2 text-texto-secundario text-sm font-medium mb-4">
                <X size={16} />
                Retiraste esta propuesta
              </div>
            )}
            <div className="space-y-3 mb-4">
              <div>
                <span className="text-[10px] text-texto-tenue font-bold block mb-0.5">
                  Precio ofrecido
                </span>
                <span className="text-xl font-bold text-texto">
                  {formatCurrency(miPropuesta.precioOferta)}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-texto-tenue font-bold block mb-0.5">
                  Mensaje
                </span>
                <p className="text-sm text-texto-cuerpo italic bg-superficie-suave rounded-xl px-4 py-3 border border-borde-suave leading-relaxed">
                  "{miPropuesta.descripcion}"
                </p>
              </div>
            </div>

            {miPropuesta.versionHistory && miPropuesta.versionHistory.length > 0 && (
              <VersionHistoryAccordion versions={miPropuesta.versionHistory} />
            )}

            <div className="mt-4">
              {miCerradaPorCancelacion ? (
                // Sin trabajo no hay reseña. El chat queda cerrado, solo para releer.
                miChat ? (
                  <Button
                    variant="chat"
                    className="w-full"
                    leftIcon={<MessageCircle size={18} />}
                    onClick={goToChat}
                  >
                    Ver conversación
                  </Button>
                ) : null
              ) : miAbandonada ? (
                // Sin Reactivar ni Editar. El chat sigue disponible para dejar la reseña.
                <>
                  {miChat && (
                    <Button
                      variant="chat"
                      className="w-full"
                      leftIcon={<MessageCircle size={18} />}
                      onClick={goToChat}
                    >
                      Abrir chat
                    </Button>
                  )}
                  {reactivateError && (
                    <p className="text-xs text-alerta-texto mt-2 text-center">{reactivateError}</p>
                  )}
                </>
              ) :miPropuesta.estado === ProposalStatus.ACEPTADA || miPropuesta.estado === ProposalStatus.CANCELADA ? (
                <>
                  <Button
                    variant="chat"
                    className="w-full"
                    leftIcon={<MessageCircle size={18} />}
                    onClick={goToChat}
                  >
                    Abrir chat
                  </Button>
                  {chatError && (
                    <p className="text-xs text-error-texto mt-2 text-center">{chatError}</p>
                  )}
                </>
              ) : miPropuesta.estado === ProposalStatus.RECHAZADA ? (
                <p className="text-xs text-error-texto text-center">
                  Esta oferta fue rechazada — ya no puede modificarse.
                </p>
              ) : miPropuesta.estado === ProposalStatus.RETIRADA ? (
                <>
                  <Button
                    variant="outline"
                    className="w-full"
                    isLoading={isReactivating}
                    onClick={handleReactivate}
                  >
                    Reactivar propuesta
                  </Button>
                  {reactivateError && (
                    <p className="text-xs text-error-texto mt-2 text-center">{reactivateError}</p>
                  )}
                </>
              ) : withdrawConfirmOpen ? (
                <div className="space-y-3">
                  <p className="text-sm text-texto-cuerpo text-center font-medium">
                    ¿Estás seguro de que querés retirar tu propuesta?
                  </p>
                  {withdrawError && (
                    <p className="text-xs text-error-texto text-center">{withdrawError}</p>
                  )}
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      className="flex-1"
                      onClick={() => setWithdrawConfirmOpen(false)}
                      disabled={isWithdrawing}
                    >
                      Cancelar
                    </Button>
                    <Button
                      className="flex-1 bg-peligro hover:bg-peligro-hover border-peligro"
                      isLoading={isWithdrawing}
                      onClick={handleWithdraw}
                    >
                      Retirar
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    className="flex-1"
                    onClick={() => { setEditModalOpen(true); setEditSuccess(false); }}
                  >
                    Editar propuesta
                  </Button>
                  <Button
                    variant="rechazar"
                    className="flex-1"
                    onClick={() => { setWithdrawConfirmOpen(true); setWithdrawError(''); }}
                  >
                    Retirar
                  </Button>
                </div>
              )}
            </div>
          </Card>

          {propuestasAnteriores.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-texto-secundario">Propuestas anteriores en este pedido</h4>
              {propuestasAnteriores.map((p) => {
                const est = estadoVisible(p, 'especialista', order.estado, order.canceladoPor);
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-borde-suave bg-superficie-suave px-4 py-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <span className={cn('inline-block text-[10px] font-bold px-2 py-0.5 rounded-full', est.className)}>
                        {est.label}
                      </span>
                      <p className="text-xs text-texto-tenue">Enviada el {formatDate(p.createdAt)}</p>
                    </div>
                    <span className="text-sm font-bold text-texto-cuerpo flex-shrink-0">{formatCurrency(p.precioOferta)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ESPECIALISTA: CTA para proponer cuando no tiene propuesta, o cuando todas
          las suyas terminaron (se retiró después de aceptado y el pedido volvió a
          ABIERTO). No se usa yaPropuse del feed: queda en true igual. */}
      {isEspecialista && puedeProponerNueva && order.estado === OrderStatus.ABIERTO && (
        <div className="sticky bottom-4 mx-auto w-full md:relative bg-superficie p-4 rounded-2xl shadow-lg border border-borde-suave">
          {misPropuestas.length > 0 && (
            <p className="text-xs text-texto-secundario mb-2 text-center">
              El pedido volvió a estar abierto. Podés enviar una propuesta nueva.
            </p>
          )}
          <Button
            className="w-full"
            onClick={() => setModalOpen(true)}
            disabled={!esDeMisOficios || clienteInactivo || sinCupoPagina}
          >
            {misPropuestas.length > 0 ? 'Enviar una propuesta nueva' : 'Enviar mi Propuesta'}
          </Button>
          {/* Sin cupo: el botón queda deshabilitado con la línea del cupo y "Pasar a Premium". */}
          {sinCupoPagina && esDeMisOficios && !clienteInactivo && (
            <div className="mt-3 space-y-2" data-testid="sin-cupo-pagina">
              <CupoPropuestas plan={planPagina} cupo={cupoPagina} compact />
              <PedirPremium
                plan={planPagina}
                solicitud={solicitudPagina}
                onSolicitudChange={setSolicitudPagina}
                onRecargar={refreshCupoPagina}
                compact
              />
            </div>
          )}
          {clienteInactivo ? (
            <p className="text-xs text-texto-secundario mt-2 text-center">
              La cuenta del cliente está desactivada.
            </p>
          ) : !esDeMisOficios && (
            <p className="text-xs text-texto-secundario mt-2 text-center">
              Este pedido no es de tus oficios.
              {sinOficios && (
                <>
                  {' '}
                  <Link to="/profile" className="text-primario font-semibold hover:underline">
                    Cargá tus oficios en tu perfil
                  </Link>
                </>
              )}
            </p>
          )}
        </div>
      )}

      {/* ADMIN: registro de auditoría del pedido */}
      {user?.rol === Role.ADMIN && id && (
        <section className="space-y-3">
          <h3 className="font-bold text-lg">Actividad del pedido</h3>
          <ActividadLista
            fuente={{ tipo: 'pedido', id }}
            conFiltros={false}
            vacio="Este pedido todavía no tiene actividad registrada."
          />
        </section>
      )}

      {modalOpen && id && (
        <ProposalModal
          orderId={id}
          onClose={() => setModalOpen(false)}
          onCreated={handleProposalCreated}
          onOficioRechazado={() => setRechazoOficio(true)}
          onClienteInactivo={recargarPedido}
        />
      )}

      {finalizarOpen && id && (
        <FinalizarModal
          orderId={id}
          onClose={() => setFinalizarOpen(false)}
          onSuccess={handleFinalizarSuccess}
          onConflicto={recargarPedido}
        />
      )}

      {editModalOpen && miPropuesta && (
        <EditProposalModal
          proposal={miPropuesta}
          onClose={() => setEditModalOpen(false)}
          onSaved={(updated) => {
            setMiPropuesta(updated);
            setEditModalOpen(false);
            setEditSuccess(true);
          }}
          onGoToChat={() => {
            setEditModalOpen(false);
            goToChat();
          }}
          onAbandonada={() => {
            setEditModalOpen(false);
            setReactivateError('Te retiraste de este trabajo después de que te aceptaran: esta propuesta ya no se puede editar. Podés enviar una propuesta nueva.');
            recargarPedido();
          }}
        />
      )}
    </div>
  );
}

// ─── Nueva propuesta ────────────────────────────────────────────────────────

function ProposalModal({
  orderId,
  onClose,
  onCreated,
  onOficioRechazado,
  onClienteInactivo,
}: {
  orderId: string;
  onClose: () => void;
  onCreated: () => void;
  onOficioRechazado: () => void;
  // 409 CLIENTE_INACTIVO: la página relee el pedido para mostrar el aviso.
  onClienteInactivo: () => void;
}) {
  const [precio, setPrecio] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [fueraDeOficio, setFueraDeOficio] = useState(false);
  const [clienteInactivo, setClienteInactivo] = useState(false);
  // El modal solo se abre para ESPECIALISTA.
  const { plan, cupo, solicitudPlan, setSolicitudPlan, refresh: refreshCupo } = useCupo(true);
  const sinCupo = cupoAgotado(plan, cupo);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sinCupo) return;
    setError('');
    setIsSubmitting(true);
    try {
      await createProposal(orderId, Number(precio), mensaje);
      setSuccess(true);
      onCreated();
      refreshCupo();
    } catch (err: any) {
      setError(err.message || 'Error al enviar la propuesta');
      // Límite alcanzado desde otra pestaña o con datos viejos: se actualiza el
      // cupo para que el botón quede deshabilitado con la fecha.
      if (isApiError(err, 'LIMITE_PLAN_GRATUITO')) refreshCupo();
      // Rubro fuera de sus oficios (p. ej. los cambió en otra pestaña): se muestra
      // el message del backend y el botón de la página queda deshabilitado.
      if (isApiError(err, 'OFICIO_NO_CORRESPONDE')) {
        setFueraDeOficio(true);
        onOficioRechazado();
      }
      if (isApiError(err, 'CLIENTE_INACTIVO')) {
        setClienteInactivo(true);
        onClienteInactivo();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Portal>
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-velo/50" onClick={onClose} />
      <div className="relative w-full sm:max-w-md bg-superficie rounded-t-3xl sm:rounded-2xl shadow-xl p-6 space-y-5 max-h-[92vh] overflow-y-auto" role="dialog" aria-modal="true" aria-label="Enviar Propuesta">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold">Enviar Propuesta</h3>
          <button onClick={onClose} className="p-1 text-icono hover:text-icono-fuerte" aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        {success ? (
          <div className="flex flex-col items-center py-6 space-y-3 text-center">
            <CheckCircle size={48} className="text-primario" />
            <p className="font-semibold text-lg">¡Propuesta enviada!</p>
            <p className="text-sm text-texto-secundario">El cliente verá tu oferta en breve.</p>
            <Button className="w-full mt-2" onClick={onClose}>
              Cerrar
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-lg bg-error-suave px-4 py-3 text-sm text-error-fuerte border border-error-borde">
                {error}
              </div>
            )}
            <CupoPropuestas plan={plan} cupo={cupo} compact />
            <PedirPremium
              plan={plan}
              solicitud={solicitudPlan}
              onSolicitudChange={setSolicitudPlan}
              onRecargar={refreshCupo}
              compact
            />
            <div>
              <label className="block text-sm font-medium text-texto-cuerpo mb-1">
                Precio ofrecido (ARS)
              </label>
              <input
                type="number"
                required
                min="0"
                value={precio}
                onChange={(e) => setPrecio(e.target.value)}
                onKeyDown={(e) => ['e', 'E', '+', '-'].includes(e.key) && e.preventDefault()}
                placeholder="Ej: 15000"
                className="w-full px-4 py-3 rounded-xl border border-borde-fuerte focus:ring-2 focus:ring-foco focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-texto-cuerpo mb-1">
                Mensaje para el cliente
              </label>
              <textarea
                required
                value={mensaje}
                onChange={(e) => setMensaje(e.target.value)}
                placeholder="Contale tu experiencia, disponibilidad y por qué sos la mejor opción..."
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
                className="flex-1"
                isLoading={isSubmitting}
                disabled={!precio || !mensaje || sinCupo || fueraDeOficio || clienteInactivo}
              >
                Enviar propuesta
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
    </Portal>
  );
}

// ─── Pedir cambio de rubro (cliente) ────────────────────────────────────────

function CambioRubroModal({
  pedidoId,
  categoriaActualId,
  onClose,
  onCreada,
  onYaPendiente,
}: {
  pedidoId: string;
  categoriaActualId: string;
  onClose: () => void;
  onCreada: (s: Solicitud) => void;
  onYaPendiente: () => void;
}) {
  const { categorias, isLoading, error: catsError } = useCategorias();
  const opciones = categorias.filter((c) => c.id !== categoriaActualId);
  const [categoriaId, setCategoriaId] = useState('');
  const [motivo, setMotivo] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoriaId) {
      setError('Elegí el rubro nuevo.');
      return;
    }
    setError('');
    setIsSubmitting(true);
    try {
      const s = await crearSolicitud({
        tipo: 'CAMBIO_RUBRO_PEDIDO',
        pedidoId,
        categoriaId,
        ...(motivo.trim() ? { motivo: motivo.trim() } : {}),
      });
      onCreada(s);
    } catch (err) {
      // Ya hay una en revisión (otra pestaña): se cierra y se relee el pedido.
      if (isApiError(err, 'SOLICITUD_PENDIENTE')) {
        onYaPendiente();
        return;
      }
      // 400 (p. ej. el pedido ya no está ABIERTO) y demás: el message del backend.
      setError((err as Error).message || 'No se pudo enviar la solicitud');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormModal title="Cambiar rubro" onClose={onClose}>
        <p className="text-sm text-texto-secundario">
          Elegí el rubro correcto para tu pedido. Lo revisa un administrador y te avisamos cuando lo apruebe.
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-lg bg-error-suave px-4 py-3 text-sm text-error-fuerte border border-error-borde">{error}</div>
          )}
          {isLoading ? (
            <p className="text-sm text-texto-tenue">Cargando rubros...</p>
          ) : catsError ? (
            <p className="text-sm text-error-texto">{catsError}</p>
          ) : (
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Rubro nuevo">
              {opciones.map((c) => {
                const selected = categoriaId === c.id;
                const Icon = getCategoryIcon(c.nombre);
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setCategoriaId(c.id)}
                    disabled={isSubmitting}
                    className={cn(
                      'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-sm font-medium transition-colors disabled:opacity-50',
                      selected
                        ? 'bg-primario border-primario text-texto-invertido'
                        : 'bg-superficie border-borde-fuerte text-texto-cuerpo hover:border-primario-medio hover:text-primario',
                    )}
                  >
                    <Icon size={14} aria-hidden="true" className="flex-shrink-0" />
                    {c.nombre}
                  </button>
                );
              })}
            </div>
          )}
          <textarea
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Motivo (opcional)"
            maxLength={500}
            disabled={isSubmitting}
            className="w-full px-4 py-3 rounded-xl border border-borde-fuerte focus:ring-2 focus:ring-foco focus:border-transparent min-h-[80px] text-sm"
          />
          <div className="flex gap-3">
            <Button type="button" variant="outline" className="flex-1" onClick={onClose} disabled={isSubmitting}>
              Cancelar
            </Button>
            <Button type="submit" className="flex-1" isLoading={isSubmitting} disabled={!categoriaId}>
              Enviar solicitud
            </Button>
          </div>
        </form>
    </FormModal>
  );
}

// ─── Editar propuesta existente ──────────────────────────────────────────────

function EditProposalModal({
  proposal,
  onClose,
  onSaved,
  onGoToChat,
  onAbandonada,
}: {
  proposal: Proposal;
  onClose: () => void;
  onSaved: (updated: Proposal) => void;
  onGoToChat: () => void;
  // 409 PROPUESTA_ABANDONADA: se cierra y se relee el pedido.
  onAbandonada: () => void;
}) {
  const [precio, setPrecio] = useState(String(proposal.precioOferta));
  const [mensaje, setMensaje] = useState(proposal.descripcion);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [noChanges, setNoChanges] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const isAceptada = proposal.estado === ProposalStatus.ACEPTADA;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (
      Number(precio) === proposal.precioOferta &&
      mensaje.trim() === proposal.descripcion.trim()
    ) {
      setNoChanges(true);
      return;
    }
    setNoChanges(false);
    setConfirmOpen(true);
  };

  const doSave = async () => {
    setError('');
    setIsSubmitting(true);
    try {
      const updated = await updateProposal(proposal.id, Number(precio), mensaje);
      onSaved(updated);
    } catch (err: any) {
      if (isApiError(err, 'PROPUESTA_ABANDONADA')) {
        onAbandonada();
        return;
      }
      const msg =
        err.status === 403
          ? 'Esta oferta ya no puede modificarse (fue rechazada o retirada).'
          : err.message || 'Error al guardar los cambios';
      setError(msg);
      setConfirmOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Portal>
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-velo/50" onClick={onClose} />
      <div className="relative w-full sm:max-w-md bg-superficie rounded-t-3xl sm:rounded-2xl shadow-xl p-6 max-h-[92vh] overflow-y-auto">

        {/* Overlay de confirmación */}
        {confirmOpen && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-superficie/95 rounded-t-3xl sm:rounded-2xl px-6">
            <div className="text-center space-y-4 w-full">
              <div className="w-12 h-12 rounded-full bg-alerta-suave border border-alerta-borde flex items-center justify-center mx-auto">
                <AlertTriangle size={22} className="text-alerta-medio" />
              </div>
              <div>
                <p className="font-semibold text-base">¿Estás seguro de que querés editar tu oferta?</p>
                <p className="text-sm text-texto-secundario mt-1">Se notificará al cliente.</p>
              </div>
              <div className="flex gap-3">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => setConfirmOpen(false)}
                  disabled={isSubmitting}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  className="flex-1"
                  isLoading={isSubmitting}
                  onClick={doSave}
                >
                  Confirmar
                </Button>
              </div>
            </div>
          </div>
        )}

        <div className="flex items-start justify-between mb-5">
          <div>
            <h3 className="text-lg font-bold">Mi Propuesta</h3>
            {proposal.version != null && (
              <span className="text-xs text-primario-medio font-semibold">
                Propuesta v{proposal.version}
              </span>
            )}
          </div>
          <button onClick={onClose} className="p-1 text-icono hover:text-icono-fuerte mt-0.5" aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>

        {isAceptada ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-primario-suave border border-primario-borde px-4 py-3 text-sm text-primario-fuerte flex items-center gap-2">
              <CheckCircle size={16} className="flex-shrink-0" />
              Propuesta aceptada — no se puede modificar
            </div>
            <div className="bg-superficie-suave rounded-xl p-4 space-y-2 text-sm">
              <div>
                <span className="text-texto-secundario font-medium">Precio: </span>
                <span className="font-bold text-texto">
                  {formatCurrency(proposal.precioOferta)}
                </span>
              </div>
              <div>
                <span className="text-texto-secundario font-medium">Mensaje: </span>
                <span className="text-texto-cuerpo italic">"{proposal.descripcion}"</span>
              </div>
            </div>
            <Button
              variant="chat"
              className="w-full"
              leftIcon={<MessageCircle size={18} />}
              onClick={onGoToChat}
            >
              Abrir chat
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-lg bg-error-suave px-4 py-3 text-sm text-error-fuerte border border-error-borde">
                {error}
              </div>
            )}
            {noChanges && (
              <div className="rounded-lg bg-alerta-suave px-4 py-3 text-sm text-alerta border border-alerta-borde">
                No realizaste ningún cambio en tu oferta.
              </div>
            )}
            <div>
              <label className="block text-sm font-medium text-texto-cuerpo mb-1">
                Precio ofrecido (ARS)
              </label>
              <input
                type="number"
                required
                min="0"
                value={precio}
                onChange={(e) => { setPrecio(e.target.value); setNoChanges(false); }}
                onKeyDown={(e) => ['e', 'E', '+', '-'].includes(e.key) && e.preventDefault()}
                className="w-full px-4 py-3 rounded-xl border border-borde-fuerte focus:ring-2 focus:ring-foco focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-texto-cuerpo mb-1">
                Mensaje para el cliente
              </label>
              <textarea
                required
                value={mensaje}
                onChange={(e) => { setMensaje(e.target.value); setNoChanges(false); }}
                className="w-full px-4 py-3 rounded-xl border border-borde-fuerte focus:ring-2 focus:ring-foco focus:border-transparent min-h-[110px]"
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
                Cerrar
              </Button>
              <Button
                type="submit"
                className="flex-1"
                disabled={!precio || !mensaje}
              >
                Guardar cambios
              </Button>
            </div>
          </form>
        )}

        {proposal.versionHistory && proposal.versionHistory.length > 0 && (
          <div className="mt-5">
            <VersionHistoryAccordion versions={proposal.versionHistory} />
          </div>
        )}
      </div>
    </div>
    </Portal>
  );
}

// ─── Tarjeta de propuesta (vista cliente) ────────────────────────────────────

function ProposalCard({
  proposal,
  orderEstado,
  canceladoPor,
  canAccept,
  existingChat,
  onAccept,
  onReject,
  onChat,
}: {
  proposal: Proposal;
  orderEstado?: OrderStatus;
  canceladoPor?: CanceladoPor | null;
  canAccept: boolean;
  existingChat?: Chat;
  // Recibe la versión que muestra la tarjeta.
  onAccept: (versionVista: number | null) => Promise<void>;
  onReject: () => Promise<void>;
  onChat: () => Promise<void>;
}) {
  const [isAccepting, setIsAccepting] = useState(false);
  const [acceptError, setAcceptError] = useState('');
  // El especialista editó la propuesta después de que el cliente la vio. Recibe el
  // foco: el botón lo pierde al deshabilitarse, y el siguiente Tab vuelve a "Aceptar".
  const [avisoActualizada, setAvisoActualizada] = useState('');
  const avisoActualizadaRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!avisoActualizada) return;
    // Centrado: el scroll del foco lo dejaba tapado por la TabBar en el celular.
    avisoActualizadaRef.current?.focus({ preventScroll: true });
    avisoActualizadaRef.current?.scrollIntoView({ block: 'center' });
  }, [avisoActualizada]);
  const [isStartingChat, setIsStartingChat] = useState(false);
  const [chatError, setChatError] = useState('');
  const [rejectConfirmOpen, setRejectConfirmOpen] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const [rejectError, setRejectError] = useState('');

  const handleAccept = async () => {
    setAcceptError('');
    setAvisoActualizada('');
    setIsAccepting(true);
    try {
      await onAccept(displayVersion);
    } catch (err: any) {
      const actualizada = propuestaActualizada(err);
      if (actualizada) {
        setAvisoActualizada(textoPropuestaActualizada(actualizada));
        return;
      }
      setAcceptError(err.message || 'Error al aceptar la propuesta');
    } finally {
      setIsAccepting(false);
    }
  };

  const handleReject = async () => {
    setRejectError('');
    setIsRejecting(true);
    try {
      await onReject();
    } catch (err: any) {
      setRejectError(err.message || 'Error al rechazar la propuesta');
      setIsRejecting(false);
    }
  };

  const handleChat = async () => {
    setChatError('');
    setIsStartingChat(true);
    try {
      await onChat();
    } catch (err: any) {
      setChatError(err.message || 'No se pudo iniciar el chat');
    } finally {
      setIsStartingChat(false);
    }
  };

  const especialista = proposal.especialista;
  const nombreCompleto = especialista
    ? `${especialista.nombre} ${especialista.apellido}`.trim()
    : `Especialista #${proposal.especialistaId.slice(0, 6)}`;

  const isCancelled = esCanceladaPorCliente(proposal, orderEstado);
  const isAceptada = proposal.estado === ProposalStatus.ACEPTADA && !isCancelled;
  const isRechazada = proposal.estado === ProposalStatus.RECHAZADA;
  const isRetirada = proposal.estado === ProposalStatus.RETIRADA;
  const isAbandonada = esAbandonada(proposal);
  const isCerradaPorCancelacion = esCerradaPorCancelacion(proposal);
  const isPendiente = proposal.estado === ProposalStatus.PENDIENTE;
  const especialistaInactivo = estaInactivo(especialista);
  const estado = estadoVisible(proposal, 'cliente', orderEstado, canceladoPor);
  const hasHistory = proposal.versionHistory && proposal.versionHistory.length > 0;

  const displayVersion = proposal.version ??
    (hasHistory ? Math.max(...proposal.versionHistory!.map((v) => v.version)) : null);

  const latestUpdated = hasHistory
    ? [...proposal.versionHistory!].sort((a, b) => b.version - a.version)[0].creadoEn
    : proposal.createdAt;

  return (
    <Card
      className={cn(
        'transition-all',
        isCancelled
          ? 'border-error-borde'
          : isAceptada
          ? 'border-primario-claro bg-primario-suave/40'
          : isRechazada
          ? // Atenuada con colores que pasan AA (con opacity el texto no llegaba a 4,5:1).
            'bg-superficie-suave shadow-none text-texto-secundario'
          : isAbandonada
          ? 'border-error-borde'
          : isRetirada || isCerradaPorCancelacion
          ? 'opacity-60 border-borde'
          : 'hover:border-primario-claro',
      )}
    >
      {isCancelled && (
        <div className="rounded-xl bg-error px-4 py-3 mb-4 text-center">
          <p className="text-texto-invertido font-bold text-xs">
            Trabajo cancelado por el cliente
          </p>
        </div>
      )}

      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center space-x-3">
          <Avatar
            nombre={especialista?.nombre || 'Especialista'}
            apellido={especialista?.apellido}
            src={especialista?.fotoUrl ?? undefined}
            size="md"
            className={isRechazada ? 'grayscale' : undefined}
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <Link
                to={`/especialistas/${proposal.especialistaId}`}
                className="font-bold hover:text-primario hover:underline transition-colors"
              >
                {nombreCompleto}
              </Link>
              <RatingStars calificacion={especialista?.calificacion} />
              {especialistaInactivo && <CuentaDesactivadaBadge />}
            </div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full', estado.className)}>
                {estado.label}
              </span>
            </div>
          </div>
        </div>
        <div className="text-right">
          <div className="flex items-center justify-end gap-1.5">
            <span className="text-[10px] text-texto-tenue font-bold">Oferta</span>
            {displayVersion != null && (
              <span className="text-[10px] font-semibold text-primario-medio bg-primario-suave px-1.5 py-0.5 rounded-full">
                v{displayVersion}
              </span>
            )}
          </div>
          <span className={cn('text-base font-bold', isRechazada ? 'text-texto-secundario' : 'text-texto')}>
            {formatCurrency(proposal.precioOferta)}
          </span>
        </div>
      </div>

      {especialista?.oficios && especialista.oficios.length > 0 && (
        <div className="mb-3">
          <OficioChips oficios={especialista.oficios} />
        </div>
      )}

      <p className="text-sm text-texto-medio mb-2 italic">"{proposal.descripcion}"</p>

      <p className="text-[11px] text-texto-tenue mb-4">
        Última actualización: {formatDateTime(latestUpdated)}
      </p>

      {especialistaInactivo && isPendiente && (
        <CuentaDesactivadaAviso className="mb-3">
          La cuenta de este especialista está desactivada: no se puede aceptar su propuesta.
        </CuentaDesactivadaAviso>
      )}

      {avisoActualizada && isPendiente && (
        <div
          ref={avisoActualizadaRef}
          role="alert"
          tabIndex={-1}
          className="flex items-start gap-2 rounded-lg bg-alerta-suave px-3 py-2.5 mb-3 text-sm text-alerta-oscuro border border-alerta-borde outline-none focus-visible:ring-2 focus-visible:ring-foco"
        >
          <AlertTriangle size={16} className="flex-shrink-0 mt-0.5" aria-hidden="true" />
          {avisoActualizada}
        </div>
      )}
      {acceptError && <p className="text-xs text-error-texto mb-3">{acceptError}</p>}
      {chatError && <p className="text-xs text-error-texto mb-3">{chatError}</p>}

      {!isRechazada && (
        <>
          {isAbandonada ? (
            <AvisoAlerta
              titulo="El especialista se retiró del trabajo"
              detalle="Fue después de que aceptaras su propuesta."
              className="mb-3"
            />
          ) : isRetirada && (
            <div className="flex items-center gap-2 text-texto-secundario text-sm mb-3 bg-superficie-suave rounded-lg px-3 py-2 border border-borde-suave">
              <X size={14} className="flex-shrink-0" />
              El especialista retiró esta propuesta
            </div>
          )}

          {isPendiente && rejectConfirmOpen ? (
            <div className="space-y-2 mb-3">
              <p className="text-sm text-texto-cuerpo font-medium text-center">
                ¿Rechazar la propuesta de {nombreCompleto}?
              </p>
              <p className="text-xs text-texto-tenue text-center">
                El especialista será notificado del rechazo.
              </p>
              {rejectError && <p className="text-xs text-error-texto text-center">{rejectError}</p>}
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="flex-1 rounded-lg"
                  onClick={() => setRejectConfirmOpen(false)}
                  disabled={isRejecting}
                >
                  Cancelar
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  className="flex-1 rounded-lg"
                  isLoading={isRejecting}
                  onClick={handleReject}
                >
                  Confirmar rechazo
                </Button>
              </div>
            </div>
          ) : null}

          <div className="flex gap-2">
            {isPendiente && (
              <>
                <Button
                  variant="aceptar"
                  size="sm"
                  className="flex-1 rounded-lg"
                  leftIcon={<Check size={16} aria-hidden="true" />}
                  isLoading={isAccepting}
                  disabled={!canAccept || especialistaInactivo || isAccepting || rejectConfirmOpen}
                  onClick={handleAccept}
                >
                  Aceptar
                </Button>
                <Button
                  variant="rechazar"
                  size="sm"
                  className="flex-1 rounded-lg"
                  disabled={isAccepting || rejectConfirmOpen}
                  onClick={() => { setRejectConfirmOpen(true); setRejectError(''); }}
                >
                  Rechazar
                </Button>
              </>
            )}
            {/* Cerrada por la cancelación: no se abre un chat nuevo (nacería cerrado); el que ya existía se puede releer. */}
            {(!isCerradaPorCancelacion || existingChat) && (
              <Button
                variant="chat"
                size="sm"
                className="flex-1 rounded-lg"
                leftIcon={<MessageCircle size={16} />}
                isLoading={isStartingChat}
                disabled={isStartingChat}
                onClick={handleChat}
              >
                {isCerradaPorCancelacion ? 'Ver conversación' : existingChat ? 'Abrir chat' : 'Iniciar chat'}
              </Button>
            )}
          </div>
        </>
      )}

      {hasHistory && (
        <div className="mt-3 pt-3 border-t border-borde-tenue">
          <VersionHistoryAccordion versions={proposal.versionHistory!} compact />
        </div>
      )}
    </Card>
  );
}

// ─── Historial de versiones (compartido) ────────────────────────────────────

function VersionHistoryAccordion({
  versions,
  compact = false,
}: {
  versions: ProposalVersionEntry[];
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className={compact ? '' : 'pt-4 border-t border-borde-suave'}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'flex items-center gap-1.5 font-medium',
          compact
            ? 'text-xs text-texto-tenue hover:text-texto-medio'
            : 'text-sm text-texto-secundario hover:text-texto-cuerpo',
        )}
      >
        <ChevronDown
          size={compact ? 13 : 15}
          className={cn('transition-transform duration-200', open && 'rotate-180')}
        />
        {open ? 'Ocultar historial' : `Historial de versiones (${versions.length})`}
      </button>
      {open && (
        <ul className="mt-2 space-y-2">
          {versions
            .slice()
            .sort((a, b) => b.version - a.version)
            .map((v) => (
              <li
                key={v.version}
                className={cn(
                  'bg-superficie-suave rounded-xl px-4 py-3',
                  compact ? 'text-xs' : 'text-sm',
                )}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-primario-medio text-[10px]">
                    v{v.version}
                  </span>
                  <span className="text-texto-tenue text-[10px]">{formatDateTime(v.creadoEn)}</span>
                </div>
                <div className="font-semibold text-texto">{formatCurrency(v.precio)}</div>
                <div className="text-texto-secundario italic mt-0.5">"{v.mensaje}"</div>
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}

import { useAuthStore } from '@/store/authStore';
import { isTokenExpiringSoon } from '@/lib/jwt';
import type {
  Order,
  User,
  Proposal,
  ProposalWithOrder,
  Chat,
  MessageWithSender,
  NotificationPage,
  Category,
  PersonaResumen,
  ClienteResumen,
  DesenlaceTrabajo,
  CanceladoPor,
  Notificacion,
  OrderStatus,
  FotoPedido,
  EstimacionPrecio,
} from '@/types';

const BASE_URL = import.meta.env.VITE_API_URL as string;

// Con FormData no se pone Content-Type: el navegador arma el multipart con su boundary.
function authHeaders(json = true): HeadersInit {
  const token = useAuthStore.getState().token;
  return {
    ...(json ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

// Error de una respuesta no-ok. message y status como siempre; code y data
// conservan el body del backend (p. ej. code 'LIMITE_PLAN_GRATUITO' con limite,
// usadas y proximaLiberacion) para los casos que necesitan distinguir el error.
export type ApiError = Error & {
  status: number;
  code?: string;
  data?: Record<string, unknown>;
  // 400 de validación: los textos sin repetir (class-validator puede mandar
  // el mismo dos veces). message los trae unidos con saltos de línea.
  messages?: string[];
};

export function isApiError(err: unknown, code?: string): err is ApiError {
  return err instanceof Error && typeof (err as ApiError).status === 'number' && (code === undefined || (err as ApiError).code === code);
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => ({ message: res.statusText }));
    const messages = Array.isArray(body?.message)
      ? [...new Set((body.message as unknown[]).filter((m): m is string => typeof m === 'string'))]
      : undefined;
    const error = new Error(
      (messages ? messages.join('\n') : body?.message) || `Error ${res.status}`,
    ) as ApiError;
    error.status = res.status;
    if (messages) error.messages = messages;
    if (body && typeof body === 'object') {
      error.data = body;
      if (typeof body.code === 'string') error.code = body.code;
    }
    throw error;
  }
  // Un DELETE puede responder sin body (204): no se intenta parsear.
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

// Promesa del refresh en curso, compartida por todas las requests que caen en
// 401 a la vez: así se hace un único POST /auth/refresh. Con refresh tokens
// rotativos, dos refresh en paralelo con el mismo token harían fallar al segundo.
let refreshPromise: Promise<void> | null = null;

// Exportada para que el socket del chat use la misma promesa deduplicada.
export function refreshTokens(): Promise<void> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const refreshToken = useAuthStore.getState().refreshToken;
      if (!refreshToken) {
        const error = new Error('Sesión expirada') as Error & { status: number };
        error.status = 401;
        throw error;
      }
      const res = await fetch(`${BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      const data = await handleResponse<{ accessToken: string; refreshToken: string }>(res);
      useAuthStore.getState().setTokens(data.accessToken, data.refreshToken);
    })().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

let redirectingToLogin = false;

// Motivo del cierre que el login muestra al cargar (sobrevive al replace).
export const MOTIVO_LOGOUT_KEY = 'michamba:motivo-logout';
export type MotivoLogout = 'CUENTA_DESACTIVADA';

// Logout + redirección a /login sin lanzar: la usa también el socket del chat.
export function endSession(motivo?: MotivoLogout): void {
  if (motivo) {
    try {
      sessionStorage.setItem(MOTIVO_LOGOUT_KEY, motivo);
    } catch {
      // Sin sessionStorage (modo privado estricto) solo se pierde el aviso.
    }
  }
  useAuthStore.getState().logout();
  if (!redirectingToLogin) {
    redirectingToLogin = true;
    window.location.replace('/login');
  }
}

function expireSession(): never {
  endSession();
  const error = new Error('Sesión expirada') as Error & { status: number };
  error.status = 401;
  throw error;
}

async function apiFetch<T>(path: string, init: RequestInit = {}, opts: { auth?: boolean } = {}): Promise<T> {
  const auth = opts.auth !== false;
  const json = !(init.body instanceof FormData);
  // headers se arma en cada envío para que el reintento lleve el token renovado.
  const send = () =>
    fetch(`${BASE_URL}${path}`, {
      ...init,
      headers: auth ? authHeaders(json) : init.body && json ? { 'Content-Type': 'application/json' } : undefined,
    });

  // Refresh anticipado: si al access token le quedan menos de 30 s, se renueva
  // antes de mandar la request (misma promesa deduplicada que el camino por 401).
  // Si el refresh falla por otro motivo que 401, se sigue con el token actual y
  // el manejo de 401 de abajo queda como red de seguridad.
  const currentToken = auth ? useAuthStore.getState().token : null;
  if (currentToken && isTokenExpiringSoon(currentToken)) {
    try {
      await refreshTokens();
    } catch (err: any) {
      if (err?.status === 401) expireSession();
    }
  }

  const sentToken = auth ? useAuthStore.getState().token : null;
  const res = await send();
  // Sin token enviado (visitante) un 401 es un error común, no una sesión vencida.
  if (res.status !== 401 || !sentToken) return handleResponse<T>(res);

  // Si otra request ya renovó el token mientras esta estaba en vuelo,
  // se reintenta directo con el nuevo, sin un segundo refresh.
  if (useAuthStore.getState().token === sentToken) {
    try {
      await refreshTokens();
    } catch (err: any) {
      if (err?.status === 401) expireSession();
      throw err;
    }
  }

  // Un único reintento: si vuelve a dar 401 no se intenta otro refresh.
  const retry = await send();
  if (retry.status === 401) expireSession();
  return handleResponse<T>(retry);
}

// Reglas del backend para nombre, apellido y contraseña (registro y Perfil).
export const LIMITES_NOMBRE = { max: 60 } as const;
export const LIMITES_PASSWORD = { min: 8, max: 72 } as const;

// Reglas de la contraseña en el orden en que se muestran. Letra: cualquier
// letra Unicode (tildes y ñ incluidas), como valida el backend.
export function reglasPassword(password: string) {
  return [
    { id: 'largo', texto: `Entre ${LIMITES_PASSWORD.min} y ${LIMITES_PASSWORD.max} caracteres`, ok: password.length >= LIMITES_PASSWORD.min && password.length <= LIMITES_PASSWORD.max },
    { id: 'letra', texto: 'Al menos una letra', ok: /\p{L}/u.test(password) },
    { id: 'numero', texto: 'Al menos un número', ok: /\d/.test(password) },
  ];
}

// Sin repetirPassword ni campos extra: el backend responde 400 con cualquier otro campo.
export async function register(datos: { nombre: string; apellido: string; email: string; password: string; rol: string }) {
  const { nombre, apellido, email, password, rol } = datos;
  return apiFetch<{ id: string; nombre: string; email: string; rol: string }>(
    '/auth/register',
    {
      method: 'POST',
      body: JSON.stringify({ nombre: nombre.trim(), apellido: apellido.trim(), email: email.trim(), password, rol }),
    },
    { auth: false },
  );
}

export async function login(email: string, password: string) {
  const data = await apiFetch<{ accessToken: string; refreshToken: string; user: User }>(
    '/auth/login',
    { method: 'POST', body: JSON.stringify({ email, password }) },
    { auth: false },
  );
  useAuthStore.getState().setAuth(data.user, data.accessToken, data.refreshToken);
  return data;
}

export async function getMyOrders() {
  return apiFetch<Order[]>('/orders/mine');
}

export async function getOrders(filtros?: { categoriaId?: string; estado?: string }) {
  const params = new URLSearchParams();
  if (filtros?.categoriaId) params.set('categoriaId', filtros.categoriaId);
  if (filtros?.estado) params.set('estado', filtros.estado);
  const query = params.toString() ? `?${params}` : '';
  return apiFetch<Order[]>(`/orders${query}`);
}

// ── Feed del especialista (GET /orders/feed, solo ESPECIALISTA) ──
// alcance 'mios': pedidos de sus oficios (categoriaIds tiene que ser un subconjunto
// de sus oficios). 'otros': rubros que NO son suyos, solo para mirar. Si
// categoriaIds no cumple la regla del alcance, el backend responde 400.

export type AlcanceFeed = 'mios' | 'otros';

export interface PedidoFeed extends Order {
  cliente?: ClienteResumen;
  _count?: { propuestas: number };
  puedeProponer: boolean;
  // Queda en true aunque todas sus propuestas en el pedido hayan terminado
  // (p. ej. se retiró después de aceptado): no sirve para bloquear una nueva.
  yaPropuse: boolean;
  // Miniatura de la primera foto, o null. Opcional por tolerancia.
  fotoPortada?: string | null;
  cantidadFotos?: number;
}

export interface FeedResponse {
  alcance: AlcanceFeed;
  oficios: Category[];
  // true si el especialista no cargó oficios; en 'mios' los pedidos vienen vacíos.
  sinOficios: boolean;
  pedidos: PedidoFeed[];
}

export async function getFeed(params: { alcance?: AlcanceFeed; categoriaIds?: string[]; barrio?: string } = {}) {
  const query = new URLSearchParams();
  if (params.alcance) query.set('alcance', params.alcance);
  if (params.categoriaIds?.length) query.set('categoriaIds', params.categoriaIds.join(','));
  if (params.barrio) query.set('barrio', params.barrio);
  const qs = query.toString();
  return apiFetch<FeedResponse>(`/orders/feed${qs ? `?${qs}` : ''}`);
}

// tipoTrabajo: el chip elegido. Sin chip se omite (el backend rechaza "").
export async function createOrder(
  titulo: string,
  descripcion: string,
  categoriaId: string,
  barrio: string,
  tipoTrabajo?: string | null,
) {
  return apiFetch<Order>('/orders', {
    method: 'POST',
    body: JSON.stringify({ titulo, descripcion, categoriaId, barrio, ...(tipoTrabajo ? { tipoTrabajo } : {}) }),
  });
}

// Solo CLIENTE y ADMIN (403 para el especialista). 400 sin categoría o si no existe.
export async function getEstimacion(categoriaId: string, tipoTrabajo?: string | null) {
  const q = new URLSearchParams({ categoriaId });
  if (tipoTrabajo) q.set('tipoTrabajo', tipoTrabajo);
  return apiFetch<EstimacionPrecio>(`/orders/estimacion?${q}`);
}

export interface UsuarioAdmin {
  id: string;
  nombre: string;
  // Opcional por tolerancia con respuestas viejas.
  apellido?: string;
  email: string;
  rol: string;
  createdAt: string;
  // ESPECIALISTA: su plan; CLIENTE y ADMIN: null. Opcional por tolerancia.
  plan?: PlanEspecialista | null;
  // false: desactivado (sigue en la lista). Ausente se toma como activo.
  activo?: boolean;
  // ESPECIALISTA: sus rubros; el resto, []. Opcional por tolerancia.
  oficios?: { id: string; nombre: string }[];
  // Plus cancelado y todavía vigente: premiumHasta es el fin. Opcionales por tolerancia.
  premiumCancelado?: boolean;
  premiumHasta?: string | null;
  // Igual a createdAt: sin actividad registrada (la auditoría arrancó el 06/12).
  ultimaActividad?: string;
}

// ── Ficha de un usuario (GET /admin/usuarios/:id, solo ADMIN) ──
// La forma cambia según el rol: CLIENTE trae pedidos y reseñas recibidas;
// ESPECIALISTA, perfil, documentos, cupo, reputación, reseñas y propuestas;
// ADMIN, solo los datos base. 404 "Usuario no encontrado".

export interface ResenaFicha {
  id: string;
  puntuacion: number;
  comentario: string | null;
  desenlace: DesenlaceTrabajo | null;
  creadoEn: string;
  pedido: { id: string; titulo: string };
  // Quién la escribió: el especialista (ficha de un cliente) o el cliente (ficha de un especialista).
  especialista?: { id: string; nombre: string; apellido: string };
  cliente?: { id: string; nombre: string; apellido: string };
  // Las ocultas no cuentan en el promedio.
  oculta: boolean;
  ocultaEn: string | null;
  motivoOcultamiento: string | null;
}

export interface PedidoFicha {
  id: string;
  titulo: string;
  tipoTrabajo: string | null;
  estado: OrderStatus;
  canceladoPor: CanceladoPor | null;
  createdAt: string;
  categoria: { id: string; nombre: string };
  cantidadPropuestas: number;
}

export interface DocumentoFicha {
  id: string;
  tipo: TipoVerificacion;
  estado: EstadoVerificacion;
  motivoRechazo: string | null;
  createdAt: string;
  revisadoEn: string | null;
}

export interface FichaUsuario {
  id: string;
  nombre: string;
  apellido: string;
  email: string;
  telefono: string | null;
  barrio: string | null;
  rol: string;
  activo: boolean;
  fotoUrl: string | null;
  createdAt: string;
  plan: PlanEspecialista | null;
  ultimaActividad: string;
  // CLIENTE
  pedidos?: PedidoFicha[];
  // CLIENTE y ESPECIALISTA
  reputacion?: { promedio: number | null; cantidad: number };
  resenasRecibidas?: ResenaFicha[];
  // ESPECIALISTA
  oficios?: { id: string; nombre: string }[];
  especialidad?: string | null;
  experiencia?: string | null;
  descripcion?: string | null;
  docVerificado?: boolean;
  documentos?: DocumentoFicha[];
  cupo?: CupoPropuestas;
  // Estado del Plus (null para CLIENTE y ADMIN). Opcionales por tolerancia.
  premium?: EstadoPremium | null;
  premiumCancelado?: boolean;
  premiumHasta?: string | null;
  propuestasPorEstado?: Partial<Record<'PENDIENTE' | 'ACEPTADA' | 'RECHAZADA' | 'RETIRADA' | 'CANCELADA', number>>;
  trabajosFinalizados?: number;
}

export async function getFichaUsuario(id: string) {
  return apiFetch<FichaUsuario>(`/admin/usuarios/${encodeURIComponent(id)}`);
}

// "hace 2 horas", o null si no hay actividad registrada (igual a createdAt).
export function actividadDe(u: { createdAt: string; ultimaActividad?: string }): string | null {
  if (!u.ultimaActividad) return null;
  return new Date(u.ultimaActividad).getTime() === new Date(u.createdAt).getTime() ? null : u.ultimaActividad;
}

export async function getUsuarios() {
  return apiFetch<UsuarioAdmin[]>('/admin/usuarios');
}

// cambio false: ya estaba en ese estado. 403 si es un admin o la propia
// cuenta; 404 si no existe. Al desactivar, el backend corta sus sesiones.
export async function setUsuarioActivo(id: string, activo: boolean) {
  return apiFetch<{ id: string; activo: boolean; cambio: boolean; message: string }>(
    `/admin/usuarios/${id}/activo`,
    { method: 'PATCH', body: JSON.stringify({ activo }) },
  );
}

// 201 con la notificación creada (tipo AVISO_ADMIN). mensaje de 1 a 1000.
// 403 si es un ADMIN o la propia cuenta; 409 code USUARIO_INACTIVO si está desactivado.
export const LIMITE_AVISO = 1000;

export async function enviarAviso(usuarioId: string, mensaje: string) {
  return apiFetch<Notificacion>(`/admin/usuarios/${usuarioId}/aviso`, {
    method: 'POST',
    body: JSON.stringify({ mensaje: mensaje.trim() }),
  });
}

// ── Pedidos (solo ADMIN) ──
// Orden: más nuevo primero; nextCursor null en la última página. Incluye los
// pedidos de clientes desactivados. El detalle sigue en GET /orders/:id.

export interface PedidoAdmin {
  id: string;
  titulo: string;
  barrio: string;
  estado: OrderStatus;
  costoAproximado: number | null;
  createdAt: string;
  updatedAt: string;
  canceladoPor: CanceladoPor | null;
  motivoCancelacion: string | null;
  canceladoEn: string | null;
  categoria: Category;
  cliente: { id: string; nombre: string; apellido: string; email: string; activo: boolean };
  propuestas: { total: number; pendientes: number };
  // Fotos visibles. Opcional por tolerancia.
  cantidadFotos?: number;
}

export interface FiltrosPedidosAdmin {
  estados?: OrderStatus[];
  categoriaId?: string;
  // Título y descripción, nombre, apellido y email del cliente. Hasta 100.
  q?: string;
  clienteActivo?: boolean;
  limit?: number;
  cursor?: string;
}

export async function getAdminPedidos(f: FiltrosPedidosAdmin = {}) {
  const params = new URLSearchParams({ limit: String(f.limit ?? 20) });
  if (f.estados?.length) params.set('estado', f.estados.join(','));
  if (f.categoriaId) params.set('categoriaId', f.categoriaId);
  if (f.q?.trim()) params.set('q', f.q.trim().slice(0, 100));
  if (f.clienteActivo !== undefined) params.set('clienteActivo', String(f.clienteActivo));
  if (f.cursor) params.set('cursor', f.cursor);
  return apiFetch<{ items: PedidoAdmin[]; nextCursor: string | null }>(`/admin/pedidos?${params}`);
}

export const LIMITES_BAJA = { min: 10, max: 500 } as const;

// Solo pedidos ABIERTO. motivo de 10 a 500: lo ven el cliente y el admin; los
// especialistas no. 409 code PEDIDO_NO_ABIERTO.
export async function darDeBajaPedido(pedidoId: string, motivo: string) {
  return apiFetch<{
    id: string;
    estado: OrderStatus;
    canceladoPor: CanceladoPor;
    motivoCancelacion: string;
    canceladoEn: string;
    propuestasCanceladas: number;
  }>(`/admin/pedidos/${pedidoId}/baja`, {
    method: 'PATCH',
    body: JSON.stringify({ motivo: motivo.trim() }),
  });
}

// ── Auditoría (solo ADMIN) ──
// Orden: más nuevo primero. Para la página siguiente se pasa el nextCursor
// (null en la última). El backend no arma frases: ver src/lib/auditoria.ts.

export const ACCIONES_AUDITORIA = [
  'USUARIO_REGISTRADO',
  'LOGIN',
  'LOGIN_FALLIDO',
  'LOGIN_BLOQUEADO',
  'OFICIOS_CARGADOS',
  'PEDIDO_CREADO',
  'PEDIDO_EDITADO',
  'PEDIDO_CANCELADO',
  'PEDIDO_DADO_DE_BAJA',
  'PEDIDO_FINALIZADO',
  'FOTO_SUBIDA',
  'FOTO_BORRADA',
  'FOTO_MODERADA',
  'TRABAJO_ABANDONADO',
  'PROPUESTA_DESISTIDA',
  'PROPUESTA_ENVIADA',
  'PROPUESTA_EDITADA',
  'PROPUESTA_RETIRADA',
  'PROPUESTA_RECHAZADA',
  'PROPUESTA_REACTIVADA',
  'PROPUESTA_ACEPTADA',
  'RESENA_CREADA',
  'RESENA_OCULTADA',
  'RESENA_MOSTRADA',
  'SOLICITUD_CREADA',
  'SOLICITUD_CANCELADA',
  'SOLICITUD_APROBADA',
  'SOLICITUD_RECHAZADA',
  'DOCUMENTO_SUBIDO',
  'DOCUMENTO_BORRADO',
  'DOCUMENTO_REVISADO',
  'DOCUMENTO_VISTO',
  'REPORTE_CREADO',
  'REPORTE_REVISADO',
  'PLAN_CAMBIADO',
  'PREMIUM_CANCELADO',
  'PREMIUM_REANUDADO',
  'PLAN_VENCIDO',
  'USUARIO_DESACTIVADO',
  'USUARIO_REACTIVADO',
  'AVISO_ENVIADO',
] as const;

export type AccionAuditoria = (typeof ACCIONES_AUDITORIA)[number];

export type EntidadAuditoria = 'USUARIO' | 'PEDIDO' | 'PROPUESTA' | 'CALIFICACION' | 'SOLICITUD' | 'ADJUNTO' | 'REPORTE' | 'FOTO';

// Usuario inexistente: nombre, apellido, rol y activo en null y eliminado true
// (en actor, el rol sale del snapshot del momento de la acción).
export interface UsuarioAuditoria {
  id: string;
  nombre: string | null;
  apellido: string | null;
  rol: string | null;
  activo: boolean | null;
  eliminado: boolean;
}

export interface ItemAuditoria {
  id: string;
  // string y no AccionAuditoria: una acción nueva del backend no rompe la lista.
  accion: AccionAuditoria | (string & {});
  entidad: EntidadAuditoria | (string & {});
  entidadId: string | null;
  createdAt: string;
  // null: lo hizo el sistema (PLAN_VENCIDO, Tanda K). Se muestra "Sistema".
  actor: UsuarioAuditoria | null;
  pedido: { id: string; titulo: string | null; eliminado: boolean } | null;
  // Solo si entidad es USUARIO.
  usuarioAfectado: UsuarioAuditoria | null;
  // Ids de usuario de la metadata, resueltos por clave (clienteId, especialistaId,
  // solicitanteId, reportadoId) y especialistasRechazados como array.
  usuarios?: {
    clienteId?: UsuarioAuditoria;
    especialistaId?: UsuarioAuditoria;
    solicitanteId?: UsuarioAuditoria;
    reportadoId?: UsuarioAuditoria;
    especialistasRechazados?: UsuarioAuditoria[];
    // PEDIDO_CANCELADO de un ABIERTO y PEDIDO_DADO_DE_BAJA.
    especialistasAfectados?: UsuarioAuditoria[];
    // PROPUESTA_DESISTIDA y TRABAJO_ABANDONADO (Tanda N).
    especialistasRevividos?: UsuarioAuditoria[];
  } | null;
  metadata: Record<string, unknown> | null;
}

export interface PaginaAuditoria {
  items: ItemAuditoria[];
  nextCursor: string | null;
}

export interface FiltrosAuditoria {
  cursor?: string;
  limit?: number;
  acciones?: string[];
  // ISO, inclusive.
  desde?: string;
  hasta?: string;
}

function queryAuditoria(f: FiltrosAuditoria) {
  const params = new URLSearchParams({ limit: String(f.limit ?? 20) });
  if (f.cursor) params.set('cursor', f.cursor);
  if (f.acciones?.length) params.set('accion', f.acciones.join(','));
  if (f.desde) params.set('desde', f.desde);
  if (f.hasta) params.set('hasta', f.hasta);
  return params.toString();
}

export async function getAuditoria(f: FiltrosAuditoria = {}) {
  return apiFetch<PaginaAuditoria>(`/admin/auditoria?${queryAuditoria(f)}`);
}

// Lo que hizo, lo hecho sobre su cuenta y lo que lo menciona. No da 404.
export async function getAuditoriaUsuario(usuarioId: string, f: FiltrosAuditoria = {}) {
  return apiFetch<PaginaAuditoria>(`/admin/usuarios/${usuarioId}/auditoria?${queryAuditoria(f)}`);
}

export async function getAuditoriaPedido(pedidoId: string, f: FiltrosAuditoria = {}) {
  return apiFetch<PaginaAuditoria>(`/admin/pedidos/${pedidoId}/auditoria?${queryAuditoria(f)}`);
}

export async function updatePlanUsuario(id: string, plan: PlanEspecialista) {
  // solicitudPlanCancelada: id de la solicitud de Premium pendiente que se canceló sola, o null.
  return apiFetch<{ id: string; plan: PlanEspecialista; solicitudPlanCancelada?: string | null }>(`/admin/usuarios/${id}/plan`, {
    method: 'PATCH',
    body: JSON.stringify({ plan }),
  });
}

export async function getCategories() {
  return apiFetch<{ id: string; nombre: string }[]>('/categories', {}, { auth: false });
}

// Tanda N2: versionVista es la versión que el cliente tiene en pantalla (la "v2" de
// la tarjeta o del panel del chat). Si el especialista la editó después, 409
// PROPUESTA_ACTUALIZADA y no se acepta nada (ver propuestaActualizada).
export async function acceptProposal(id: string, versionVista: number | null | undefined) {
  return apiFetch<{ id: string; estado: string; pedidoId?: string }>(`/proposals/${id}/accept`, {
    method: 'PATCH',
    body: JSON.stringify(versionVista != null ? { versionVista } : {}),
  });
}

// El 409 PROPUESTA_ACTUALIZADA de acceptProposal, con los datos vigentes que trae en
// data.propuesta. null si el error es otro.
export function propuestaActualizada(err: unknown): { version?: number; precio?: number } | null {
  if (!isApiError(err, 'PROPUESTA_ACTUALIZADA')) return null;
  const p = (err.data?.propuesta ?? {}) as { version?: unknown; precio?: unknown };
  return {
    version: typeof p.version === 'number' ? p.version : undefined,
    precio: typeof p.precio === 'number' ? p.precio : undefined,
  };
}

export async function updateProposal(id: string, precio: number, mensaje: string) {
  return apiFetch<Proposal>(`/proposals/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ precio, mensaje }),
  });
}

export async function updateProposalStatus(id: string, estado: string) {
  return apiFetch<Proposal>(`/proposals/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ estado }),
  });
}

// RETIRADA -> PENDIENTE. Devuelve la propuesta con el mismo formato que la edición.
// 409 si ya no se puede reactivar (el mensaje viene del backend).
export async function reactivarPropuesta(id: string) {
  return apiFetch<Proposal>(`/proposals/${id}/reactivar`, { method: 'PATCH' });
}

export async function getProposalsByOrder(orderId: string) {
  return apiFetch<Proposal[]>(`/proposals?orderId=${orderId}`);
}

export async function createReport(chatId: string, motivo: string) {
  return apiFetch<{ id: string }>('/reports', {
    method: 'POST',
    body: JSON.stringify({ chatId, motivo }),
  });
}

export async function getChatByOrder(orderId: string) {
  return apiFetch<Chat[]>(`/chats/order/${orderId}`);
}

export async function getChats() {
  return apiFetch<Chat[]>('/chats');
}

export async function getChat(chatId: string) {
  return apiFetch<Chat>(`/chats/${chatId}`);
}

export async function createChat(pedidoId: string, especialistaId: string) {
  return apiFetch<Chat>('/chats', {
    method: 'POST',
    body: JSON.stringify({ pedidoId, especialistaId }),
  });
}

export async function getChatMessages(chatId: string) {
  return apiFetch<MessageWithSender[]>(`/chats/${chatId}/messages`);
}

export async function createProposal(orderId: string, precio: number, mensaje: string) {
  return apiFetch<{ id: string }>('/proposals', {
    method: 'POST',
    body: JSON.stringify({ orderId, precio, mensaje }),
  });
}

// El ESPECIALISTA recibe solo sus propias propuestas (puede tener más de una si
// se retiró después de aceptado y volvió a proponer) y cliente.calificacion; un
// CLIENTE que no es el dueño recibe 403.
// solicitudPendiente: solo para el cliente dueño (cambio de rubro en revisión o null).
export type OrderDetalle = Order & {
  propuestas?: Proposal[];
  cliente?: ClienteResumen;
  solicitudPendiente?: Solicitud | null;
};

export async function getOrder(id: string) {
  return apiFetch<OrderDetalle>(`/orders/${id}`);
}

export async function getMyProposals() {
  return apiFetch<ProposalWithOrder[]>('/proposals/mine');
}

// ABIERTO: el CLIENTE dueño puede cancelar sin motivo (hasta 500); sus propuestas
// PENDIENTE quedan CANCELADA sin desenlace. EN_PROGRESO: motivo obligatorio (400 sin él).
// 409 "El pedido ya no está abierto" si lo aceptaron o cancelaron en el medio.
export async function cancelOrder(orderId: string, motivo?: string) {
  const texto = motivo?.trim();
  return apiFetch<{ estado: string }>(`/orders/${orderId}/cancel`, {
    method: 'PATCH',
    body: JSON.stringify(texto ? { motivo: texto } : {}),
  });
}

// Tanda N. Solo el CLIENTE dueño, con el pedido EN_PROGRESO: desiste de la
// propuesta aceptada (queda CANCELADA, desenlace CANCELADO_POR_CLIENTE), el pedido
// vuelve a ABIERTO y las rechazadas automáticamente vuelven a PENDIENTE.
// Motivo obligatorio (hasta 500). 409 si el pedido ya no está en progreso.
export async function reabrirPedido(orderId: string, motivo: string) {
  return apiFetch<{ estado: string }>(`/orders/${orderId}/reabrir`, {
    method: 'PATCH',
    body: JSON.stringify({ motivo: motivo.trim() }),
  });
}

// Límites del backend (se recortan y no pueden quedar vacíos).
export const LIMITES_PEDIDO = { titulo: 120, descripcion: 2000, barrio: 60 } as const;

export interface EdicionPedido {
  titulo?: string;
  descripcion?: string;
  barrio?: string;
  // Chip de "Trabajos comunes". null: lo borra. Nunca "" (400).
  tipoTrabajo?: string | null;
}

// Solo el CLIENTE dueño, con el pedido ABIERTO y sin propuestas PENDIENTE.
// 409 code PEDIDO_CON_PROPUESTAS (data.pendientes) o PEDIDO_NO_ABIERTO; 400 sin cambios.
// El rubro no va acá: sigue por solicitud.
export async function editarPedido(orderId: string, cambios: EdicionPedido) {
  return apiFetch<Order & { categoria?: Category }>(`/orders/${orderId}`, {
    method: 'PATCH',
    body: JSON.stringify(cambios),
  });
}

// ── Fotos de un pedido ──
// Solo el CLIENTE dueño, con el pedido ABIERTO y sin propuestas PENDIENTE (la
// misma regla que editar). Una por request y en serie. 409 code FOTOS_LIMITE,
// PEDIDO_CON_PROPUESTAS o PEDIDO_NO_ABIERTO; 413 si pasa los 5 MB.

export const LIMITE_FOTOS_PEDIDO = 5;

export async function subirFotoPedido(pedidoId: string, archivo: Blob, nombre: string) {
  const form = new FormData();
  form.append('archivo', archivo, nombre);
  return apiFetch<FotoPedido>(`/orders/${pedidoId}/fotos`, { method: 'POST', body: form });
}

// 503 si Cloudinary falla: la foto queda.
export async function borrarFotoPedido(pedidoId: string, fotoId: string) {
  return apiFetch<{ id: string; eliminada: boolean }>(`/orders/${pedidoId}/fotos/${fotoId}`, { method: 'DELETE' });
}

export const LIMITE_MOTIVO_FOTO = 500;

// Solo ADMIN, en cualquier estado del pedido. Borra el archivo y le avisa al
// cliente con el motivo (FOTO_QUITADA). 409 code FOTO_YA_QUITADA.
export async function quitarFotoAdmin(fotoId: string, motivo: string) {
  return apiFetch<{ id: string; pedidoId: string; estado: string; motivoModeracion: string; moderadaEn: string }>(
    `/admin/fotos/${fotoId}`,
    { method: 'PATCH', body: JSON.stringify({ motivo: motivo.trim() }) },
  );
}

export interface ReportUser {
  id: string;
  nombre: string;
  apellido: string;
  email: string;
  rol: string;
}

export interface Report {
  id: string;
  motivo: string;
  revisado: boolean;
  creadoEn: string;
  reportante: ReportUser;
  reportado: ReportUser;
  chat: { id: string };
  pedido: { id: string; titulo: string };
}

export async function getReports() {
  return apiFetch<Report[]>('/reports');
}

export async function toggleReportRevisado(id: string) {
  return apiFetch<Report>(`/reports/${id}/revisado`, { method: 'PATCH' });
}

// Reseña de un cliente en el perfil público del especialista.
export interface Calificacion {
  puntuacion: number;
  comentario: string | null;
  // Opcional por tolerancia; las reseñas viejas del backend nuevo lo traen.
  desenlace?: DesenlaceTrabajo | null;
  creadoEn: string;
  cliente: { nombre: string; apellido: string };
}

export interface Me {
  id: string;
  nombre: string;
  apellido: string;
  email: string;
  telefono: string;
  barrio: string;
  rol: string;
  verificado: boolean;
  descripcion?: string;
  especialidad?: string;
  experiencia?: string;
  // Solo vienen para ESPECIALISTA; CLIENTE y ADMIN no los reciben.
  // plan es el efectivo: si el Plus cancelado ya venció, viene GRATUITO.
  plan?: PlanEspecialista;
  cupo?: CupoPropuestas;
  premium?: EstadoPremium;
  fotoUrl?: string | null; // para todos los roles
  // oficios y docVerificado: solo ESPECIALISTA.
  oficios?: { id: string; nombre: string }[]; // ordenados por nombre
  docVerificado?: boolean;
  // Solo ESPECIALISTA: su pedido de cambio de oficios en revisión, o null.
  solicitudOficios?: Solicitud | null;
  // Solo ESPECIALISTA: su pedido de pasar a Premium en revisión, o null.
  solicitudPlan?: Solicitud | null;
}

export type PlanEspecialista = 'GRATUITO' | 'PREMIUM';

// Estado del plan Plus (Tanda K). Fechas ISO en UTC.
// Plus activo: cancelado false y proximaRenovacion con fecha.
// Plus cancelado: cancelado true y premiumHasta con el fin del período.
export interface EstadoPremium {
  premiumDesde: string | null;
  cancelado: boolean;
  canceladoEn: string | null;
  premiumHasta: string | null;
  proximaRenovacion: string | null;
}

export interface EstadoPremiumConPlan extends EstadoPremium {
  plan: PlanEspecialista;
}

// Solo ESPECIALISTA. 409 NO_ES_PREMIUM o PREMIUM_YA_CANCELADO (message listo para mostrar).
export async function cancelarPremium() {
  return apiFetch<EstadoPremiumConPlan>('/usuarios/me/premium/cancelar', { method: 'POST' });
}

// Solo ESPECIALISTA. 409 PREMIUM_NO_CANCELADO, PREMIUM_VENCIDO o NO_ES_PREMIUM.
export async function reanudarPremium() {
  return apiFetch<EstadoPremiumConPlan>('/usuarios/me/premium/reanudar', { method: 'POST' });
}

// Propuestas nuevas en los últimos 30 días (ventana móvil).
// PREMIUM: limite null. proximaLiberacion es ISO, o null si no hay nada por liberar.
export interface CupoPropuestas {
  usadas: number;
  limite: number | null;
  proximaLiberacion: string | null;
}

export interface PerfilEspecialista {
  id: string;
  nombre: string;
  apellido: string;
  descripcion?: string;
  especialidad?: string;
  experiencia?: string;
  fotoUrl?: string | null;
  oficios?: { id: string; nombre: string }[];
  docVerificado?: boolean;
  // Solo trabajos con desenlace FINALIZADO (antes era el total de reseñas).
  totalTrabajosFinalizados: number;
  // Total de reseñas, incluidas las de trabajos cortados.
  cantidadCalificaciones?: number;
  promedioPuntuacion: number | null;
  calificaciones: Calificacion[];
  // false: cuenta desactivada (el perfil sigue respondiendo 200). Ausente = activo.
  activo?: boolean;
}

export async function finalizarPedido(id: string, puntuacion: number, comentario: string) {
  return apiFetch<{ id: string; puntuacion: number; comentario: string }>(`/orders/${id}/finalizar`, {
    method: 'PATCH',
    body: JSON.stringify({ puntuacion, comentario }),
  });
}

export async function getPerfilEspecialista(id: string) {
  return apiFetch<PerfilEspecialista>(`/especialistas/${id}/perfil`, {}, { auth: false });
}

// ── Calificaciones en las dos direcciones ──
// La dirección la pone el backend según el rol de quien escribe.

export interface CalificacionCreada {
  id: string;
  pedidoId: string;
  propuestaId: string;
  clienteId: string;
  especialistaId: string;
  direccion: 'CLIENTE_A_ESPECIALISTA' | 'ESPECIALISTA_A_CLIENTE';
  desenlace: DesenlaceTrabajo;
  puntuacion: number;
  comentario: string | null;
  creadoEn: string;
}

// 409 code CALIFICACION_DUPLICADA (ya reseñó) o CALIFICACION_NO_DISPONIBLE
// (la propuesta no terminó); 403 si no participó del trabajo.
export async function crearCalificacion(propuestaId: string, puntuacion: number, comentario?: string) {
  const texto = comentario?.trim();
  return apiFetch<CalificacionCreada>('/calificaciones', {
    method: 'POST',
    body: JSON.stringify(texto ? { propuestaId, puntuacion, comentario: texto } : { propuestaId, puntuacion }),
  });
}

// Trabajos terminados que el usuario todavía no reseñó. contraparte: para el
// cliente es el especialista y al revés. chatId null si nunca se abrió el chat.
export interface CalificacionPendiente {
  propuestaId: string;
  desenlace: DesenlaceTrabajo;
  desenlaceEn: string;
  pedido: { id: string; titulo: string };
  contraparte: PersonaResumen;
  chatId: string | null;
}

export async function getCalificacionesPendientes() {
  return apiFetch<CalificacionPendiente[]>('/calificaciones/pendientes');
}

// Solo ESPECIALISTA y ADMIN: un CLIENTE recibe 403 aunque pida su propio id.
export interface CalificacionesCliente {
  clienteId: string;
  promedio: number | null;
  cantidad: number;
  calificaciones: {
    id: string;
    puntuacion: number;
    comentario: string | null;
    desenlace: DesenlaceTrabajo;
    creadoEn: string;
    especialista: PersonaResumen;
  }[];
}

export async function getCalificacionesCliente(clienteId: string) {
  return apiFetch<CalificacionesCliente>(`/clientes/${clienteId}/calificaciones`);
}

// ── Moderación de reseñas (solo ADMIN) ──
// Una reseña oculta sale del perfil público y de todos los promedios, pero
// sigue existiendo: su autor no puede escribir otra para el mismo trabajo.

export type DireccionResena = 'CLIENTE_A_ESPECIALISTA' | 'ESPECIALISTA_A_CLIENTE';

export interface ResenaAdmin {
  id: string;
  pedidoId: string;
  propuestaId: string;
  direccion: DireccionResena;
  desenlace: DesenlaceTrabajo;
  puntuacion: number;
  comentario: string | null;
  creadoEn: string;
  oculta: boolean;
  ocultaEn: string | null;
  ocultaPorId: string | null;
  motivoOcultamiento: string | null;
  pedido: { id: string; titulo: string };
  cliente: { id: string; nombre: string; apellido: string; activo: boolean };
  especialista: { id: string; nombre: string; apellido: string; activo: boolean };
}

export interface FiltrosResenasAdmin {
  direccion?: DireccionResena;
  oculta?: boolean;
  cursor?: string;
  limit?: number;
}

export const LIMITE_MOTIVO_OCULTAR = 500;

export async function getResenasAdmin(f: FiltrosResenasAdmin = {}) {
  const params = new URLSearchParams({ limit: String(f.limit ?? 20) });
  if (f.direccion) params.set('direccion', f.direccion);
  if (f.oculta !== undefined) params.set('oculta', String(f.oculta));
  if (f.cursor) params.set('cursor', f.cursor);
  return apiFetch<{ items: ResenaAdmin[]; nextCursor: string | null }>(`/admin/calificaciones?${params}`);
}

// Motivo obligatorio (1 a 500): lo recibe el autor en la notificación RESENA_OCULTADA.
// 409 code RESENA_YA_OCULTA.
export async function ocultarResena(id: string, motivo: string) {
  return apiFetch<ResenaAdmin>(`/admin/calificaciones/${id}/ocultar`, {
    method: 'PATCH',
    body: JSON.stringify({ motivo: motivo.trim() }),
  });
}

// Sin notificación. 409 code RESENA_NO_OCULTA.
export async function mostrarResena(id: string) {
  return apiFetch<ResenaAdmin>(`/admin/calificaciones/${id}/mostrar`, { method: 'PATCH' });
}

// Notificaciones: ordenadas de la más nueva a la más vieja. Para la página
// siguiente se pasa el nextCursor de la anterior (null cuando no hay más).
export async function getNotifications(cursor?: string, limit = 20) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (cursor) params.set('cursor', cursor);
  return apiFetch<NotificationPage>(`/notifications?${params}`);
}

export async function getUnreadCount() {
  return apiFetch<{ count: number }>('/notifications/unread-count');
}

// La respuesta de los PATCH no se usa: el store ya aplicó el cambio.
export async function markNotificationRead(id: string) {
  return apiFetch<unknown>(`/notifications/${id}/read`, { method: 'PATCH' });
}

export async function markAllNotificationsRead() {
  return apiFetch<unknown>('/notifications/read-all', { method: 'PATCH' });
}

export async function getMe() {
  return apiFetch<Me>('/usuarios/me');
}

// categoriaIds: sin oficios cargados se aplica directo (primera carga); la misma
// lista responde 200; una lista distinta con oficios ya cargados responde 409
// code OFICIOS_REQUIEREN_APROBACION y no guarda nada (va por crearSolicitud).
export async function updateMe(body: {
  // Con trim, 1 a 60; en blanco da 400.
  nombre?: string;
  apellido?: string;
  telefono?: string;
  barrio?: string;
  descripcion?: string;
  especialidad?: string;
  experiencia?: string;
  categoriaIds?: string[];
}) {
  return apiFetch<Me>('/usuarios/me', {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

// ── Foto de perfil (ESPECIALISTA y CLIENTE). Ambas devuelven lo mismo que getMe. ──

export async function subirFoto(archivo: Blob, nombre = 'foto.jpg') {
  const form = new FormData();
  form.append('archivo', archivo, nombre);
  return apiFetch<Me>('/usuarios/me/foto', { method: 'POST', body: form });
}

export async function borrarFoto() {
  return apiFetch<Me>('/usuarios/me/foto', { method: 'DELETE' });
}

// ── Documentación de verificación ──

export type TipoVerificacion = 'DNI' | 'MATRICULA' | 'CERTIFICADO' | 'OTRO';
export type EstadoVerificacion = 'PENDIENTE' | 'APROBADO' | 'RECHAZADO';

export interface Verificacion {
  id: string;
  tipo: TipoVerificacion;
  formato: string;
  bytes: number;
  nombreOriginal: string;
  estado: EstadoVerificacion;
  motivoRechazo: string | null;
  createdAt: string;
}

export interface VerificacionAdmin extends Verificacion {
  especialistaId: string;
  nombre: string;
  apellido: string;
}

export interface UrlFirmada {
  url: string;
  expiraEn: string;
}

// 409 code VERIFICACION_LIMITE si ya tiene 5 activos.
export async function subirVerificacion(archivo: File, tipo: TipoVerificacion) {
  const form = new FormData();
  form.append('tipo', tipo);
  form.append('archivo', archivo);
  return apiFetch<Verificacion>('/usuarios/me/verificaciones', { method: 'POST', body: form });
}

export async function getMisVerificaciones() {
  return apiFetch<Verificacion[]>('/usuarios/me/verificaciones');
}

export async function getUrlVerificacion(id: string) {
  return apiFetch<UrlFirmada>(`/usuarios/me/verificaciones/${id}/url`);
}

// 409 code VERIFICACION_APROBADA si ya fue aprobado.
export async function borrarVerificacion(id: string) {
  return apiFetch<unknown>(`/usuarios/me/verificaciones/${id}`, { method: 'DELETE' });
}

// ── Revisión del admin ──

export async function getVerificacionesAdmin(estado: EstadoVerificacion = 'PENDIENTE') {
  return apiFetch<VerificacionAdmin[]>(`/admin/verificaciones?estado=${estado}`);
}

export async function getUrlVerificacionAdmin(id: string) {
  return apiFetch<UrlFirmada>(`/admin/verificaciones/${id}/url`);
}

// ── Solicitudes de cambio (rubro de un pedido y oficios del especialista) ──

export type TipoSolicitud = 'CAMBIO_RUBRO_PEDIDO' | 'CAMBIO_OFICIOS' | 'CAMBIO_PLAN';
export type EstadoSolicitud = 'PENDIENTE' | 'APROBADA' | 'RECHAZADA' | 'CANCELADA';

export interface Solicitud {
  id: string;
  tipo: TipoSolicitud;
  estado: EstadoSolicitud;
  motivo: string | null;
  motivoRechazo: string | null;
  createdAt: string;
  revisadoEn: string | null;
  pedido: { id: string; titulo: string } | null; // solo CAMBIO_RUBRO_PEDIDO
  categoriasActuales: string[];
  categoriasPropuestas: string[];
  actuales: Category[];
  propuestas: Category[];
  // Solo CAMBIO_OFICIOS: diferencia entre la lista actual y la propuesta.
  agrega?: Category[];
  quita?: Category[];
  // Solo CAMBIO_PLAN ('PREMIUM'); null en los otros tipos.
  planPropuesto?: PlanEspecialista | null;
  solicitanteId?: string;
  // Solo en las listas del admin.
  solicitante?: { id: string; nombre: string; apellido: string };
}

export type NuevaSolicitud =
  | { tipo: 'CAMBIO_RUBRO_PEDIDO'; pedidoId: string; categoriaId: string; motivo?: string }
  | { tipo: 'CAMBIO_OFICIOS'; categoriaIds: string[]; motivo?: string }
  // Solo ESPECIALISTA. 409 code PLAN_YA_ACTIVO si ya es PREMIUM.
  | { tipo: 'CAMBIO_PLAN'; plan: 'PREMIUM'; motivo?: string };

export const LIMITE_MOTIVO_SOLICITUD = 500;

// 409 code SOLICITUD_PENDIENTE si ya hay una en revisión; 400 con message
// (lista vacía o igual a la actual, primera carga desde el perfil, pedido no ABIERTO).
export async function crearSolicitud(body: NuevaSolicitud) {
  return apiFetch<Solicitud>('/solicitudes', { method: 'POST', body: JSON.stringify(body) });
}

export async function getMisSolicitudes(estado?: EstadoSolicitud) {
  return apiFetch<Solicitud[]>(`/solicitudes/mine${estado ? `?estado=${estado}` : ''}`);
}

// Solo PENDIENTE; 409 si ya fue revisada o cancelada.
export async function cancelarSolicitud(id: string) {
  return apiFetch<Solicitud>(`/solicitudes/${id}/cancelar`, { method: 'PATCH' });
}

export async function getSolicitudesAdmin(estado: EstadoSolicitud = 'PENDIENTE', tipo?: TipoSolicitud) {
  const params = new URLSearchParams({ estado });
  if (tipo) params.set('tipo', tipo);
  return apiFetch<Solicitud[]>(`/admin/solicitudes?${params}`);
}

// 409 si ya no está pendiente o code PEDIDO_NO_ABIERTO.
export async function aprobarSolicitud(id: string) {
  return apiFetch<Solicitud>(`/admin/solicitudes/${id}/aprobar`, { method: 'PATCH' });
}

// motivo obligatorio (lo ve el solicitante en la notificación).
export async function rechazarSolicitud(id: string, motivo: string) {
  return apiFetch<Solicitud>(`/admin/solicitudes/${id}/rechazar`, {
    method: 'PATCH',
    body: JSON.stringify({ motivo }),
  });
}

// motivo obligatorio si es RECHAZADO.
export async function revisarVerificacion(id: string, estado: 'APROBADO' | 'RECHAZADO', motivo?: string) {
  return apiFetch<Verificacion & { docVerificado: boolean }>(`/admin/verificaciones/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(motivo ? { estado, motivo } : { estado }),
  });
}

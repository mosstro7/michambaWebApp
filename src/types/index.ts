/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export enum Role {
  CLIENTE = 'CLIENTE',
  ESPECIALISTA = 'ESPECIALISTA',
  ADMIN = 'ADMIN'
}

export enum OrderStatus {
  ABIERTO = 'ABIERTO',
  EN_PROGRESO = 'EN_PROGRESO',
  FINALIZADO = 'FINALIZADO',
  CANCELADO = 'CANCELADO'
}

export enum ProposalStatus {
  PENDIENTE = 'PENDIENTE',
  ACEPTADA = 'ACEPTADA',
  RECHAZADA = 'RECHAZADA',
  RETIRADA = 'RETIRADA',
  // El cliente canceló el pedido con la propuesta ya aceptada. Las históricas
  // pueden seguir como ACEPTADA en un pedido CANCELADO: para saber cómo terminó,
  // mirar desenlace.
  CANCELADA = 'CANCELADA'
}

// Cómo terminó una relación aceptada. null: nunca se aceptó o sigue en curso.
// Una RETIRADA con ESPECIALISTA_SE_RETIRO es una propuesta abandonada: no se
// reactiva ni se edita.
export type DesenlaceTrabajo = 'FINALIZADO' | 'CANCELADO_POR_CLIENTE' | 'ESPECIALISTA_SE_RETIRO';

// Reputación: promedio con 1 decimal, null si cantidad es 0.
export interface Reputacion {
  promedio: number | null;
  cantidad: number;
}

export interface User {
  id: string;
  nombre: string;
  apellido: string;
  email: string;
  telefono: string;
  barrio: string;
  rol: Role;
  verificado: boolean;
  avatar?: string;
}

// Lo que devuelve GET /categories. También es la forma de cada oficio del especialista.
export interface Category {
  id: string;
  nombre: string;
}

// Persona mínima que el backend anida en pedidos, propuestas, chats y mensajes.
// fotoUrl: null sin foto; opcional por tolerancia con respuestas viejas.
export interface PersonaResumen {
  id: string;
  nombre: string;
  apellido: string;
  fotoUrl?: string | null;
  // false: la cuenta está desactivada. Ausente se toma como activa (ver estaInactivo).
  activo?: boolean;
}

// Solo false explícito cuenta como desactivada: una respuesta sin el campo es activa.
export function estaInactivo(persona?: { activo?: boolean | null } | null): boolean {
  return persona?.activo === false;
}

// El especialista anidado trae además sus oficios (ordenados por nombre).
export interface EspecialistaResumen extends PersonaResumen {
  oficios?: Category[];
  // Solo para el CLIENTE dueño y el ADMIN (propuestas del pedido).
  calificacion?: Reputacion;
}

// Cliente anidado en el pedido. calificacion: solo la recibe un ESPECIALISTA
// (feed y detalle); el cliente nunca ve la suya.
export interface ClienteResumen extends PersonaResumen {
  calificacion?: Reputacion;
}

// Quién canceló un pedido CANCELADO. null: no está cancelado o es de antes de la Tanda P.
export type CanceladoPor = 'CLIENTE' | 'ADMIN';

// Foto de un pedido. url: la grande (hasta 1600 px); miniaturaUrl: 400 de
// ancho, para las grillas. ancho y alto sirven para reservar el espacio.
export interface FotoPedido {
  id: string;
  url: string;
  miniaturaUrl: string;
  ancho: number;
  alto: number;
  formato: string;
  bytes: number;
  createdAt: string;
}

// Rango de las ofertas de pedidos parecidos (GET /orders/estimacion y el campo
// estimacion de GET /orders/:id). TIPO: mismo chip; RUBRO: misma categoría;
// null: menos de 3 ofertas en el rubro (no se muestra rango).
export interface EstimacionPrecio {
  nivel: 'TIPO' | 'RUBRO' | null;
  desde: number | null;
  hasta: number | null;
  mediana: number | null;
  muestras: number;
}

export interface Order {
  id: string;
  clienteId: string;
  categoriaId: string;
  titulo: string;
  descripcion: string;
  barrio: string;
  estado: OrderStatus;
  createdAt: string;
  updatedAt: string;
  // Pedidos viejos: el cliente ya no lo escribe (desde la Tanda S2 se muestra
  // el rango estimado). Se conserva en el tipo porque el backend lo sigue mandando.
  costoAproximado?: number | null;
  // Chip de "Trabajos comunes" que eligió el cliente. null: ninguno.
  tipoTrabajo?: string | null;
  // Solo para el cliente dueño y el admin (el especialista no recibe la clave).
  estimacion?: EstimacionPrecio;
  canceladoPor?: CanceladoPor | null;
  canceladoEn?: string | null;
  // El ESPECIALISTA no lo recibe (la clave no viene). null: sin motivo.
  motivoCancelacion?: string | null;
  // Solo GET /orders/:id: las visibles, en orden de subida.
  fotos?: FotoPedido[];
}

export interface ProposalVersionEntry {
  version: number;
  precio: number;
  mensaje: string;
  creadoEn: string;
}

export interface Proposal {
  id: string;
  pedidoId: string;
  especialistaId: string;
  descripcion: string;
  precioOferta: number;
  estado: ProposalStatus;
  createdAt: string;
  version?: number;
  versionHistory?: ProposalVersionEntry[];
  especialista?: EspecialistaResumen;
  desenlace?: DesenlaceTrabajo | null;
  desenlaceEn?: string | null;
}

export interface ProposalWithOrder extends Proposal {
  pedido?: {
    id: string;
    titulo: string;
    barrio: string;
    estado?: string;
    canceladoPor?: CanceladoPor | null;
    cliente?: PersonaResumen;
  };
}

export interface Message {
  id: string;
  chatId: string;
  remitenteId: string;
  contenido: string;
  content?: string; // some gateway implementations use this alias
  leido: boolean;
  createdAt: string;
}

export interface MessageWithSender extends Message {
  remitente?: PersonaResumen;
}

export interface Chat {
  id: string;
  pedidoId?: string;
  especialistaId: string;
  clienteId?: string;
  createdAt: string;
  // GET /chats: solo id, estado y desenlace. GET /chats/:id: la propuesta entera.
  // null: el especialista no tiene propuesta en el pedido.
  propuesta?: {
    id: string;
    estado: ProposalStatus;
    precioOferta: number;
    descripcion: string;
    version?: number;
    desenlace?: DesenlaceTrabajo | null;
    desenlaceEn?: string | null;
  } | null;
  // Solo en GET /chats/:id. null: ninguna propuesta del especialista en el
  // pedido terminó (no se muestra nada).
  resena?: ResenaChat | null;
  // Solo en GET /chats/:id: la misma regla con la que el backend frena
  // send_message. Ausente: el front decide con el estado (respuesta vieja).
  cerrado?: boolean;
  // El cliente del chat viene dentro del pedido.
  pedido?: {
    id: string;
    titulo: string;
    estado?: string;
    canceladoPor?: CanceladoPor | null;
    cliente?: PersonaResumen;
  };
  especialista?: EspecialistaResumen;
  ultimoMensaje?: {
    contenido?: string;
    content?: string;
    createdAt: string;
    remitenteId?: string;
  };
  // GET /chats y el evento chat:actualizado: mensajes del otro sin leer.
  mensajesNoLeidos?: number;
}

// Evento chat:actualizado del socket (sala user:<id>). Llega con cada mensaje
// guardado (a los dos participantes) y cuando el usuario lee el chat (solo a
// él, con mensajesNoLeidos 0). notificacionesLeidas: cuántas MENSAJE_NUEVO
// marcó leídas el backend al leer (0 o 1).
export interface ChatActualizado {
  chatId: string;
  pedidoId: string;
  ultimoMensaje: {
    contenido: string;
    createdAt: string;
    remitenteId: string;
  } | null;
  mensajesNoLeidos: number;
  notificacionesLeidas: number;
}

// disponible: hay una propuesta terminada sin reseñar en la dirección de quien
// pide (propuestaId es la que va a POST /calificaciones). yaCalifique: reseñó todas.
export interface ResenaChat {
  disponible: boolean;
  propuestaId: string;
  desenlace: DesenlaceTrabajo;
  yaCalifique: boolean;
}

// AVISO_ADMIN: mensaje de un administrador (hasta 1000 caracteres), sin pedido ni chat.
// PEDIDO_DADO_DE_BAJA: con pedidoId. tipo sigue siendo string: uno nuevo no rompe la campana.
// MENSAJE_NUEVO: con chatId y pedidoId; una sola no leída por chat, y se marca
// leída sola cuando el usuario abre el chat.
export type TipoNotificacion = 'AVISO_ADMIN' | 'PEDIDO_DADO_DE_BAJA' | 'PEDIDO_CANCELADO' | 'MENSAJE_NUEVO' | 'PROPUESTA_DESISTIDA' | 'PROPUESTA_REVIVIDA' | (string & {});

export interface Notificacion {
  id: string;
  usuarioId: string;
  tipo: TipoNotificacion;
  contenido: string;
  leido: boolean;
  createdAt: string;
  pedidoId?: string | null;
  chatId?: string | null;
}

export interface NotificationPage {
  items: Notificacion[];
  nextCursor: string | null;
}

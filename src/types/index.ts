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
  // El cliente del chat viene dentro del pedido.
  pedido?: {
    id: string;
    titulo: string;
    estado?: string;
    cliente?: PersonaResumen;
  };
  especialista?: EspecialistaResumen;
  ultimoMensaje?: {
    contenido?: string;
    content?: string;
    createdAt: string;
    remitenteId?: string;
  };
}

// disponible: hay una propuesta terminada sin reseñar en la dirección de quien
// pide (propuestaId es la que va a POST /calificaciones). yaCalifique: reseñó todas.
export interface ResenaChat {
  disponible: boolean;
  propuestaId: string;
  desenlace: DesenlaceTrabajo;
  yaCalifique: boolean;
}

export interface Notificacion {
  id: string;
  usuarioId: string;
  tipo: string;
  contenido: string;
  leido: boolean;
  createdAt: string;
  pedidoId?: string;
  chatId?: string;
}

export interface NotificationPage {
  items: Notificacion[];
  nextCursor: string | null;
}

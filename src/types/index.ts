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
  RETIRADA = 'RETIRADA'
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
}

// El especialista anidado trae además sus oficios (ordenados por nombre).
export interface EspecialistaResumen extends PersonaResumen {
  oficios?: Category[];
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
  } | null;
  pedido?: {
    id: string;
    titulo: string;
    estado?: string;
  };
  cliente?: PersonaResumen;
  especialista?: EspecialistaResumen;
  ultimoMensaje?: {
    contenido?: string;
    content?: string;
    createdAt: string;
    remitenteId?: string;
  };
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

import { create } from 'zustand';
import type { Chat, ChatActualizado } from '@/types';
import { getChats } from '@/lib/api';

interface ChatState {
  // GET /chats del usuario logueado. null: todavía no se pidió.
  chats: Chat[] | null;
  // Pide GET /chats y reemplaza la lista. Si ya hay un pedido en vuelo, lo
  // reusa. Rechaza si falla (la pantalla que lo pidió muestra el error).
  load: () => Promise<void>;
  // Evento chat:actualizado: actualiza la tarjeta de ese chat. Si el chat no
  // está en la lista (por ejemplo, uno nuevo), vuelve a pedir GET /chats.
  aplicar: (e: ChatActualizado) => void;
  reset: () => void;
}

// Se incrementa en cada reset(): una respuesta que llega después de un logout
// no pisa el estado.
let generation = 0;
let enVuelo: Promise<void> | null = null;

// GET /chats viene ordenado por creación del chat. Acá se ordena por la última
// actividad (último mensaje, o la creación si no hay mensajes), igual que
// cuando un mensaje nuevo sube el chat arriba.
const actividad = (c: Chat) => c.ultimoMensaje?.createdAt ?? c.createdAt;
function porActividad(chats: Chat[]): Chat[] {
  return [...chats].sort((a, b) => actividad(b).localeCompare(actividad(a)));
}

// Sin persist: los chats son del usuario logueado y se piden al servidor.
export const useChatStore = create<ChatState>()((set, get) => ({
  chats: null,

  load: () => {
    if (enVuelo) return enVuelo;
    const gen = generation;
    const p = getChats()
      .then((chats) => {
        if (gen === generation) set({ chats: porActividad(chats) });
      })
      .finally(() => {
        if (enVuelo === p) enVuelo = null;
      });
    enVuelo = p;
    return p;
  },

  aplicar: (e) => {
    const chats = get().chats;
    // Todavía no se cargó: la carga inicial ya va a traer el estado nuevo.
    if (!chats) return;
    const idx = chats.findIndex((c) => c.id === e.chatId);
    if (idx === -1) {
      get().load().catch((err) => console.error('[chats] load:', err));
      return;
    }
    const actual = chats[idx];
    const mensajeNuevo =
      !!e.ultimoMensaje && e.ultimoMensaje.createdAt !== actual.ultimoMensaje?.createdAt;
    const actualizado: Chat = {
      ...actual,
      ultimoMensaje: e.ultimoMensaje ?? actual.ultimoMensaje,
      mensajesNoLeidos: e.mensajesNoLeidos,
    };
    // Con un mensaje nuevo el chat sube arriba de la lista; una lectura no lo mueve.
    const resto = chats.filter((_, i) => i !== idx);
    set({
      chats: mensajeNuevo
        ? [actualizado, ...resto]
        : chats.map((c, i) => (i === idx ? actualizado : c)),
    });
  },

  reset: () => {
    generation++;
    enVuelo = null;
    set({ chats: null });
  },
}));

// Total de mensajes sin leer en todos los chats (badge de la TabBar y el Navbar).
export function totalNoLeidos(chats: Chat[] | null): number {
  return (chats ?? []).reduce((acc, c) => acc + (c.mensajesNoLeidos ?? 0), 0);
}

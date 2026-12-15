import { useEffect } from 'react';
import { useAuthStore } from '@/store/authStore';
import { useNotificationStore } from '@/store/notificationStore';
import { useChatStore } from '@/store/chatStore';
import { createAuthedSocket } from '@/lib/socket';
import { Role } from '@/types';
import type { ChatActualizado, Notificacion } from '@/types';

// El admin no tiene chats: no se le pide GET /chats.
function tieneChats() {
  const rol = useAuthStore.getState().user?.rol;
  return rol === Role.CLIENTE || rol === Role.ESPECIALISTA;
}

// Socket propio de notificaciones, separado del de useChat: no hace join_chat
// ni escucha los mensajes del chat. Se monta una sola vez, en Layout.
// También mantiene la lista de chats (store de chats): último mensaje y no
// leídos de las tarjetas de Mis Trabajos / Contacto y el badge de la TabBar.
export function useNotificationsSocket() {
  // Igual que useChat: depende de que haya sesión, no del token puntual, así
  // un refresh no recrea el socket.
  const hasToken = useAuthStore((s) => !!s.token);

  useEffect(() => {
    const { load, add, reset, leidasDeChat, marcarResync } = useNotificationStore.getState();
    const chats = useChatStore.getState();

    if (!hasToken) {
      reset();
      chats.reset();
      return;
    }

    const { socket, close } = createAuthedSocket();

    // En cada conexión, incluidas las reconexiones, se trae el estado del
    // servidor para recuperar lo que llegó mientras estaba desconectado. En
    // las reconexiones, además, las pantallas en vivo releen sus datos.
    const releer = () => {
      load();
      if (tieneChats()) chats.load().catch((err) => console.error('[chats] load:', err));
    };
    let conecto = false;
    socket.on('connect', () => {
      releer();
      if (conecto) marcarResync();
      conecto = true;
    });

    // Al volver a la pestaña (celular bloqueado, app en segundo plano) el
    // socket puede seguir "conectado" sin haber recibido nada: se relee igual.
    const alVolver = () => {
      if (document.visibilityState !== 'visible') return;
      releer();
      marcarResync();
      if (!socket.connected) socket.connect();
    };
    document.addEventListener('visibilitychange', alVolver);

    socket.on('notification:new', (n: Notificacion) => {
      add(n);
    });

    socket.on('chat:actualizado', (e: ChatActualizado) => {
      chats.aplicar(e);
      if (e.notificacionesLeidas > 0) leidasDeChat(e.chatId);
    });

    return () => {
      document.removeEventListener('visibilitychange', alVolver);
      close();
    };
  }, [hasToken]);
}

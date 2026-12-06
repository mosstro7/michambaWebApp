import { io, Socket } from 'socket.io-client';
import { useAuthStore } from '@/store/authStore';
import { refreshTokens, endSession } from '@/lib/api';
import { isTokenExpiringSoon } from '@/lib/jwt';

const WS_URL = import.meta.env.VITE_API_URL as string;

export interface AuthedSocket {
  socket: Socket;
  // Cierra el socket y evita que un refresh en curso lo vuelva a conectar.
  // Usar esto en vez de socket.disconnect().
  close: () => void;
}

// Socket autenticado con el token del store y recuperación ante auth rechazada.
// Cada llamada crea una conexión nueva; el que la crea es dueño de cerrarla.
export function createAuthedSocket(): AuthedSocket {
  let closed = false;
  // Token que viajó en el último handshake, para saber si otro refresh
  // (por ejemplo uno HTTP) ya lo renovó mientras tanto.
  let sentToken: string | null = null;
  // Un solo reintento por vencimiento; se rearma cuando la conexión entra.
  let retriedExpired = false;

  const socket = io(WS_URL, {
    // Se evalúa en cada intento de conexión (también en las reconexiones),
    // así siempre viaja el token vigente del store.
    // Puede ser asíncrona: socket.io-client recién manda el CONNECT cuando se
    // llama a cb. Si al token le quedan menos de 30 s se renueva antes; cb se
    // llama SIEMPRE (si no, el handshake queda colgado), con el token que haya
    // en el store en ese momento. Si viaja vencido, lo resuelve connect_error.
    auth: (cb) => {
      void (async () => {
        const current = useAuthStore.getState().token;
        if (current && isTokenExpiringSoon(current)) {
          try {
            await refreshTokens();
          } catch {
            // Se sigue con el token actual; ver connect_error.
          }
        }
        sentToken = useAuthStore.getState().token;
        cb({ token: sentToken });
      })();
    },
    transports: ['polling', 'websocket'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });

  // Última reconexión manual tras un corte del servidor (ver 'disconnect').
  let ultimaReconexionManual = 0;

  socket.on('connect', () => {
    retriedExpired = false;
  });

  // "io server disconnect": el backend cerró este socket (p. ej. desactivaron
  // la cuenta). socket.io-client no reconecta solo con esta reason. Se prueba
  // UNA reconexión para saber por qué: si la cuenta está desactivada vuelve
  // connect_error USUARIO_INACTIVO y se cierra la sesión. Si el servidor corta
  // de nuevo enseguida, no se insiste (no hay loop).
  socket.on('disconnect', (reason) => {
    if (reason !== 'io server disconnect' || closed) return;
    const ahora = Date.now();
    if (ahora - ultimaReconexionManual < 30_000) return;
    ultimaReconexionManual = ahora;
    socket.connect();
  });

  // Si el backend rechaza el handshake por auth, socket.io-client no reconecta
  // solo. Sin `data.code` es un error de red y la reconexión automática sigue.
  socket.on('connect_error', async (err: Error & { data?: { code?: string } }) => {
    const code = err.data?.code;
    if (!code) return;

    // Cuenta desactivada: el refresh también daría 401, así que no se reintenta
    // ni se refresca. Se cierra la sesión como con un 401 de la API.
    if (code === 'USUARIO_INACTIVO') {
      closed = true;
      endSession('CUENTA_DESACTIVADA');
      return;
    }

    if (code === 'TOKEN_INVALID' || code === 'TOKEN_MISSING') {
      endSession();
      return;
    }
    if (code !== 'TOKEN_EXPIRED' || retriedExpired) return;
    retriedExpired = true;

    try {
      // Igual que en HTTP: si el store ya tiene otro token, alcanza con reintentar.
      if (useAuthStore.getState().token === sentToken) await refreshTokens();
    } catch (refreshErr: any) {
      // 401: sesión vencida. Otro error (500, red caída): no se desloguea.
      if (refreshErr?.status === 401) endSession();
      return;
    }
    if (!closed) socket.connect();
  });

  return {
    socket,
    close: () => {
      closed = true;
      socket.disconnect();
    },
  };
}

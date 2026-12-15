import { useEffect, useRef } from 'react';
import { useNotificationStore } from '@/store/notificationStore';
import type { Notificacion } from '@/types';

// Corre `alLlegar` cada vez que llega por socket una notificación de alguno de
// esos tipos, mientras la pantalla está montada. Sirve para releer datos que
// cambió otra persona (el admin aprobó oficios, revisó documentos...) sin
// recargar la página. También corre, sin notificación, cuando el socket se
// reconecta o la pestaña vuelve a estar visible (resync): lo que llegó en ese
// rato no pasó por acá.
export function useAlLlegarNotificacion(tipos: readonly string[], alLlegar: (n?: Notificacion) => void) {
  // Refs: la suscripción se arma una sola vez y siempre ve el callback vigente.
  const cb = useRef(alLlegar);
  const lista = useRef(tipos);
  useEffect(() => {
    cb.current = alLlegar;
    lista.current = tipos;
  });

  useEffect(
    () =>
      useNotificationStore.subscribe((state, prev) => {
        if (state.resync !== prev.resync) {
          cb.current();
          return;
        }
        const n = state.ultima;
        if (!n || n === prev.ultima) return;
        if (lista.current.includes(n.tipo)) cb.current(n);
      }),
    [],
  );
}

// Tipos que cambian el perfil del especialista: oficios o plan aprobados o
// rechazados por el admin, y la revisión de los documentos.
export const NOTIS_PERFIL = ['SOLICITUD_APROBADA', 'SOLICITUD_RECHAZADA', 'VERIFICACION_REVISADA'] as const;

// Tipos que le llegan al admin cuando un especialista cancela o reanuda su Plus.
export const NOTIS_PLUS = ['PREMIUM_CANCELADO', 'PREMIUM_REANUDADO'] as const;

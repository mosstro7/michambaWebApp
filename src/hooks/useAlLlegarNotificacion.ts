import { useEffect, useRef } from 'react';
import { useNotificationStore } from '@/store/notificationStore';
import type { Notificacion } from '@/types';

// Corre `alLlegar` cada vez que llega por socket una notificación de alguno de
// esos tipos, mientras la pantalla está montada. Sirve para releer datos que
// cambió otra persona (el admin aprobó oficios, revisó documentos...) sin
// recargar la página.
export function useAlLlegarNotificacion(tipos: readonly string[], alLlegar: (n: Notificacion) => void) {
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

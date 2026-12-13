import { useCallback, useEffect, useState } from 'react';
import { getMe, type CupoPropuestas, type PlanEspecialista, type Solicitud } from '@/lib/api';
import { useAlLlegarNotificacion } from './useAlLlegarNotificacion';

// Plan, cupo de propuestas y solicitud de Premium pendiente del especialista,
// leídos de GET /usuarios/me. Con enabled=false (CLIENTE, ADMIN) no hace la
// request y devuelve todo undefined. Si la request falla o el backend no manda
// los campos, quedan undefined y la UI simplemente no muestra el cupo.
export function useCupo(enabled: boolean) {
  const [plan, setPlan] = useState<PlanEspecialista | undefined>();
  const [cupo, setCupo] = useState<CupoPropuestas | undefined>();
  const [solicitudPlan, setSolicitudPlan] = useState<Solicitud | null | undefined>();

  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      const me = await getMe();
      setPlan(me.plan);
      setCupo(me.cupo);
      setSolicitudPlan(me.solicitudPlan);
    } catch (err) {
      console.error('[useCupo] getMe:', err);
    }
  }, [enabled]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // El admin aprobó o rechazó el pase a Premium: plan, cupo y solicitud cambian.
  useAlLlegarNotificacion(['SOLICITUD_APROBADA', 'SOLICITUD_RECHAZADA'], () => {
    refresh();
  });

  return { plan, cupo, solicitudPlan, setSolicitudPlan, refresh };
}

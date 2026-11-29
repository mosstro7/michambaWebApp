import { useCallback, useEffect, useState } from 'react';
import { getMe, type CupoPropuestas, type PlanEspecialista } from '@/lib/api';

// Plan y cupo de propuestas del especialista, leídos de GET /usuarios/me.
// Con enabled=false (CLIENTE, ADMIN) no hace la request y devuelve todo undefined.
// Si la request falla o el backend no manda los campos, quedan undefined y la UI
// simplemente no muestra el cupo.
export function useCupo(enabled: boolean) {
  const [plan, setPlan] = useState<PlanEspecialista | undefined>();
  const [cupo, setCupo] = useState<CupoPropuestas | undefined>();

  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      const me = await getMe();
      setPlan(me.plan);
      setCupo(me.cupo);
    } catch (err) {
      console.error('[useCupo] getMe:', err);
    }
  }, [enabled]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { plan, cupo, refresh };
}

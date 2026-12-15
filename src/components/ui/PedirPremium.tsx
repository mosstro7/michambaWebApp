import { useState } from 'react';
import { Clock, Sparkles } from 'lucide-react';
import {
  crearSolicitud,
  cancelarSolicitud,
  isApiError,
  LIMITE_MOTIVO_SOLICITUD,
  type PlanEspecialista,
  type Solicitud,
} from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { cn } from '@/utils';

interface Props {
  plan?: PlanEspecialista;
  // La pendiente de GET /usuarios/me (solicitudPlan), o null.
  solicitud?: Solicitud | null;
  onSolicitudChange: (s: Solicitud | null) => void;
  // Vuelve a leer /usuarios/me (409 SOLICITUD_PENDIENTE o PLAN_YA_ACTIVO).
  onRecargar: () => void;
  compact?: boolean;
  className?: string;
}

// Botón "Pasar a Premium" del especialista GRATUITO: crea una solicitud
// CAMBIO_PLAN que revisa un admin. Con una pendiente muestra el estado y
// permite cancelarla. Todos los botones son type="button": se usa también
// dentro del formulario del modal de propuesta.
export function PedirPremium({ plan, solicitud, onSolicitudChange, onRecargar, compact = false, className }: Props) {
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [error, setError] = useState('');

  if (plan !== 'GRATUITO') return null;

  const enviar = async () => {
    setEnviando(true);
    setError('');
    try {
      const texto = motivo.trim();
      const nueva = await crearSolicitud({ tipo: 'CAMBIO_PLAN', plan: 'PREMIUM', ...(texto ? { motivo: texto } : {}) });
      onSolicitudChange(nueva);
      setAbierto(false);
      setMotivo('');
    } catch (e) {
      setError((e as Error).message || 'No se pudo enviar la solicitud');
      // Ya había una (otra pestaña) o ya es Premium: se relee el plan.
      if (isApiError(e, 'SOLICITUD_PENDIENTE') || isApiError(e, 'PLAN_YA_ACTIVO')) {
        setAbierto(false);
        onRecargar();
      }
    } finally {
      setEnviando(false);
    }
  };

  const cancelar = async () => {
    if (!solicitud) return;
    setCancelando(true);
    setError('');
    try {
      await cancelarSolicitud(solicitud.id);
      onSolicitudChange(null);
    } catch (e) {
      setError((e as Error).message || 'No se pudo cancelar la solicitud');
      // 409: ya la revisó un admin; se relee para ver el plan al día.
      if (isApiError(e) && e.status === 409) onRecargar();
    } finally {
      setCancelando(false);
    }
  };

  const texto = compact ? 'text-xs' : 'text-sm';

  if (solicitud) {
    return (
      <div className={cn('rounded-lg border border-alerta-borde bg-alerta-suave space-y-2', compact ? 'px-3 py-2' : 'px-4 py-3', className)}>
        <p className={cn('flex items-center gap-1.5 font-semibold text-alerta-oscuro', texto)}>
          <Clock size={14} aria-hidden="true" />
          Solicitud de Premium en revisión
        </p>
        <p className="text-xs text-alerta-texto">Un administrador la tiene que aprobar. Te avisamos cuando la revise.</p>
        {error && <p className="text-xs text-error-texto">{error}</p>}
        <Button
          type="button"
          variant="outline"
          size="sm"
          isLoading={cancelando}
          onClick={cancelar}
          className="border-error-borde text-error-texto hover:bg-error-suave"
        >
          Cancelar solicitud
        </Button>
      </div>
    );
  }

  if (!abierto) {
    return (
      <div className={cn('space-y-1', className)}>
        <Button
          type="button"
          size="sm"
          variant="outline"
          leftIcon={<Sparkles size={14} className="text-alerta-medio" aria-hidden="true" />}
          onClick={() => { setAbierto(true); setError(''); }}
          className="border-alerta-borde-fuerte text-alerta-texto hover:bg-alerta-suave"
        >
          Pasar a Premium
        </Button>
        {error && <p className="text-xs text-error-texto">{error}</p>}
      </div>
    );
  }

  return (
    <div className={cn('rounded-lg border border-borde bg-superficie space-y-2', compact ? 'px-3 py-2' : 'px-4 py-3', className)}>
      <p className={cn('font-semibold text-texto', texto)}>Pedir el plan Premium</p>
      <p className="text-xs text-texto-secundario">
        Con Premium enviás propuestas sin límite. Lo revisa un administrador.
      </p>
      <label htmlFor="motivo-premium" className="sr-only">Motivo (opcional)</label>
      <textarea
        id="motivo-premium"
        value={motivo}
        onChange={(e) => setMotivo(e.target.value)}
        maxLength={LIMITE_MOTIVO_SOLICITUD}
        disabled={enviando}
        placeholder="Motivo (opcional)"
        className="w-full px-3 py-2 text-sm rounded-xl border border-borde-fuerte focus:ring-2 focus:ring-foco focus:border-transparent min-h-[60px]"
      />
      {error && <p className="text-xs text-error-texto">{error}</p>}
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setAbierto(false)} disabled={enviando}>
          Cancelar
        </Button>
        <Button type="button" size="sm" isLoading={enviando} onClick={enviar}>
          Enviar solicitud
        </Button>
      </div>
    </div>
  );
}

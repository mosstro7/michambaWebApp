import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import {
  cancelarPremium,
  reanudarPremium,
  isApiError,
  type EstadoPremium,
  type EstadoPremiumConPlan,
  type PlanEspecialista,
} from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { ConfirmModal } from '@/components/ui/Modal';
import { formatFechaAR } from '@/utils';

interface Props {
  plan?: PlanEspecialista;
  premium?: EstadoPremium;
  // Respuesta del POST: el estado nuevo, para mostrarlo sin esperar a /usuarios/me.
  onEstado: (estado: EstadoPremiumConPlan) => void;
  // Vuelve a leer /usuarios/me (plan, cupo y premium) después de cancelar,
  // reanudar o un 409.
  onRecargar: () => void;
}

// Cancelar o reanudar el plan Plus (Tanda K). Solo se muestra con el plan
// efectivo en PREMIUM: el GRATUITO sigue con el cupo y "Pasar a Plus".
// Cancelar no corta el plan: sigue hasta premiumHasta y después pasa a Gratuito.
export function PlanPlus({ plan, premium, onEstado, onRecargar }: Props) {
  const [confirmar, setConfirmar] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');

  if (plan !== 'PREMIUM' || !premium) return null;

  const ejecutar = async (accion: () => Promise<EstadoPremiumConPlan>) => {
    setEnviando(true);
    setError('');
    try {
      onEstado(await accion());
      onRecargar();
    } catch (e) {
      // Los 409 traen el message listo para mostrar (en español y con "Plus").
      setError((e as Error).message || 'No se pudo cambiar el plan');
      if (isApiError(e) && e.status === 409) onRecargar();
    } finally {
      setEnviando(false);
      setConfirmar(false);
    }
  };

  if (premium.cancelado) {
    return (
      <div className="space-y-2" data-testid="plus-cancelado">
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-alerta-borde bg-alerta-suave px-4 py-3 text-sm text-alerta-oscuro"
        >
          <AlertTriangle size={18} className="flex-shrink-0 mt-0.5 text-alerta" aria-hidden="true" />
          <p>
            Cancelaste tu plan Plus.
            {premium.premiumHasta && <> Sigue activo hasta el <strong>{formatFechaAR(premium.premiumHasta)}</strong>.</>}
          </p>
        </div>
        <Button type="button" size="sm" isLoading={enviando} onClick={() => ejecutar(reanudarPremium)}>
          Reanudar Plus
        </Button>
        {error && <p className="text-xs text-error-texto" role="alert">{error}</p>}
      </div>
    );
  }

  const renovacion = premium.proximaRenovacion ? formatFechaAR(premium.proximaRenovacion) : null;

  return (
    <div className="space-y-2" data-testid="plus-activo">
      {renovacion && <p className="text-sm text-texto-secundario ml-1">Se renueva el {renovacion}</p>}
      <Button type="button" size="sm" variant="accion" onClick={() => { setError(''); setConfirmar(true); }}>
        Cancelar Plus
      </Button>
      {error && <p className="text-xs text-error-texto" role="alert">{error}</p>}
      {confirmar && (
        <ConfirmModal
          title="¿Cancelar tu plan Plus?"
          description={
            renovacion
              ? `Vas a seguir con Plus hasta el ${renovacion}. Después pasás al plan Gratuito: hasta 5 propuestas nuevas cada 30 días.`
              : 'Vas a seguir con Plus hasta el fin del período. Después pasás al plan Gratuito: hasta 5 propuestas nuevas cada 30 días.'
          }
          confirmLabel="Cancelar Plus"
          cancelLabel="Volver"
          isSubmitting={enviando}
          onConfirm={() => ejecutar(cancelarPremium)}
          onCancel={() => setConfirmar(false)}
        />
      )}
    </div>
  );
}

import type { CupoPropuestas as Cupo, PlanEspecialista } from '@/lib/api';
import { cn } from '@/utils';

const fechaBuenosAires = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

// true solo para GRATUITO con el cupo agotado. Sin datos, no bloquea: el backend
// sigue siendo el que decide y su 403 se muestra igual.
export function cupoAgotado(plan?: PlanEspecialista, cupo?: Cupo): boolean {
  return plan === 'GRATUITO' && !!cupo && cupo.limite != null && cupo.usadas >= cupo.limite;
}

export function CupoPropuestas({
  plan,
  cupo,
  compact = false,
  className,
}: {
  plan?: PlanEspecialista;
  cupo?: Cupo;
  compact?: boolean;
  className?: string;
}) {
  if (!plan || !cupo) return null;

  let texto: string;
  let agotado = false;

  if (plan === 'PREMIUM' || cupo.limite == null) {
    texto = 'Plan Premium · propuestas ilimitadas';
  } else if (cupoAgotado(plan, cupo)) {
    agotado = true;
    texto = `Plan gratuito · usaste tus ${cupo.limite} propuestas nuevas de los últimos 30 días.`;
    if (cupo.proximaLiberacion) {
      texto += ` Podés volver a enviar el ${fechaBuenosAires.format(new Date(cupo.proximaLiberacion))}.`;
    }
  } else {
    const quedan = Math.max(0, cupo.limite - cupo.usadas);
    texto = `Plan gratuito · te quedan ${quedan} de ${cupo.limite} propuestas nuevas`;
  }

  return (
    <p
      className={cn(
        'rounded-lg border',
        compact ? 'px-3 py-2 text-xs' : 'px-4 py-3 text-sm',
        agotado
          ? 'bg-amber-50 border-amber-200 text-amber-800'
          : 'bg-teal-50 border-teal-100 text-teal-800',
        className,
      )}
    >
      {texto}
    </p>
  );
}

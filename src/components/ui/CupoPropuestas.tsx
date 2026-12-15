import type { CupoPropuestas as Cupo, PlanEspecialista } from '@/lib/api';
import { cn } from '@/utils';
import { BadgePlus } from './BadgePlus';

// "dd/mm" en hora de Buenos Aires (la liberación es como mucho 30 días adelante).
const fechaBuenosAires = new Intl.DateTimeFormat('es-AR', {
  timeZone: 'America/Argentina/Buenos_Aires',
  day: '2-digit',
  month: '2-digit',
});

// true solo para GRATUITO con el cupo agotado. Sin datos, no bloquea: el backend
// sigue siendo el que decide y su 403 se muestra igual.
export function cupoAgotado(plan?: PlanEspecialista, cupo?: Cupo): boolean {
  return plan === 'GRATUITO' && !!cupo && cupo.limite != null && cupo.usadas >= cupo.limite;
}

// Se cuenta lo usado y entre paréntesis lo que queda ("te quedan 5 de 5" se
// leía al revés). Mismo texto en Mis Trabajos, el modal de propuesta, el
// detalle del pedido y el Perfil.
export function textoCupo(plan: PlanEspecialista, cupo: Cupo): string {
  if (plan === 'PREMIUM' || cupo.limite == null) return 'Plan Plus · propuestas ilimitadas';
  if (cupoAgotado(plan, cupo)) {
    let texto = `Plan gratuito · usaste tus ${cupo.limite} de ${cupo.limite} propuestas nuevas.`;
    if (cupo.proximaLiberacion) {
      texto += ` Podés volver a enviar el ${fechaBuenosAires.format(new Date(cupo.proximaLiberacion))}.`;
    }
    return texto;
  }
  const usadas = Math.max(0, cupo.usadas);
  const quedan = Math.max(0, cupo.limite - usadas);
  return `Plan gratuito · usaste ${usadas} de ${cupo.limite} propuestas nuevas (te quedan ${quedan})`;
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
  const texto = textoCupo(plan, cupo);
  const agotado = cupoAgotado(plan, cupo);

  return (
    <p
      className={cn(
        'rounded-lg border',
        compact ? 'px-3 py-2 text-xs' : 'px-4 py-3 text-sm',
        agotado
          ? 'bg-alerta-suave border-alerta-borde text-alerta-texto'
          : 'bg-primario-suave border-primario-tenue text-primario-fuerte',
        className,
      )}
      data-testid="cupo-propuestas"
    >
      {plan === 'PREMIUM' && <BadgePlus className="mr-2 align-middle" />}
      {texto}
    </p>
  );
}

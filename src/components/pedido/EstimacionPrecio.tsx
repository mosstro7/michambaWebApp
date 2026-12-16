import { useEffect, useState } from 'react';
import { Wallet } from 'lucide-react';
import { getEstimacion } from '@/lib/api';
import type { EstimacionPrecio } from '@/types';
import { cn } from '@/utils';

// "$12.500": en una frase, "ARS $ 12.500" de formatCurrency se lee pesado.
const pesos = (n: number) => `$${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(n)}`;

// "Pedidos como este suelen recibir ofertas entre $X y $Y" (nivel TIPO) o
// "En <rubro>, los pedidos suelen…" (nivel RUBRO). null: no hay datos suficientes.
export function textoEstimacion(e: EstimacionPrecio | null | undefined, rubro?: string | null): string | null {
  if (!e || !e.nivel || e.desde == null || e.hasta == null) return null;
  const monto =
    e.desde === e.hasta
      ? `de alrededor de ${pesos(e.desde)}`
      : `entre ${pesos(e.desde)} y ${pesos(e.hasta)}`;
  if (e.nivel === 'TIPO') return `Pedidos como este suelen recibir ofertas ${monto}.`;
  return rubro
    ? `En ${rubro}, los pedidos suelen recibir ofertas ${monto}.`
    : `Pedidos de este rubro suelen recibir ofertas ${monto}.`;
}

export function EstimacionRango({
  estimacion,
  rubro,
  cargando = false,
  className,
}: {
  estimacion: EstimacionPrecio | null | undefined;
  rubro?: string | null;
  cargando?: boolean;
  className?: string;
}) {
  if (cargando) {
    return (
      <p className={cn('text-xs text-texto-tenue', className)} data-testid="estimacion" data-nivel="cargando">
        Buscando ofertas de pedidos parecidos…
      </p>
    );
  }
  if (!estimacion) return null;
  const texto = textoEstimacion(estimacion, rubro);
  if (!texto) {
    return (
      <p className={cn('text-xs text-texto-secundario', className)} data-testid="estimacion" data-nivel="null">
        Todavía no hay suficientes ofertas para estimar un precio.
      </p>
    );
  }
  return (
    <div
      className={cn('flex items-start gap-2 rounded-xl bg-primario-suave border border-primario-tenue px-3 py-2.5', className)}
      data-testid="estimacion"
      data-nivel={estimacion.nivel}
    >
      <Wallet size={16} className="flex-shrink-0 mt-0.5 text-primario" aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-sm font-medium text-primario-oscuro">{texto}</p>
        <p className="text-xs text-primario-fuerte/70">
          Es una referencia según {estimacion.muestras} ofertas en Mi&nbsp;Chamba. Cada especialista arma su precio.
        </p>
      </div>
    </div>
  );
}

// Estimación para NewOrder: se pide al elegir rubro y chip. Si cambia antes de
// que llegue la respuesta, la vieja se descarta.
export function useEstimacion(categoriaId: string | null | undefined, tipoTrabajo: string | null | undefined) {
  const [estimacion, setEstimacion] = useState<EstimacionPrecio | null>(null);
  const [cargando, setCargando] = useState(false);
  useEffect(() => {
    if (!categoriaId) {
      setEstimacion(null);
      return;
    }
    let vigente = true;
    setCargando(true);
    getEstimacion(categoriaId, tipoTrabajo)
      .then((e) => vigente && setEstimacion(e))
      .catch((err) => {
        // Sin estimación no se bloquea nada: el pedido se publica igual.
        console.error('[useEstimacion]', err);
        if (vigente) setEstimacion(null);
      })
      .finally(() => vigente && setCargando(false));
    return () => {
      vigente = false;
    };
  }, [categoriaId, tipoTrabajo]);
  return { estimacion, cargando };
}

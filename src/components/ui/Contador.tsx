import { cn } from '@/utils';

// Contador "n / max" debajo de un campo de texto. Avisa en rojo si se pasa o
// si no llega al mínimo (cuando el campo ya tiene algo escrito).
export function Contador({ valor, max, min = 0, className }: { valor: string; max: number; min?: number; className?: string }) {
  const largo = valor.trim().length;
  const fuera = largo > max || (largo > 0 && largo < min);
  return (
    <p className={cn('text-xs text-right mt-1', fuera ? 'text-error-texto font-medium' : 'text-texto-tenue', className)} aria-live="polite">
      {min > 0 && largo < min ? `${largo} / mínimo ${min}` : `${largo} / ${max}`}
    </p>
  );
}

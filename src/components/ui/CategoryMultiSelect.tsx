import { Check, Plus, Minus } from 'lucide-react';
import { getCategoryIcon } from '@/components/ui/CategoryIcon';
import type { Category } from '@/types';
import { cn } from '@/utils';

interface CategoryMultiSelectProps {
  categorias: Category[];
  value: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
}

// Todos los rubros como chips que se prenden y apagan. Sin tope de elegidos:
// los chips hacen wrap, así que en 375 px se acomodan en varias filas.
export function CategoryMultiSelect({ categorias, value, onChange, disabled = false }: CategoryMultiSelectProps) {
  const toggle = (id: string) => {
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  };

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Oficios">
      {categorias.map((cat) => {
        const selected = value.includes(cat.id);
        const Icon = selected ? Check : getCategoryIcon(cat.nombre);
        return (
          <button
            key={cat.id}
            type="button"
            onClick={() => toggle(cat.id)}
            disabled={disabled}
            aria-pressed={selected}
            className={cn(
              'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-sm font-medium transition-colors disabled:opacity-50',
              selected
                ? 'bg-teal-700 border-teal-700 text-white'
                : 'bg-white border-gray-300 text-gray-700 hover:border-teal-600 hover:text-teal-700',
            )}
          >
            <Icon size={14} aria-hidden="true" className="flex-shrink-0" />
            {cat.nombre}
          </button>
        );
      })}
    </div>
  );
}

// Diferencia de un cambio de oficios: verde lo que se agrega, rojo tachado lo que se quita.
export function CambioChips({ items, tipo }: { items: Category[]; tipo: 'agrega' | 'quita' }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((c) => (
        <span
          key={c.id}
          className={cn(
            'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold',
            tipo === 'agrega' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-700 line-through',
          )}
        >
          {tipo === 'agrega' ? <Plus size={12} aria-hidden="true" /> : <Minus size={12} aria-hidden="true" />}
          {c.nombre}
        </span>
      ))}
    </div>
  );
}

// Oficios en modo lectura (perfil propio y público).
export function OficioChips({ oficios }: { oficios: Category[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {oficios.map((o) => {
        const Icon = getCategoryIcon(o.nombre);
        return (
          <span
            key={o.id}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 text-xs font-semibold"
          >
            <Icon size={12} aria-hidden="true" className="flex-shrink-0" />
            {o.nombre}
          </span>
        );
      })}
    </div>
  );
}

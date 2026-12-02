import {
  LucideIcon,
  Briefcase,
  Sparkles,
  Zap,
  Droplets,
  Paintbrush,
  Leaf,
  Truck,
  Monitor,
  Hammer,
  Flame,
  BrickWall,
  KeyRound,
  AirVent,
  Anvil,
  House,
} from 'lucide-react';

// Ícono por nombre de categoría (los ids reales vienen del backend, el nombre es estable).
const ICON_BY_CATEGORY: Record<string, LucideIcon> = {
  limpieza: Sparkles,
  electricidad: Zap,
  plomeria: Droplets,
  pintura: Paintbrush,
  jardineria: Leaf,
  mudanzas: Truck,
  computacion: Monitor,
  carpinteria: Hammer,
  gas: Flame,
  albanileria: BrickWall,
  cerrajeria: KeyRound,
  'aire acondicionado': AirVent,
  herreria: Anvil,
  'techos e impermeabilizacion': House,
};

function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
}

export function getCategoryIcon(categoryName?: string): LucideIcon {
  return (categoryName && ICON_BY_CATEGORY[normalize(categoryName)]) || Briefcase;
}

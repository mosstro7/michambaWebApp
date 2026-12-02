import { Category } from '../types';

// Vidriera fija de la Landing (pública, sin request). El ícono sale de getCategoryIcon.
export const CATEGORIES: Category[] = [
  { id: '1', nombre: 'Limpieza' },
  { id: '2', nombre: 'Electricidad' },
  { id: '3', nombre: 'Plomería' },
  { id: '4', nombre: 'Pintura' },
  { id: '5', nombre: 'Jardinería' },
  { id: '6', nombre: 'Mudanzas' },
  { id: '7', nombre: 'Computación' },
  { id: '8', nombre: 'Carpintería' },
];

export const BARRIOS = [
  'Palermo', 'Recoleta', 'Belgrano', 'Caballito', 'Almagro', 'Villa Urquiza', 'Colegiales', 'Nuñez', 'San Telmo', 'Puerto Madero'
];

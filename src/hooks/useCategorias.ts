import { useEffect, useState } from 'react';
import { getCategories } from '@/lib/api';
import type { Category } from '@/types';

// Una sola carga de GET /categories por sesión de la página: la promesa queda
// guardada y la comparten todos los componentes. Si falla, se descarta para que
// el próximo montaje reintente.
let cache: Category[] | null = null;
let pending: Promise<Category[]> | null = null;

function loadCategorias(): Promise<Category[]> {
  if (!pending) {
    pending = getCategories()
      .then((cats) => {
        cache = cats;
        return cats;
      })
      .catch((err) => {
        pending = null;
        throw err;
      });
  }
  return pending;
}

export function useCategorias() {
  const [categorias, setCategorias] = useState<Category[]>(cache ?? []);
  const [isLoading, setIsLoading] = useState(cache === null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (cache) return;
    let active = true;
    loadCategorias()
      .then((cats) => { if (active) setCategorias(cats); })
      .catch(() => { if (active) setError('No se pudieron cargar las categorías'); })
      .finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, []);

  return { categorias, isLoading, error };
}

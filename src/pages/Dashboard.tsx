import { useState, useEffect, useMemo, useRef } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { getCategoryIcon } from '@/components/ui/CategoryIcon';
import { useAuthStore } from '@/store/authStore';
import { getMyOrders, getFeed, type AlcanceFeed, type FeedResponse } from '@/lib/api';
import { useCategorias } from '@/hooks/useCategorias';
import { useAlLlegarNotificacion } from '@/hooks/useAlLlegarNotificacion';
import { Role, OrderStatus, Order, type ClienteResumen } from '@/types';
import { ClienteReputacion } from '@/components/ui/CalificacionesClienteModal';
import { ResenasPendientes } from '@/components/ui/ResenasPendientes';
import { formatDate, cn } from '@/utils';
import { Plus, MapPin, ChevronDown, Check, Eye, CheckCircle, UserCog } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { HorizontalScroll } from '@/components/ui/HorizontalScroll';

export function Dashboard() {
  const { user } = useAuthStore();
  return user?.rol === Role.CLIENTE ? <ClienteDashboard /> : <EspecialistaDashboard />;
}

function Spinner() {
  return (
    <div className="flex justify-center items-center py-20">
      <div className="w-8 h-8 border-4 border-teal-700 border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

function LoadError({ message }: { message: string }) {
  return (
    <div className="py-20 text-center">
      <p className="text-red-600 font-medium">{message}</p>
      <Button onClick={() => window.location.reload()} className="mt-4" variant="outline">
        Reintentar
      </Button>
    </div>
  );
}

// Nombre de cada categoría por id: el pedido solo trae categoriaId. Si las
// categorías fallan, las tarjetas usan el ícono genérico.
function useCategoryNames() {
  const { categorias } = useCategorias();
  const names = useMemo(
    () => Object.fromEntries(categorias.map((c) => [c.id, c.nombre])) as Record<string, string>,
    [categorias],
  );
  return { categorias, names };
}

function ClienteDashboard() {
  const navigate = useNavigate();
  const { names: categoryNames } = useCategoryNames();
  const [orders, setOrders] = useState<Order[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getMyOrders()
      .then(setOrders)
      .catch((err) => setError(err.message || 'Error al cargar pedidos'))
      .finally(() => setIsLoading(false));
  }, []);

  if (isLoading) return <Spinner />;
  if (error) return <LoadError message={error} />;

  return (
    <div className="space-y-6 pt-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Mis Pedidos</h1>
          <p className="text-gray-500 text-sm">Gestiona tus solicitudes de servicio</p>
        </div>
        <Button
          size="sm"
          className="flex-shrink-0"
          onClick={() => navigate('/new-order')}
          leftIcon={<Plus size={18} />}
        >
          Nuevo Pedido
        </Button>
      </div>

      <ResenasPendientes />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {orders.length > 0 ? (
          orders.map((order) => (
            <OrderCard key={order.id} order={order} categoryName={categoryNames[order.categoriaId]} />
          ))
        ) : (
          <div className="col-span-full py-12 flex flex-col items-center justify-center text-center space-y-4">
            <div>
              <h3 className="font-semibold text-lg">No tienes pedidos aún</h3>
              <p className="text-gray-500">Publica tu primera necesidad para recibir propuestas.</p>
            </div>
            <Button onClick={() => navigate('/new-order')}>Publicar Pedido</Button>
          </div>
        )}
      </div>
    </div>
  );
}

// Feed del especialista desde GET /orders/feed. 'mios' muestra los pedidos de sus
// oficios; 'otros' los de rubros que no son suyos, solo para mirar. Los chips
// filtran por categoría (multi-selección; ninguno elegido = todos los del alcance)
// y el barrio se combina con ellos. Todo se filtra en el backend.
function EspecialistaDashboard() {
  const navigate = useNavigate();
  const { categorias, names: categoryNames } = useCategoryNames();
  const [alcance, setAlcance] = useState<AlcanceFeed>('mios');
  const [selected, setSelected] = useState<string[]>([]);
  const [barrioFilter, setBarrioFilter] = useState('ALL');
  const [feed, setFeed] = useState<FeedResponse | null>(null);
  const [isFetching, setIsFetching] = useState(true);
  const [error, setError] = useState('');
  // Barrios del último resultado sin filtro de barrio: si se armaran con el
  // resultado ya filtrado, el selector quedaría con un solo barrio.
  const [barrios, setBarrios] = useState<string[]>([]);
  const requestId = useRef(0);
  // Se incrementa cuando el admin aprueba un cambio de oficios: el feed se
  // vuelve a pedir y aparecen los pedidos del oficio nuevo sin recargar.
  const [recarga, setRecarga] = useState(0);
  useAlLlegarNotificacion(['SOLICITUD_APROBADA'], () => setRecarga((r) => r + 1));

  useEffect(() => {
    const current = ++requestId.current;
    setIsFetching(true);
    const barrio = barrioFilter === 'ALL' ? undefined : barrioFilter;
    getFeed({ alcance, categoriaIds: selected, barrio })
      .then((data) => {
        if (current !== requestId.current) return;
        setFeed(data);
        setError('');
        if (!barrio) {
          setBarrios([...new Set(data.pedidos.map((p) => p.barrio).filter(Boolean))].sort());
        }
      })
      .catch((err) => {
        if (current !== requestId.current) return;
        setError(err.message || 'Error al cargar pedidos');
      })
      .finally(() => {
        if (current === requestId.current) setIsFetching(false);
      });
  }, [alcance, selected, barrioFilter, recarga]);

  const oficios = feed?.oficios ?? [];
  // En 'otros' los chips son los rubros que no son suyos.
  const chips = useMemo(() => {
    if (alcance === 'mios') return oficios;
    const mios = new Set(oficios.map((o) => o.id));
    return categorias.filter((c) => !mios.has(c.id));
  }, [alcance, oficios, categorias]);

  if (!feed && isFetching) return <Spinner />;
  if (!feed) return <LoadError message={error || 'Error al cargar pedidos'} />;

  const sinOficiosMios = alcance === 'mios' && feed.sinOficios;
  const pedidos = feed.pedidos;
  const hasFilters = selected.length > 0 || barrioFilter !== 'ALL';

  const toggleChip = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id]));

  const changeAlcance = (next: AlcanceFeed) => {
    if (next === alcance) return;
    setSelected([]);
    setAlcance(next);
  };

  const clearFilters = () => {
    setSelected([]);
    setBarrioFilter('ALL');
  };

  return (
    <div className="space-y-5 pt-4">
      <div className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Feed de Pedidos</h1>
            <p className="text-gray-500 text-sm">
              {alcance === 'mios' ? 'Pedidos de tus oficios' : 'Pedidos de otros rubros'}
            </p>
          </div>
          {!sinOficiosMios && (
            <BarrioSelector barrios={barrios} value={barrioFilter} onChange={setBarrioFilter} />
          )}
        </div>

        <div className="flex rounded-xl bg-gray-100 p-1 text-sm font-semibold" role="tablist">
          <button
            role="tab"
            aria-selected={alcance === 'mios'}
            onClick={() => changeAlcance('mios')}
            className={cn(
              'flex-1 rounded-lg px-3 py-1.5 transition-colors',
              alcance === 'mios' ? 'bg-white text-teal-700 shadow-sm' : 'text-gray-500 hover:text-gray-700',
            )}
          >
            Mis oficios
          </button>
          <button
            role="tab"
            aria-selected={alcance === 'otros'}
            onClick={() => changeAlcance('otros')}
            className={cn(
              'flex-1 rounded-lg px-3 py-1.5 transition-colors',
              alcance === 'otros' ? 'bg-white text-teal-700 shadow-sm' : 'text-gray-500 hover:text-gray-700',
            )}
          >
            Ver otros rubros
          </button>
        </div>

        {alcance === 'otros' && (
          <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800">
            <Eye size={16} className="flex-shrink-0 mt-0.5" aria-hidden="true" />
            Solo para mirar: no podés proponer en rubros que no son tuyos.
          </div>
        )}

        {!sinOficiosMios && chips.length > 0 && (
          <HorizontalScroll>
            <Button
              size="sm"
              variant={selected.length === 0 ? 'primary' : 'outline'}
              onClick={() => setSelected([])}
              className="rounded-full flex-shrink-0 whitespace-nowrap"
            >
              {alcance === 'mios' ? 'Todos mis oficios' : 'Todos'}
            </Button>
            {chips.map((cat) => {
              const active = selected.includes(cat.id);
              const Icon = active ? Check : getCategoryIcon(cat.nombre);
              return (
                <Button
                  key={cat.id}
                  size="sm"
                  variant={active ? 'primary' : 'outline'}
                  aria-pressed={active}
                  onClick={() => toggleChip(cat.id)}
                  className="rounded-full flex-shrink-0 whitespace-nowrap"
                  leftIcon={<Icon size={16} />}
                >
                  {cat.nombre}
                </Button>
              );
            })}
          </HorizontalScroll>
        )}

        {hasFilters && !sinOficiosMios && (
          <div className="flex items-center justify-between text-sm">
            <span className="text-gray-500">
              {pedidos.length} resultado{pedidos.length !== 1 ? 's' : ''}
            </span>
            <button onClick={clearFilters} className="text-teal-600 hover:text-teal-700 font-medium">
              Limpiar filtros
            </button>
          </div>
        )}

        {error && (
          <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 border border-red-200">
            {error}
          </div>
        )}
      </div>

      {sinOficiosMios ? (
        <div className="py-12 flex flex-col items-center text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-teal-50 flex items-center justify-center text-teal-700">
            <UserCog size={24} aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-semibold text-lg">Cargá tus oficios para ver pedidos</h3>
            <p className="text-gray-500 text-sm">
              El feed te muestra los pedidos de los rubros en los que trabajás.
            </p>
          </div>
          <Button onClick={() => navigate('/profile')}>Ir a mi perfil</Button>
        </div>
      ) : (
        <div
          className={cn(
            'grid grid-cols-1 md:grid-cols-2 gap-4 transition-opacity',
            isFetching && 'opacity-60',
          )}
        >
          {pedidos.length > 0 ? (
            pedidos.map((pedido) => (
              <OrderCard
                key={pedido.id}
                order={pedido}
                categoryName={categoryNames[pedido.categoriaId]}
                yaPropuse={pedido.yaPropuse}
                linkState={{ puedeProponer: pedido.puedeProponer }}
                cliente={pedido.cliente}
                fotoPortada={pedido.fotoPortada}
                cantidadFotos={pedido.cantidadFotos}
              />
            ))
          ) : (
            <div className="col-span-full py-12 text-center space-y-2">
              <p className="text-gray-500">
                {hasFilters ? 'No hay pedidos con los filtros seleccionados.' : 'No hay pedidos disponibles.'}
              </p>
              {hasFilters && (
                <button
                  onClick={clearFilters}
                  className="text-teal-600 hover:text-teal-700 text-sm font-medium"
                >
                  Limpiar filtros
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface BarrioSelectorProps {
  barrios: string[];
  value: string;
  onChange: (barrio: string) => void;
}

function BarrioSelector({ barrios, value, onChange }: BarrioSelectorProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
        setSearch('');
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const filtered = barrios.filter((b) =>
    b.toLowerCase().includes(search.toLowerCase()),
  );

  const isActive = value !== 'ALL';

  return (
    <div ref={ref} className="relative flex-shrink-0">
      <button
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'flex items-center gap-1.5 px-3 py-2 rounded-xl border text-sm font-medium transition-colors whitespace-nowrap',
          isActive
            ? 'border-teal-600 bg-teal-50 text-teal-700'
            : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300',
        )}
      >
        <MapPin size={14} />
        <span className="max-w-[110px] truncate">{isActive ? value : 'Barrio'}</span>
        <ChevronDown
          size={14}
          className={cn('transition-transform duration-200', open && 'rotate-180')}
        />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1.5 z-30 bg-white border border-gray-200 rounded-2xl shadow-lg w-56 overflow-hidden">
          <div className="p-2 border-b border-gray-100">
            <input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar barrio..."
              className="w-full px-3 py-1.5 text-sm rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent"
            />
          </div>
          <ul className="max-h-52 overflow-y-auto py-1">
            <li>
              <button
                onClick={() => { onChange('ALL'); setOpen(false); setSearch(''); }}
                className={cn(
                  'w-full text-left px-4 py-2 text-sm hover:bg-gray-50 transition-colors flex items-center gap-2',
                  !isActive ? 'text-teal-700 font-semibold' : 'text-gray-700',
                )}
              >
                {!isActive && <Check size={14} className="flex-shrink-0" />}
                <span className={!isActive ? '' : 'ml-[18px]'}>Todos los barrios</span>
              </button>
            </li>
            {filtered.map((barrio) => (
              <li key={barrio}>
                <button
                  onClick={() => { onChange(barrio); setOpen(false); setSearch(''); }}
                  className={cn(
                    'w-full text-left px-4 py-2 text-sm hover:bg-gray-50 transition-colors flex items-center gap-2',
                    value === barrio ? 'text-teal-700 font-semibold' : 'text-gray-700',
                  )}
                >
                  {value === barrio ? (
                    <Check size={14} className="flex-shrink-0" />
                  ) : (
                    <span className="w-[14px] flex-shrink-0" />
                  )}
                  {barrio}
                </button>
              </li>
            ))}
            {filtered.length === 0 && (
              <li className="px-4 py-3 text-sm text-gray-400 text-center">
                Sin resultados
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

function OrderCard({
  order,
  categoryName,
  yaPropuse = false,
  linkState,
  cliente,
  fotoPortada,
  cantidadFotos = 0,
}: {
  order: Order;
  categoryName?: string;
  yaPropuse?: boolean;
  linkState?: { puedeProponer: boolean };
  // Solo el feed del especialista: trae cliente.calificacion.
  cliente?: ClienteResumen;
  // Solo el feed: miniatura de la primera foto y cuántas tiene.
  fotoPortada?: string | null;
  cantidadFotos?: number;
}) {
  const Icon = getCategoryIcon(categoryName);
  const statusColors = {
    [OrderStatus.ABIERTO]: 'bg-green-100 text-green-700',
    [OrderStatus.EN_PROGRESO]: 'bg-blue-100 text-blue-700',
    [OrderStatus.FINALIZADO]: 'bg-gray-100 text-gray-700',
    [OrderStatus.CANCELADO]: 'bg-red-100 text-red-700',
  };

  return (
    <Link to={`/order/${order.id}`} state={linkState}>
      <Card className="hover:border-teal-500 transition-colors">
        <div className="flex justify-between items-start mb-3">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-teal-50 rounded-xl flex items-center justify-center text-teal-700 flex-shrink-0">
              <Icon size={20} aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-bold text-gray-900 leading-tight">
                {order.titulo || categoryName}
              </h3>
              <p className="text-xs text-gray-500">{order.barrio}</p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1 flex-shrink-0">
            <span
              className={cn(
                'text-[10px] font-bold px-2 py-1 rounded-full uppercase',
                statusColors[order.estado as OrderStatus],
              )}
            >
              {order.estado === OrderStatus.CANCELADO && order.canceladoPor === 'ADMIN' ? 'Dado de baja' : order.estado}
            </span>
            {yaPropuse && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-full bg-teal-100 text-teal-800">
                <CheckCircle size={11} aria-hidden="true" />
                Ya propusiste
              </span>
            )}
          </div>
        </div>

        {fotoPortada ? (
          <div className="flex gap-3 mb-4">
            <p className="text-sm text-gray-600 line-clamp-3 flex-1 min-w-0">{order.descripcion}</p>
            <div className="relative w-16 h-16 flex-shrink-0">
              <img
                src={fotoPortada}
                alt=""
                loading="lazy"
                className="w-16 h-16 rounded-xl object-cover bg-gray-100 border border-gray-100"
                data-testid="foto-portada"
              />
              {cantidadFotos > 1 && (
                <span
                  className="absolute bottom-1 right-1 px-1.5 rounded-full bg-black/60 text-white text-[10px] font-semibold leading-4"
                  aria-label={`${cantidadFotos} fotos`}
                >
                  {cantidadFotos}
                </span>
              )}
            </div>
          </div>
        ) : (
          <p className="text-sm text-gray-600 line-clamp-2 mb-4 h-10">{order.descripcion}</p>
        )}

        <ClienteReputacion cliente={cliente} className="-mt-2 mb-3" />

        <div className="flex justify-between items-center pt-3 border-t border-gray-50 text-[10px] sm:text-xs">
          <div className="flex flex-col">
            <span className="text-gray-400 uppercase font-medium">Publicado</span>
            <span className="text-gray-900">{formatDate(order.createdAt)}</span>
          </div>
          <span className="text-teal-700 font-semibold text-xs hover:text-teal-800">
            Ver detalle →
          </span>
        </div>
      </Card>
    </Link>
  );
}

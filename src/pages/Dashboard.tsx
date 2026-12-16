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
import { ESTADO_PEDIDO_LABEL } from '@/lib/estadoTrabajo';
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
      <div className="w-8 h-8 border-4 border-primario border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

function LoadError({ message }: { message: string }) {
  return (
    <div className="py-20 text-center">
      <p className="text-error-texto font-medium">{message}</p>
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
          <p className="text-texto-secundario text-sm">Gestioná tus solicitudes de servicio</p>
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
              <h2 className="font-sans font-semibold text-lg">No tenés pedidos aún</h2>
              <p className="text-texto-secundario">Publicá tu primera necesidad para recibir propuestas.</p>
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
            <p className="text-texto-secundario text-sm">
              {alcance === 'mios' ? 'Pedidos de tus oficios' : 'Pedidos de otros rubros'}
            </p>
          </div>
          {!sinOficiosMios && (
            <BarrioSelector barrios={barrios} value={barrioFilter} onChange={setBarrioFilter} />
          )}
        </div>

        <div className="flex rounded-xl bg-superficie-hundida p-1 text-sm font-semibold" role="tablist">
          <button
            role="tab"
            aria-selected={alcance === 'mios'}
            onClick={() => changeAlcance('mios')}
            className={cn(
              'flex-1 rounded-lg px-3 py-1.5 transition-colors',
              alcance === 'mios' ? 'bg-superficie text-primario shadow-sm' : 'text-texto-secundario hover:text-texto-cuerpo',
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
              alcance === 'otros' ? 'bg-superficie text-primario shadow-sm' : 'text-texto-secundario hover:text-texto-cuerpo',
            )}
          >
            Ver otros rubros
          </button>
        </div>

        {alcance === 'otros' && (
          <div className="flex items-start gap-2 rounded-xl bg-alerta-suave border border-alerta-borde px-4 py-3 text-sm text-alerta-texto">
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
            <span className="text-texto-secundario">
              {pedidos.length} resultado{pedidos.length !== 1 ? 's' : ''}
            </span>
            <button onClick={clearFilters} className="text-primario-medio hover:text-primario font-medium">
              Limpiar filtros
            </button>
          </div>
        )}

        {error && (
          <div className="rounded-lg bg-error-suave px-4 py-3 text-sm text-error-fuerte border border-error-borde">
            {error}
          </div>
        )}
      </div>

      {sinOficiosMios ? (
        <div className="py-12 flex flex-col items-center text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-primario-suave flex items-center justify-center text-primario">
            <UserCog size={24} aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-sans font-semibold text-lg">Cargá tus oficios para ver pedidos</h2>
            <p className="text-texto-secundario text-sm">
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
              <p className="text-texto-secundario">
                {hasFilters ? 'No hay pedidos con los filtros seleccionados.' : 'No hay pedidos disponibles.'}
              </p>
              {hasFilters && (
                <button
                  onClick={clearFilters}
                  className="text-primario-medio hover:text-primario text-sm font-medium"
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
            ? 'border-primario-medio bg-primario-suave text-primario'
            : 'border-borde bg-superficie text-texto-medio hover:border-borde-fuerte',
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
        <div className="absolute right-0 top-full mt-1.5 z-30 bg-superficie border border-borde rounded-2xl shadow-lg w-56 overflow-hidden">
          <div className="p-2 border-b border-borde-suave">
            <input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar barrio..."
              className="w-full px-3 py-1.5 text-sm rounded-lg border border-borde focus:outline-none focus:ring-2 focus:ring-foco-suave focus:border-transparent"
            />
          </div>
          <ul className="max-h-52 overflow-y-auto py-1">
            <li>
              <button
                onClick={() => { onChange('ALL'); setOpen(false); setSearch(''); }}
                className={cn(
                  'w-full text-left px-4 py-2 text-sm hover:bg-superficie-hover transition-colors flex items-center gap-2',
                  !isActive ? 'text-primario font-semibold' : 'text-texto-cuerpo',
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
                    'w-full text-left px-4 py-2 text-sm hover:bg-superficie-hover transition-colors flex items-center gap-2',
                    value === barrio ? 'text-primario font-semibold' : 'text-texto-cuerpo',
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
              <li className="px-4 py-3 text-sm text-texto-tenue text-center">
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
    [OrderStatus.ABIERTO]: 'bg-estado-abierto-suave text-estado-abierto',
    [OrderStatus.EN_PROGRESO]: 'bg-estado-en-curso-suave text-estado-en-curso',
    [OrderStatus.FINALIZADO]: 'bg-superficie-hundida text-texto-cuerpo',
    [OrderStatus.CANCELADO]: 'bg-error-tenue text-error-fuerte',
  };

  return (
    <Link to={`/order/${order.id}`} state={linkState}>
      <Card className="hover:border-primario-vivo transition-colors">
        <div className="flex justify-between items-start mb-3">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-primario-suave rounded-xl flex items-center justify-center text-primario flex-shrink-0">
              <Icon size={20} aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-titulo font-semibold text-texto leading-tight">
                {order.titulo || categoryName}
              </h2>
              <p className="text-xs text-texto-secundario">{order.barrio}</p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1 flex-shrink-0">
            <span
              className={cn(
                'text-[10px] font-bold px-2 py-1 rounded-full',
                statusColors[order.estado as OrderStatus],
              )}
            >
              {order.estado === OrderStatus.CANCELADO && order.canceladoPor === 'ADMIN'
                ? 'Dado de baja'
                : ESTADO_PEDIDO_LABEL[order.estado as OrderStatus] ?? order.estado}
            </span>
            {yaPropuse && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-full bg-primario-tenue text-primario-fuerte">
                <CheckCircle size={11} aria-hidden="true" />
                Ya propusiste
              </span>
            )}
          </div>
        </div>

        {fotoPortada ? (
          <div className="flex gap-3 mb-4">
            <p className="text-sm text-texto-medio line-clamp-3 flex-1 min-w-0">{order.descripcion}</p>
            <div className="relative w-16 h-16 flex-shrink-0">
              <img
                src={fotoPortada}
                alt=""
                loading="lazy"
                className="w-16 h-16 rounded-xl object-cover bg-superficie-hundida border border-borde-suave"
                data-testid="foto-portada"
              />
              {cantidadFotos > 1 && (
                <span
                  className="absolute bottom-1 right-1 px-1.5 rounded-full bg-velo/60 text-texto-invertido text-[10px] font-semibold leading-4"
                  aria-label={`${cantidadFotos} fotos`}
                >
                  {cantidadFotos}
                </span>
              )}
            </div>
          </div>
        ) : (
          <p className="text-sm text-texto-medio line-clamp-2 mb-4 h-10">{order.descripcion}</p>
        )}

        <ClienteReputacion cliente={cliente} className="-mt-2 mb-3" />

        <div className="flex justify-between items-center pt-3 border-t border-borde-tenue text-[10px] sm:text-xs">
          <div className="flex flex-col">
            <span className="text-texto-tenue font-medium">Publicado</span>
            <span className="text-texto">{formatDate(order.createdAt)}</span>
          </div>
          <span className="text-primario font-semibold text-xs hover:text-primario-fuerte">
            Ver detalle →
          </span>
        </div>
      </Card>
    </Link>
  );
}

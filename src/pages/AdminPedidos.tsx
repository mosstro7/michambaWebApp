import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban, Image as ImageIcon, MapPin, Search, ShieldAlert, X } from 'lucide-react';
import {
  darDeBajaPedido,
  getAdminPedidos,
  isApiError,
  LIMITES_BAJA,
  type PedidoAdmin,
} from '@/lib/api';
import { OrderStatus } from '@/types';
import { useCategorias } from '@/hooks/useCategorias';
import { Button } from '@/components/ui/Button';
import { FormModal } from '@/components/ui/Modal';
import { Contador } from '@/components/ui/Contador';
import { CuentaDesactivadaBadge } from '@/components/ui/CuentaDesactivada';
import { cn, formatDate } from '@/utils';

const POR_PAGINA = 20;

const ESTADOS: { id: OrderStatus; label: string; className: string }[] = [
  { id: OrderStatus.ABIERTO, label: 'Abierto', className: 'bg-estado-abierto-suave text-estado-abierto' },
  { id: OrderStatus.EN_PROGRESO, label: 'En progreso', className: 'bg-estado-en-curso-suave text-estado-en-curso' },
  { id: OrderStatus.FINALIZADO, label: 'Finalizado', className: 'bg-superficie-hundida text-texto-cuerpo' },
  { id: OrderStatus.CANCELADO, label: 'Cancelado', className: 'bg-error-tenue text-error-fuerte' },
];

function badgeEstado(p: PedidoAdmin) {
  if (p.estado === OrderStatus.CANCELADO && p.canceladoPor === 'ADMIN') {
    return { label: 'Dado de baja', className: 'bg-alerta-tenue text-alerta-texto' };
  }
  return ESTADOS.find((e) => e.id === p.estado) ?? { label: p.estado, className: 'bg-superficie-hundida text-texto-medio' };
}

// Lista de pedidos para moderar: filtros por estado y rubro, búsqueda y
// "Dar de baja" en los ABIERTO.
export function AdminPedidos() {
  const [items, setItems] = useState<PedidoAdmin[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [estados, setEstados] = useState<OrderStatus[]>([]);
  const [categoriaId, setCategoriaId] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [q, setQ] = useState('');
  const [baja, setBaja] = useState<PedidoAdmin | null>(null);
  const [recarga, setRecarga] = useState(0);
  // Solo vale la respuesta del último pedido de datos (los filtros cambian rápido).
  const pedidoActual = useRef(0);

  const { categorias } = useCategorias();

  // La búsqueda se manda cuando se deja de escribir.
  useEffect(() => {
    const t = setTimeout(() => setQ(busqueda.trim()), 350);
    return () => clearTimeout(t);
  }, [busqueda]);

  useEffect(() => {
    const n = ++pedidoActual.current;
    setIsLoading(true);
    setError('');
    getAdminPedidos({ estados, categoriaId: categoriaId || undefined, q: q || undefined, limit: POR_PAGINA })
      .then((pagina) => {
        if (n !== pedidoActual.current) return;
        setItems(pagina.items);
        setNextCursor(pagina.nextCursor);
      })
      .catch((err: Error) => {
        if (n !== pedidoActual.current) return;
        setItems([]);
        setNextCursor(null);
        setError(err.message || 'No se pudieron cargar los pedidos');
      })
      .finally(() => {
        if (n === pedidoActual.current) setIsLoading(false);
      });
  }, [estados, categoriaId, q, recarga]);

  const cargarMas = () => {
    if (!nextCursor) return;
    const n = pedidoActual.current;
    setIsLoadingMore(true);
    getAdminPedidos({ estados, categoriaId: categoriaId || undefined, q: q || undefined, limit: POR_PAGINA, cursor: nextCursor })
      .then((pagina) => {
        if (n !== pedidoActual.current) return;
        setItems((prev) => {
          const vistos = new Set(prev.map((p) => p.id));
          return [...prev, ...pagina.items.filter((p) => !vistos.has(p.id))];
        });
        setNextCursor(pagina.nextCursor);
      })
      .catch((err: Error) => setError(err.message || 'No se pudieron cargar más pedidos'))
      .finally(() => setIsLoadingMore(false));
  };

  const toggleEstado = (e: OrderStatus) =>
    setEstados((prev) => (prev.includes(e) ? prev.filter((x) => x !== e) : [...prev, e]));

  const hayFiltros = estados.length > 0 || !!categoriaId || !!busqueda.trim();

  return (
    <div className="space-y-5 pt-4 pb-20">
      <div>
        <h1 className="text-2xl font-bold">Pedidos</h1>
        <p className="text-texto-secundario text-sm">Todos los pedidos publicados, del más nuevo al más viejo</p>
      </div>

      <div className="space-y-3">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-icono" aria-hidden="true" />
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            maxLength={100}
            placeholder="Buscar por título, descripción o cliente"
            aria-label="Buscar pedidos"
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-borde-fuerte bg-superficie text-sm focus:ring-2 focus:ring-foco focus:border-transparent"
          />
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por estado">
          <Chip activo={estados.length === 0} onClick={() => setEstados([])}>
            Todos
          </Chip>
          {ESTADOS.map((e) => (
            <Chip key={e.id} activo={estados.includes(e.id)} onClick={() => toggleEstado(e.id)}>
              {e.label}
            </Chip>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={categoriaId}
            onChange={(e) => setCategoriaId(e.target.value)}
            aria-label="Filtrar por rubro"
            className="px-3 py-2 rounded-xl border border-borde-fuerte bg-superficie text-sm focus:ring-2 focus:ring-foco focus:border-transparent"
          >
            <option value="">Todos los rubros</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
          {hayFiltros && (
            <button
              type="button"
              onClick={() => {
                setEstados([]);
                setCategoriaId('');
                setBusqueda('');
              }}
              className="text-sm font-semibold text-primario hover:text-primario-oscuro hover:underline"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      {aviso && (
        <div role="status" className="rounded-lg bg-primario-suave px-4 py-3 text-sm text-primario-fuerte border border-primario-borde flex items-start justify-between gap-3">
          <span>{aviso}</span>
          <button onClick={() => setAviso('')} className="opacity-70 hover:opacity-100" aria-label="Cerrar aviso">
            <X size={16} />
          </button>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-lg bg-error-suave px-4 py-3 text-sm text-error-fuerte border border-error-borde">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center py-12">
          <div className="w-8 h-8 border-4 border-primario border-t-transparent rounded-full animate-spin" />
        </div>
      ) : items.length === 0 ? (
        !error && (
          <p className="text-center text-sm text-texto-tenue py-10 bg-superficie rounded-2xl border border-borde-suave">
            {hayFiltros ? 'No hay pedidos con estos filtros.' : 'Todavía no hay pedidos.'}
          </p>
        )
      ) : (
        <ul className="bg-superficie rounded-2xl border border-borde-suave divide-y divide-borde-suave" data-testid="admin-pedidos">
          {items.map((p) => (
            <FilaPedido key={p.id} pedido={p} onDarDeBaja={() => { setAviso(''); setBaja(p); }} />
          ))}
        </ul>
      )}

      {!isLoading && nextCursor && (
        <div className="flex justify-center">
          <Button variant="outline" isLoading={isLoadingMore} onClick={cargarMas}>
            Cargar más
          </Button>
        </div>
      )}

      {baja && (
        <DarDeBajaModal
          pedido={baja}
          onClose={() => setBaja(null)}
          onHecho={(res) => {
            setBaja(null);
            setItems((prev) =>
              prev.map((p) =>
                p.id === res.id
                  ? {
                      ...p,
                      estado: res.estado,
                      canceladoPor: res.canceladoPor,
                      motivoCancelacion: res.motivoCancelacion,
                      canceladoEn: res.canceladoEn,
                      propuestas: { ...p.propuestas, pendientes: 0 },
                    }
                  : p,
              ),
            );
            setAviso(
              `Diste de baja «${baja.titulo}».` +
                (res.propuestasCanceladas > 0
                  ? ` Se cerraron ${res.propuestasCanceladas === 1 ? '1 propuesta' : `${res.propuestasCanceladas} propuestas`}.`
                  : ''),
            );
          }}
          onConflicto={(mensaje) => {
            setBaja(null);
            setError(mensaje);
            setRecarga((n) => n + 1);
          }}
        />
      )}
    </div>
  );
}

function Chip({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={activo}
      onClick={onClick}
      className={cn(
        'px-3 py-1.5 rounded-full border text-sm font-medium transition-colors',
        activo
          ? 'bg-primario border-primario text-texto-invertido'
          : 'bg-superficie border-borde-fuerte text-texto-cuerpo hover:border-primario-medio hover:text-primario',
      )}
    >
      {children}
    </button>
  );
}

function FilaPedido({ pedido: p, onDarDeBaja }: { pedido: PedidoAdmin; onDarDeBaja: () => void }) {
  const badge = badgeEstado(p);
  const nombreCliente = `${p.cliente.nombre} ${p.cliente.apellido ?? ''}`.trim();
  return (
    <li className="px-4 py-3 space-y-2" data-estado={p.estado}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link to={`/order/${p.id}`} className="font-semibold text-texto hover:text-primario hover:underline break-words">
            {p.titulo}
          </Link>
          <p className="text-xs text-texto-secundario flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
            <span>{p.categoria?.nombre}</span>
            <span className="inline-flex items-center gap-0.5">
              <MapPin size={11} aria-hidden="true" />
              {p.barrio}
            </span>
            <span>{formatDate(p.createdAt)}</span>
          </p>
        </div>
        <span className={cn('text-[10px] font-bold uppercase px-2 py-1 rounded-full flex-shrink-0', badge.className)}>
          {badge.label}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <Link
          to={`/admin/actividad/usuario/${p.cliente.id}`}
          state={{ nombre: nombreCliente, rol: 'CLIENTE' }}
          className="font-medium text-texto-oscuro hover:text-primario hover:underline"
        >
          {nombreCliente}
        </Link>
        <span className="text-xs text-texto-tenue break-all">{p.cliente.email}</span>
        {p.cliente.activo === false && <CuentaDesactivadaBadge />}
      </div>

      {p.estado === OrderStatus.CANCELADO && p.canceladoPor === 'ADMIN' && p.motivoCancelacion && (
        <p className="text-xs text-alerta-oscuro bg-alerta-suave border border-alerta-tenue rounded-lg px-2.5 py-1.5 break-words">
          <ShieldAlert size={12} className="inline mr-1 -mt-0.5" aria-hidden="true" />
          {p.motivoCancelacion}
        </p>
      )}

      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-texto-secundario">
          {p.propuestas.total === 1 ? '1 propuesta' : `${p.propuestas.total} propuestas`}
          {p.propuestas.pendientes > 0 && (
            <span className="text-alerta font-semibold">
              {' · '}
              {p.propuestas.pendientes === 1 ? '1 pendiente' : `${p.propuestas.pendientes} pendientes`}
            </span>
          )}
          {!!p.cantidadFotos && (
            <span className="inline-flex items-center gap-0.5 ml-2 align-middle" data-testid="cantidad-fotos">
              <ImageIcon size={12} aria-hidden="true" />
              {p.cantidadFotos === 1 ? '1 foto' : `${p.cantidadFotos} fotos`}
            </span>
          )}
        </p>
        {p.estado === OrderStatus.ABIERTO && (
          <Button
            size="sm"
            variant="outline"
            leftIcon={<Ban size={14} />}
            className="border-error-borde text-error-texto hover:bg-error-suave flex-shrink-0"
            onClick={onDarDeBaja}
          >
            Dar de baja
          </Button>
        )}
      </div>
    </li>
  );
}

function DarDeBajaModal({
  pedido,
  onClose,
  onHecho,
  onConflicto,
}: {
  pedido: PedidoAdmin;
  onClose: () => void;
  onHecho: (res: Awaited<ReturnType<typeof darDeBajaPedido>>) => void;
  onConflicto: (mensaje: string) => void;
}) {
  const [motivo, setMotivo] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const largo = motivo.trim().length;
  const valido = largo >= LIMITES_BAJA.min && largo <= LIMITES_BAJA.max;
  const pendientes = pedido.propuestas.pendientes;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valido) return;
    setError('');
    setIsSubmitting(true);
    try {
      onHecho(await darDeBajaPedido(pedido.id, motivo));
    } catch (err) {
      const mensaje = (err as Error).message || 'No se pudo dar de baja el pedido';
      if (isApiError(err, 'PEDIDO_NO_ABIERTO') || (isApiError(err) && err.status === 404)) {
        onConflicto(mensaje);
        return;
      }
      setError(mensaje);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormModal title="Dar de baja el pedido" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="rounded-lg bg-error-suave px-4 py-3 text-sm text-error-fuerte border border-error-borde">
            {error}
          </div>
        )}
        <p className="text-sm font-semibold text-texto break-words">«{pedido.titulo}»</p>
        <ul className="text-sm text-texto-medio space-y-1 list-disc pl-5">
          <li>El pedido queda cancelado y no se puede reabrir.</li>
          <li>El cliente recibe un aviso con el motivo.</li>
          {pendientes > 0 ? (
            <li>
              {pendientes === 1 ? 'El especialista con una propuesta pendiente' : `Los ${pendientes} especialistas con propuestas pendientes`}{' '}
              ven "dado de baja por moderación", sin el motivo. No les consume cupo.
            </li>
          ) : (
            <li>No tiene propuestas pendientes.</li>
          )}
        </ul>
        <div>
          <label htmlFor="motivo-baja" className="block text-sm font-medium text-texto-cuerpo mb-1">
            Motivo <span className="font-normal text-texto-tenue">(lo ve el cliente)</span>
          </label>
          <textarea
            id="motivo-baja"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Por ejemplo: la descripción tiene datos de contacto"
            disabled={isSubmitting}
            className="w-full px-4 py-3 rounded-xl border border-borde-fuerte focus:ring-2 focus:ring-foco focus:border-transparent min-h-[100px] text-sm"
          />
          <Contador valor={motivo} min={LIMITES_BAJA.min} max={LIMITES_BAJA.max} />
        </div>
        <div className="flex gap-3">
          <Button type="button" variant="outline" className="flex-1" onClick={onClose} disabled={isSubmitting}>
            Volver
          </Button>
          <Button type="submit" variant="danger" className="flex-1" isLoading={isSubmitting} disabled={!valido}>
            Dar de baja
          </Button>
        </div>
      </form>
    </FormModal>
  );
}

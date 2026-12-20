import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Ban,
  Megaphone,
  Pencil,
  CheckCircle,
  ClipboardList,
  Eye,
  EyeOff,
  Crown,
  FileCheck,
  FileText,
  Flag,
  Image as ImageIcon,
  Inbox,
  LogIn,
  RotateCcw,
  ShieldAlert,
  Star,
  UserCheck,
  UserRound,
  UserX,
  type LucideIcon,
} from 'lucide-react';
import {
  getAuditoria,
  getAuditoriaPedido,
  getAuditoriaUsuario,
  type FiltrosAuditoria,
  type ItemAuditoria,
  type PaginaAuditoria,
} from '@/lib/api';
import {
  ACCIONES_ALERTA,
  GRUPOS_AUDITORIA,
  armarFrase,
  grupoDe,
  haceCuanto,
  nombreUsuario,
  type GrupoAuditoria,
  type ParteFrase,
} from '@/lib/auditoria';
import { useCategorias } from '@/hooks/useCategorias';
import { Button } from '@/components/ui/Button';
import { cn, formatDateTime } from '@/utils';

export type FuenteActividad =
  | { tipo: 'general' }
  | { tipo: 'usuario'; id: string }
  | { tipo: 'pedido'; id: string };

const POR_PAGINA = 20;

// Colores sueltos a propósito (no van a tokens): como los de los avatares,
// sirven para distinguir categorías entre sí, no son de la marca.
const ESTILO_GRUPO: Record<GrupoAuditoria, { icon: LucideIcon; className: string }> = {
  cuentas: { icon: UserRound, className: 'bg-slate-100 text-slate-600' },
  pedidos: { icon: ClipboardList, className: 'bg-blue-100 text-blue-700' },
  propuestas: { icon: FileText, className: 'bg-teal-100 text-teal-700' },
  resenas: { icon: Star, className: 'bg-amber-100 text-amber-700' },
  solicitudes: { icon: Inbox, className: 'bg-indigo-100 text-indigo-700' },
  documentos: { icon: FileCheck, className: 'bg-cyan-100 text-cyan-700' },
  reportes: { icon: Flag, className: 'bg-rose-100 text-rose-700' },
};

const ICONO_ACCION: Partial<Record<string, LucideIcon>> = {
  LOGIN: LogIn,
  LOGIN_FALLIDO: ShieldAlert,
  LOGIN_BLOQUEADO: ShieldAlert,
  USUARIO_DESACTIVADO: UserX,
  USUARIO_REACTIVADO: UserCheck,
  PLAN_CAMBIADO: Crown,
  PREMIUM_CANCELADO: Crown,
  PREMIUM_REANUDADO: Crown,
  PLAN_VENCIDO: Crown,
  PROPUESTA_ACEPTADA: CheckCircle,
  PROPUESTA_DESISTIDA: RotateCcw,
  PEDIDO_EDITADO: Pencil,
  PEDIDO_DADO_DE_BAJA: Ban,
  AVISO_ENVIADO: Megaphone,
  FOTO_SUBIDA: ImageIcon,
  FOTO_BORRADA: ImageIcon,
  FOTO_MODERADA: ShieldAlert,
  RESENA_OCULTADA: EyeOff,
  RESENA_MOSTRADA: Eye,
};

function cargar(fuente: FuenteActividad, f: FiltrosAuditoria): Promise<PaginaAuditoria> {
  if (fuente.tipo === 'usuario') return getAuditoriaUsuario(fuente.id, f);
  if (fuente.tipo === 'pedido') return getAuditoriaPedido(fuente.id, f);
  return getAuditoria(f);
}

// Fecha del input (yyyy-mm-dd, hora local) a ISO: desde el inicio del día
// hasta el último milisegundo, porque el backend toma los dos extremos inclusive.
function inicioDelDia(d: string) {
  return new Date(`${d}T00:00:00`).toISOString();
}
function finDelDia(d: string) {
  return new Date(`${d}T23:59:59.999`).toISOString();
}

export function ActividadLista({
  fuente,
  conFiltros = true,
  vacio = 'Todavía no hay actividad registrada.',
}: {
  fuente: FuenteActividad;
  conFiltros?: boolean;
  vacio?: string;
}) {
  const [items, setItems] = useState<ItemAuditoria[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [grupos, setGrupos] = useState<GrupoAuditoria[]>([]);
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  // Solo vale la respuesta del último pedido: si los filtros cambian mientras
  // otro está en vuelo, el viejo se descarta.
  const pedidoActual = useRef(0);

  const { categorias } = useCategorias();
  const nombreCategoria = useCallback(
    (id: string) => categorias.find((c) => c.id === id)?.nombre ?? 'un rubro',
    [categorias],
  );

  const fuenteKey = fuente.tipo === 'general' ? 'general' : `${fuente.tipo}:${fuente.id}`;

  const filtros = useMemo<FiltrosAuditoria>(() => {
    const acciones = GRUPOS_AUDITORIA.filter((g) => grupos.includes(g.id)).flatMap((g) => g.acciones);
    return {
      limit: POR_PAGINA,
      acciones,
      desde: desde ? inicioDelDia(desde) : undefined,
      hasta: hasta ? finDelDia(hasta) : undefined,
    };
  }, [grupos, desde, hasta]);

  useEffect(() => {
    const n = ++pedidoActual.current;
    setIsLoading(true);
    setError('');
    cargar(fuente, filtros)
      .then((pagina) => {
        if (n !== pedidoActual.current) return;
        setItems(pagina.items);
        setNextCursor(pagina.nextCursor);
      })
      .catch((err: Error) => {
        if (n !== pedidoActual.current) return;
        setItems([]);
        setNextCursor(null);
        setError(err.message || 'No se pudo cargar la actividad');
      })
      .finally(() => {
        if (n === pedidoActual.current) setIsLoading(false);
      });
    // fuenteKey resume la fuente: el objeto cambia de identidad en cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fuenteKey, filtros]);

  const cargarMas = () => {
    if (!nextCursor) return;
    const n = pedidoActual.current;
    setIsLoadingMore(true);
    cargar(fuente, { ...filtros, cursor: nextCursor })
      .then((pagina) => {
        if (n !== pedidoActual.current) return;
        setItems((prev) => {
          const vistos = new Set(prev.map((i) => i.id));
          return [...prev, ...pagina.items.filter((i) => !vistos.has(i.id))];
        });
        setNextCursor(pagina.nextCursor);
      })
      .catch((err: Error) => setError(err.message || 'No se pudo cargar más actividad'))
      .finally(() => setIsLoadingMore(false));
  };

  const toggleGrupo = (g: GrupoAuditoria) =>
    setGrupos((prev) => (prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]));

  const hayFiltros = grupos.length > 0 || !!desde || !!hasta;

  return (
    <div className="space-y-4">
      {conFiltros && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por tipo">
            <ChipFiltro activo={grupos.length === 0} onClick={() => setGrupos([])}>
              Todo
            </ChipFiltro>
            {GRUPOS_AUDITORIA.map((g) => (
              <ChipFiltro key={g.id} activo={grupos.includes(g.id)} onClick={() => toggleGrupo(g.id)}>
                {g.label}
              </ChipFiltro>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-3 text-sm">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-texto-secundario">Desde</span>
              <input
                type="date"
                value={desde}
                max={hasta || undefined}
                onChange={(e) => setDesde(e.target.value)}
                className="px-3 py-2 rounded-xl border border-borde-fuerte bg-superficie focus:ring-2 focus:ring-foco focus:border-transparent"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-texto-secundario">Hasta</span>
              <input
                type="date"
                value={hasta}
                min={desde || undefined}
                onChange={(e) => setHasta(e.target.value)}
                className="px-3 py-2 rounded-xl border border-borde-fuerte bg-superficie focus:ring-2 focus:ring-foco focus:border-transparent"
              />
            </label>
            {hayFiltros && (
              <button
                type="button"
                onClick={() => {
                  setGrupos([]);
                  setDesde('');
                  setHasta('');
                }}
                className="px-2 py-2 text-sm font-semibold text-primario hover:text-primario-oscuro hover:underline"
              >
                Limpiar filtros
              </button>
            )}
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-lg bg-error-suave px-4 py-3 text-sm text-error-fuerte border border-error-borde">{error}</div>
      )}

      {isLoading ? (
        <div className="flex justify-center py-12">
          <div className="w-8 h-8 border-4 border-primario border-t-transparent rounded-full animate-spin" />
        </div>
      ) : items.length === 0 ? (
        !error && (
          <p className="text-center text-sm text-texto-tenue py-10 bg-superficie rounded-2xl border border-borde-suave">
            {hayFiltros ? 'No hay actividad con estos filtros.' : vacio}
          </p>
        )
      ) : (
        <ul className="bg-superficie rounded-2xl border border-borde-suave divide-y divide-borde-suave" data-testid="actividad-lista">
          {items.map((item) => (
            <FilaActividad key={item.id} item={item} nombreCategoria={nombreCategoria} />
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
    </div>
  );
}

function ChipFiltro({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: React.ReactNode }) {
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

function FilaActividad({ item, nombreCategoria }: { item: ItemAuditoria; nombreCategoria: (id: string) => string }) {
  const grupo = grupoDe(item.accion);
  const estilo = grupo ? ESTILO_GRUPO[grupo] : ESTILO_GRUPO.cuentas;
  const Icono = ICONO_ACCION[item.accion] ?? estilo.icon;
  const alerta = ACCIONES_ALERTA.has(item.accion);
  const partes = armarFrase(item, nombreCategoria);

  return (
    <li className="flex items-start gap-3 px-4 py-3" data-accion={item.accion}>
      <div
        className={cn(
          'w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5',
          alerta ? 'bg-error-tenue text-error-fuerte' : estilo.className,
        )}
        aria-hidden="true"
      >
        <Icono size={18} />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm md:text-base text-texto-oscuro leading-snug break-words">
          {partes.map((p, i) => (
            <Parte key={i} parte={p} />
          ))}
        </p>
        <p className="text-xs text-texto-tenue mt-1">
          <time dateTime={item.createdAt} title={formatDateTime(item.createdAt)}>
            {haceCuanto(item.createdAt)}
          </time>
          <span aria-hidden="true"> · </span>
          {formatDateTime(item.createdAt)}
        </p>
      </div>
    </li>
  );
}

function Parte({ parte }: { parte: ParteFrase }) {
  if (typeof parte === 'string') return <>{parte}</>;
  if (parte.tipo === 'destacado') return <span className="font-semibold text-texto">{parte.texto}</span>;
  if (parte.tipo === 'pedido') {
    if (parte.eliminado || !parte.titulo) return <span className="italic text-texto-secundario">un pedido eliminado</span>;
    return (
      <Link to={`/order/${parte.id}`} className="font-semibold text-primario hover:text-primario-oscuro hover:underline">
        «{parte.titulo}»
      </Link>
    );
  }
  const u = parte.usuario;
  const nombre = nombreUsuario(u);
  if (u.eliminado) return <span className="italic text-texto-secundario">{nombre}</span>;
  return (
    <>
      <Link
        to={`/admin/actividad/usuario/${u.id}`}
        state={{ nombre, rol: u.rol }}
        className="font-semibold text-texto hover:text-primario hover:underline"
      >
        {nombre}
      </Link>
      {u.activo === false && (
        <span className="ml-1 align-middle text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-superficie-marcada text-texto-medio">
          desactivado
        </span>
      )}
    </>
  );
}

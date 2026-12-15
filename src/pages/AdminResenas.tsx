import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Eye, EyeOff, X } from 'lucide-react';
import {
  getResenasAdmin,
  ocultarResena,
  mostrarResena,
  isApiError,
  LIMITE_MOTIVO_OCULTAR,
  type DireccionResena,
  type ResenaAdmin,
} from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { FormModal } from '@/components/ui/Modal';
import { Contador } from '@/components/ui/Contador';
import { CuentaDesactivadaBadge } from '@/components/ui/CuentaDesactivada';
import { DesenlaceBadge, StarDisplay } from '@/components/ui/Resenas';
import { cn, formatDate } from '@/utils';

const POR_PAGINA = 20;

type FiltroOculta = 'todas' | 'visibles' | 'ocultas';

const DIRECCIONES: { id: DireccionResena | ''; label: string }[] = [
  { id: '', label: 'Todas' },
  { id: 'CLIENTE_A_ESPECIALISTA', label: 'De clientes' },
  { id: 'ESPECIALISTA_A_CLIENTE', label: 'De especialistas' },
];

const ESTADOS: { id: FiltroOculta; label: string }[] = [
  { id: 'todas', label: 'Todas' },
  { id: 'visibles', label: 'Visibles' },
  { id: 'ocultas', label: 'Ocultas' },
];

function nombre(p: { nombre: string; apellido: string }) {
  return `${p.nombre} ${p.apellido ?? ''}`.trim();
}

// Moderación de reseñas: lista de las más nuevas primero, filtros por
// dirección y por oculta, "Ocultar" con motivo y "Mostrar".
export function AdminResenas() {
  const [items, setItems] = useState<ResenaAdmin[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [direccion, setDireccion] = useState<DireccionResena | ''>('');
  const [estado, setEstado] = useState<FiltroOculta>('todas');
  const [ocultando, setOcultando] = useState<ResenaAdmin | null>(null);
  const [mostrandoId, setMostrandoId] = useState<string | null>(null);
  const pedidoActual = useRef(0);

  const filtros = () => ({
    direccion: direccion || undefined,
    oculta: estado === 'todas' ? undefined : estado === 'ocultas',
    limit: POR_PAGINA,
  });

  useEffect(() => {
    const n = ++pedidoActual.current;
    setIsLoading(true);
    setError('');
    getResenasAdmin(filtros())
      .then((pagina) => {
        if (n !== pedidoActual.current) return;
        setItems(pagina.items);
        setNextCursor(pagina.nextCursor);
      })
      .catch((err: Error) => {
        if (n !== pedidoActual.current) return;
        setItems([]);
        setNextCursor(null);
        setError(err.message || 'No se pudieron cargar las reseñas');
      })
      .finally(() => {
        if (n === pedidoActual.current) setIsLoading(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [direccion, estado]);

  const cargarMas = () => {
    if (!nextCursor) return;
    const n = pedidoActual.current;
    setIsLoadingMore(true);
    getResenasAdmin({ ...filtros(), cursor: nextCursor })
      .then((pagina) => {
        if (n !== pedidoActual.current) return;
        setItems((prev) => {
          const vistos = new Set(prev.map((r) => r.id));
          return [...prev, ...pagina.items.filter((r) => !vistos.has(r.id))];
        });
        setNextCursor(pagina.nextCursor);
      })
      .catch((err: Error) => setError(err.message || 'No se pudieron cargar más reseñas'))
      .finally(() => setIsLoadingMore(false));
  };

  // Con un filtro de estado, la reseña que cambió deja de pertenecer a la lista.
  const aplicar = (r: ResenaAdmin) => {
    setItems((prev) =>
      estado === 'todas' || (estado === 'ocultas') === r.oculta
        ? prev.map((x) => (x.id === r.id ? r : x))
        : prev.filter((x) => x.id !== r.id),
    );
  };

  const mostrar = async (r: ResenaAdmin) => {
    setAviso('');
    setError('');
    setMostrandoId(r.id);
    try {
      const res = await mostrarResena(r.id);
      aplicar(res);
      setAviso(`La reseña de ${nombre(autor(res))} vuelve a estar visible.`);
    } catch (err) {
      setError((err as Error).message || 'No se pudo mostrar la reseña');
      // Ya estaba visible (otro admin): se marca como visible.
      if (isApiError(err, 'RESENA_NO_OCULTA')) aplicar({ ...r, oculta: false, ocultaEn: null, ocultaPorId: null, motivoOcultamiento: null });
    } finally {
      setMostrandoId(null);
    }
  };

  return (
    <div className="space-y-5 pt-4 pb-20">
      <div>
        <Link to="/admin" className="inline-flex items-center gap-1 text-sm text-texto-secundario hover:text-primario mb-2">
          <ArrowLeft size={14} aria-hidden="true" />
          Panel
        </Link>
        <h1 className="text-2xl font-bold">Moderar reseñas</h1>
        <p className="text-texto-secundario text-sm">
          Una reseña oculta sale del perfil y de los promedios. Su autor recibe un aviso con el motivo.
        </p>
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por quién la escribió">
          {DIRECCIONES.map((d) => (
            <Chip key={d.id || 'todas'} activo={direccion === d.id} onClick={() => setDireccion(d.id)}>
              {d.label}
            </Chip>
          ))}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por estado">
          {ESTADOS.map((e) => (
            <Chip key={e.id} activo={estado === e.id} onClick={() => setEstado(e.id)}>
              {e.label}
            </Chip>
          ))}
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
            No hay reseñas con estos filtros.
          </p>
        )
      ) : (
        <ul className="bg-superficie rounded-2xl border border-borde-suave divide-y divide-borde-suave" data-testid="admin-resenas">
          {items.map((r) => (
            <FilaResena
              key={r.id}
              resena={r}
              mostrando={mostrandoId === r.id}
              onOcultar={() => { setAviso(''); setError(''); setOcultando(r); }}
              onMostrar={() => mostrar(r)}
            />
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

      {ocultando && (
        <OcultarModal
          resena={ocultando}
          onClose={() => setOcultando(null)}
          onHecho={(res) => {
            setOcultando(null);
            aplicar(res);
            setAviso(`Ocultaste la reseña de ${nombre(autor(res))}. Le avisamos con el motivo.`);
          }}
          onConflicto={(mensaje, res) => {
            setOcultando(null);
            setError(mensaje);
            if (res) aplicar(res);
          }}
        />
      )}
    </div>
  );
}

function autor(r: ResenaAdmin) {
  return r.direccion === 'CLIENTE_A_ESPECIALISTA' ? r.cliente : r.especialista;
}

function resenado(r: ResenaAdmin) {
  return r.direccion === 'CLIENTE_A_ESPECIALISTA' ? r.especialista : r.cliente;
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

export function OcultaBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-badge-oscuro text-texto-invertido',
        className,
      )}
    >
      <EyeOff size={11} aria-hidden="true" />
      Oculta
    </span>
  );
}

function FilaResena({
  resena: r,
  mostrando,
  onOcultar,
  onMostrar,
}: {
  resena: ResenaAdmin;
  mostrando: boolean;
  onOcultar: () => void;
  onMostrar: () => void;
}) {
  const de = autor(r);
  const a = resenado(r);
  const linkPersona = (p: ResenaAdmin['cliente'], rol: 'CLIENTE' | 'ESPECIALISTA') => (
    <Link
      to={`/admin/actividad/usuario/${p.id}`}
      state={{ nombre: nombre(p), rol }}
      className="font-semibold text-texto hover:text-primario hover:underline"
    >
      {nombre(p)}
    </Link>
  );
  const rolDe = r.direccion === 'CLIENTE_A_ESPECIALISTA' ? 'CLIENTE' : 'ESPECIALISTA';
  const rolA = rolDe === 'CLIENTE' ? 'ESPECIALISTA' : 'CLIENTE';

  return (
    <li className={cn('px-4 py-3 space-y-2', r.oculta && 'bg-superficie-suave')} data-oculta={r.oculta}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
          {linkPersona(de, rolDe)}
          {de.activo === false && <CuentaDesactivadaBadge />}
          <ArrowRight size={13} className="text-icono" aria-label="sobre" />
          {linkPersona(a, rolA)}
          {a.activo === false && <CuentaDesactivadaBadge />}
        </p>
        {r.oculta && <OcultaBadge className="flex-shrink-0" />}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <StarDisplay value={r.puntuacion} size={14} />
        <DesenlaceBadge desenlace={r.desenlace} />
        <span className="text-xs text-texto-tenue">{formatDate(r.creadoEn)}</span>
      </div>

      {r.comentario ? (
        <p className={cn('text-sm italic break-words', r.oculta ? 'text-texto-secundario' : 'text-texto-cuerpo')}>"{r.comentario}"</p>
      ) : (
        <p className="text-xs text-texto-tenue">Sin comentario</p>
      )}

      <p className="text-xs text-texto-secundario">
        Pedido:{' '}
        <Link to={`/order/${r.pedido.id}`} className="font-medium text-primario hover:underline break-words">
          {r.pedido.titulo}
        </Link>
      </p>

      {r.oculta && r.motivoOcultamiento && (
        <p className="text-xs text-texto-cuerpo bg-superficie border border-borde rounded-lg px-2.5 py-1.5 break-words">
          <span className="font-semibold">Motivo:</span> {r.motivoOcultamiento}
          {r.ocultaEn && <span className="text-texto-tenue"> · {formatDate(r.ocultaEn)}</span>}
        </p>
      )}

      <div className="flex justify-end">
        {r.oculta ? (
          <Button size="sm" variant="outline" leftIcon={<Eye size={14} />} isLoading={mostrando} onClick={onMostrar}>
            Mostrar
          </Button>
        ) : (
          <Button
            size="sm"
            variant="outline"
            leftIcon={<EyeOff size={14} />}
            className="border-error-borde text-error-texto hover:bg-error-suave"
            onClick={onOcultar}
          >
            Ocultar
          </Button>
        )}
      </div>
    </li>
  );
}

function OcultarModal({
  resena,
  onClose,
  onHecho,
  onConflicto,
}: {
  resena: ResenaAdmin;
  onClose: () => void;
  onHecho: (r: ResenaAdmin) => void;
  // res: la reseña como quedó, si se sabe (ya estaba oculta).
  onConflicto: (mensaje: string, res?: ResenaAdmin) => void;
}) {
  const [motivo, setMotivo] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const largo = motivo.trim().length;
  const valido = largo >= 1 && largo <= LIMITE_MOTIVO_OCULTAR;
  const de = autor(resena);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valido) {
      setError('El motivo es obligatorio.');
      return;
    }
    setError('');
    setIsSubmitting(true);
    try {
      onHecho(await ocultarResena(resena.id, motivo));
    } catch (err) {
      const mensaje = (err as Error).message || 'No se pudo ocultar la reseña';
      if (isApiError(err, 'RESENA_YA_OCULTA')) {
        onConflicto(mensaje, { ...resena, oculta: true });
        return;
      }
      if (isApiError(err) && err.status === 404) {
        onConflicto(mensaje);
        return;
      }
      setError(mensaje);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormModal title="Ocultar reseña" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error && (
          <div role="alert" className="rounded-lg bg-error-suave px-4 py-3 text-sm text-error-fuerte border border-error-borde">
            {error}
          </div>
        )}
        <div className="rounded-xl bg-superficie-suave border border-borde-suave px-3 py-2 space-y-1">
          <StarDisplay value={resena.puntuacion} size={14} />
          {resena.comentario && <p className="text-sm italic text-texto-cuerpo break-words">"{resena.comentario}"</p>}
          <p className="text-xs text-texto-secundario">— {nombre(de)}</p>
        </div>
        <ul className="text-sm text-texto-medio space-y-1 list-disc pl-5">
          <li>Sale del perfil y de los promedios. La podés volver a mostrar.</li>
          <li>{nombre(de)} recibe un aviso con el motivo y no puede escribir otra para este trabajo.</li>
        </ul>
        <div>
          <label htmlFor="motivo-ocultar" className="block text-sm font-medium text-texto-cuerpo mb-1">
            Motivo <span className="font-normal text-texto-tenue">(lo ve quien la escribió)</span>
          </label>
          <textarea
            id="motivo-ocultar"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Por ejemplo: el comentario tiene insultos"
            disabled={isSubmitting}
            className="w-full px-4 py-3 rounded-xl border border-borde-fuerte focus:ring-2 focus:ring-foco focus:border-transparent min-h-[100px] text-sm"
          />
          <Contador valor={motivo} max={LIMITE_MOTIVO_OCULTAR} />
        </div>
        <div className="flex gap-3">
          <Button type="button" variant="outline" className="flex-1" onClick={onClose} disabled={isSubmitting}>
            Volver
          </Button>
          <Button type="submit" variant="danger" className="flex-1" isLoading={isSubmitting} disabled={!valido}>
            Ocultar
          </Button>
        </div>
      </form>
    </FormModal>
  );
}

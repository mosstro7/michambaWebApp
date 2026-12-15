import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';
import {
  aprobarSolicitud,
  rechazarSolicitud,
  isApiError,
  type Solicitud,
} from '@/lib/api';
import { FormModal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { CambioChips } from '@/components/ui/CategoryMultiSelect';
import { formatDate } from '@/utils';

const TIPO_LABEL: Record<Solicitud['tipo'], string> = {
  CAMBIO_RUBRO_PEDIDO: 'Cambio de rubro de un pedido',
  CAMBIO_OFICIOS: 'Cambio de oficios',
  CAMBIO_PLAN: 'Pasar a Premium',
};

interface Props {
  pendientes: Solicitud[];
  isLoading: boolean;
  loadError: string;
  // resultado: la solicitud revisada (no viene si salió de la lista por un 409).
  onResuelta: (id: string, resultado?: Solicitud) => void;
  onClose: () => void;
}

// Cola de solicitudes PENDIENTE: el admin aprueba o rechaza (con motivo
// obligatorio). Al resolver una, sale de la lista. En mobile es una hoja inferior.
export function RevisionSolicitudesModal({ pendientes, isLoading, loadError, onResuelta, onClose }: Props) {
  const [rechazandoId, setRechazandoId] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const resolver = async (s: Solicitud, accion: 'aprobar' | 'rechazar') => {
    const motivoLimpio = motivo.trim();
    if (accion === 'rechazar' && !motivoLimpio) {
      setError('Escribí el motivo del rechazo.');
      return;
    }
    setError('');
    setBusyId(s.id);
    try {
      const resultado =
        accion === 'aprobar' ? await aprobarSolicitud(s.id) : await rechazarSolicitud(s.id, motivoLimpio);
      setRechazandoId(null);
      setMotivo('');
      onResuelta(s.id, resultado);
    } catch (err) {
      const msg = (err as Error).message || 'No se pudo guardar la revisión';
      // PEDIDO_NO_ABIERTO: sigue pendiente (se puede rechazar). Otro 409: ya no
      // está pendiente (la canceló el usuario u otro admin), sale de la lista.
      if (isApiError(err) && err.status === 409 && err.code !== 'PEDIDO_NO_ABIERTO') {
        onResuelta(s.id);
        setError(`${msg} Se quitó de la lista.`);
      } else {
        setError(msg);
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <FormModal title="Solicitudes pendientes" onClose={onClose}>
      {isLoading && <p className="text-sm text-texto-tenue">Cargando...</p>}
      {loadError && <p className="text-sm text-error-texto">{loadError}</p>}
      {!isLoading && !loadError && pendientes.length === 0 && (
        <p className="text-sm text-texto-secundario text-center py-6">No hay solicitudes pendientes.</p>
      )}
      {error && (
        <div className="rounded-lg bg-error-suave px-3 py-2 text-sm text-error-fuerte border border-error-borde">{error}</div>
      )}

      <ul className="divide-y divide-borde-suave">
        {pendientes.map((s) => {
          const busy = busyId === s.id;
          const esRubro = s.tipo === 'CAMBIO_RUBRO_PEDIDO';
          const solicitante = s.solicitante ? `${s.solicitante.nombre} ${s.solicitante.apellido}`.trim() : 'Usuario';
          return (
            <li key={s.id} className="py-3 space-y-2">
              <div className="min-w-0 space-y-1">
                <p className="text-[11px] font-bold text-primario">{TIPO_LABEL[s.tipo]}</p>
                <p className="text-sm">
                  {!esRubro && s.solicitante ? (
                    <Link
                      to={`/especialistas/${s.solicitante.id}`}
                      onClick={onClose}
                      className="font-semibold text-texto hover:text-primario hover:underline"
                    >
                      {solicitante}
                    </Link>
                  ) : (
                    <span className="font-semibold text-texto">{solicitante}</span>
                  )}
                  <span className="text-xs text-texto-secundario"> · {formatDate(s.createdAt)}</span>
                </p>
                {esRubro && s.pedido && (
                  <p className="text-xs text-texto-secundario">
                    Pedido:{' '}
                    <Link
                      to={`/order/${s.pedido.id}`}
                      onClick={onClose}
                      className="font-medium text-primario hover:underline"
                    >
                      {s.pedido.titulo}
                    </Link>
                  </p>
                )}
              </div>

              {s.tipo === 'CAMBIO_PLAN' ? (
                <p className="flex flex-wrap items-center gap-1.5 text-sm">
                  <span className="text-texto-medio">Gratuito</span>
                  <ArrowRight size={14} className="text-icono" aria-label="a" />
                  <span className="font-semibold text-texto">Premium</span>
                </p>
              ) : esRubro ? (
                <p className="flex flex-wrap items-center gap-1.5 text-sm">
                  <span className="text-texto-medio">{s.actuales[0]?.nombre ?? '—'}</span>
                  <ArrowRight size={14} className="text-icono" aria-label="a" />
                  <span className="font-semibold text-texto">{s.propuestas[0]?.nombre ?? '—'}</span>
                </p>
              ) : (
                <div className="space-y-1.5">
                  {(s.agrega ?? []).length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[11px] font-bold text-texto-secundario">Agrega</p>
                      <CambioChips items={s.agrega!} tipo="agrega" />
                    </div>
                  )}
                  {(s.quita ?? []).length > 0 && (
                    <div className="space-y-1">
                      <p className="text-[11px] font-bold text-texto-secundario">Quita</p>
                      <CambioChips items={s.quita!} tipo="quita" />
                    </div>
                  )}
                </div>
              )}

              {s.motivo && (
                <p className="text-xs text-texto-medio italic bg-superficie-suave rounded-lg px-3 py-2">"{s.motivo}"</p>
              )}

              {rechazandoId === s.id ? (
                <div className="space-y-2">
                  <textarea
                    autoFocus
                    value={motivo}
                    onChange={(e) => setMotivo(e.target.value)}
                    placeholder="Motivo del rechazo (lo ve quien lo pidió)"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-borde-fuerte focus:ring-2 focus:ring-foco focus:border-transparent min-h-[70px]"
                    disabled={busy}
                  />
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => { setRechazandoId(null); setMotivo(''); setError(''); }}
                      disabled={busy}
                    >
                      Cancelar
                    </Button>
                    <Button size="sm" variant="danger" isLoading={busy} onClick={() => resolver(s, 'rechazar')}>
                      Rechazar
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="aceptar"
                    leftIcon={<Check size={14} aria-hidden="true" />}
                    isLoading={busy}
                    disabled={busyId !== null}
                    onClick={() => resolver(s, 'aprobar')}
                  >
                    Aprobar
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-error-texto hover:text-error-fuerte"
                    disabled={busyId !== null}
                    onClick={() => { setRechazandoId(s.id); setMotivo(''); setError(''); }}
                  >
                    Rechazar
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </FormModal>
  );
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Eye } from 'lucide-react';
import {
  getUrlVerificacionAdmin,
  revisarVerificacion,
  type VerificacionAdmin,
} from '@/lib/api';
import { FormModal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { TIPO_LABEL, formatBytes } from '@/components/ui/VerificacionSection';
import { VisorDocumento } from '@/components/ui/VisorDocumento';
import { formatDate } from '@/utils';

interface Props {
  pendientes: VerificacionAdmin[];
  isLoading: boolean;
  loadError: string;
  onRevisada: (id: string) => void;
  onClose: () => void;
}

// Lista de documentación PENDIENTE para que el admin la apruebe o la rechace.
// Al revisar una, sale de la lista (deja de estar pendiente).
export function RevisionVerificacionesModal({ pendientes, isLoading, loadError, onRevisada, onClose }: Props) {
  const [rechazandoId, setRechazandoId] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  // Documento abierto en el visor, encima de la cola (la URL firmada se pide adentro).
  const [viendo, setViendo] = useState<VerificacionAdmin | null>(null);

  const revisar = async (id: string, estado: 'APROBADO' | 'RECHAZADO') => {
    const motivoLimpio = motivo.trim();
    if (estado === 'RECHAZADO' && !motivoLimpio) {
      setError('Escribí el motivo del rechazo.');
      return;
    }
    setError('');
    setBusyId(id);
    try {
      await revisarVerificacion(id, estado, estado === 'RECHAZADO' ? motivoLimpio : undefined);
      setRechazandoId(null);
      setMotivo('');
      onRevisada(id);
    } catch (err) {
      setError((err as Error).message || 'No se pudo guardar la revisión');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <FormModal title="Documentación pendiente" onClose={onClose}>
      {isLoading && <p className="text-sm text-texto-tenue">Cargando...</p>}
      {loadError && <p className="text-sm text-error-texto">{loadError}</p>}
      {!isLoading && !loadError && pendientes.length === 0 && (
        <p className="text-sm text-texto-secundario text-center py-6">No hay documentación pendiente de revisión.</p>
      )}
      {error && (
        <div className="rounded-lg bg-error-suave px-3 py-2 text-sm text-error-fuerte border border-error-borde">{error}</div>
      )}

      <ul className="divide-y divide-borde-suave">
        {pendientes.map((v) => {
          const busy = busyId === v.id;
          return (
            <li key={v.id} className="py-3 space-y-2">
              <div className="min-w-0">
                <Link
                  to={`/especialistas/${v.especialistaId}`}
                  onClick={onClose}
                  className="font-semibold text-sm text-texto hover:text-primario hover:underline"
                >
                  {v.nombre} {v.apellido}
                </Link>
                <p className="text-xs text-texto-secundario">
                  {TIPO_LABEL[v.tipo] ?? v.tipo} · {formatDate(v.createdAt)}
                </p>
                <p className="text-xs text-texto-tenue truncate">
                  {v.nombreOriginal} · {formatBytes(v.bytes)}
                </p>
              </div>

              {rechazandoId === v.id ? (
                <div className="space-y-2">
                  <textarea
                    autoFocus
                    value={motivo}
                    onChange={(e) => setMotivo(e.target.value)}
                    placeholder="Motivo del rechazo (lo ve el especialista)"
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
                    <Button size="sm" variant="danger" isLoading={busy} onClick={() => revisar(v.id, 'RECHAZADO')}>
                      Rechazar
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" leftIcon={<Eye size={14} />} onClick={() => { setError(''); setViendo(v); }}>
                    Ver
                  </Button>
                  <Button
                    size="sm"
                    variant="aceptar"
                    leftIcon={<Check size={14} aria-hidden="true" />}
                    isLoading={busy}
                    disabled={busyId !== null}
                    onClick={() => revisar(v.id, 'APROBADO')}
                  >
                    Aprobar
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-error-texto hover:text-error-fuerte"
                    disabled={busyId !== null}
                    onClick={() => { setRechazandoId(v.id); setMotivo(''); setError(''); }}
                  >
                    Rechazar
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {viendo && (
        <VisorDocumento
          titulo={`${TIPO_LABEL[viendo.tipo] ?? viendo.tipo} de ${viendo.nombre} ${viendo.apellido}`.trim()}
          formato={viendo.formato}
          pedirUrl={() => getUrlVerificacionAdmin(viendo.id)}
          onClose={() => setViendo(null)}
        />
      )}
    </FormModal>
  );
}

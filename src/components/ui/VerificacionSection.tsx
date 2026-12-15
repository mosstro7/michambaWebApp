import { useEffect, useRef, useState } from 'react';
import { useAlLlegarNotificacion } from '@/hooks/useAlLlegarNotificacion';
import { FileText, Image as ImageIcon, Eye, Trash2, Upload, ShieldCheck, Paperclip } from 'lucide-react';
import {
  getMisVerificaciones,
  subirVerificacion,
  borrarVerificacion,
  getUrlVerificacion,
  isApiError,
  type Verificacion,
  type TipoVerificacion,
  type EstadoVerificacion,
} from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { VisorDocumento } from '@/components/ui/VisorDocumento';
import { Card } from '@/components/ui/Card';
import { formatDate, cn } from '@/utils';

export const TIPO_LABEL: Record<TipoVerificacion, string> = {
  DNI: 'DNI',
  MATRICULA: 'Matrícula',
  CERTIFICADO: 'Certificado',
  OTRO: 'Otro',
};

export const ESTADO_LABEL: Record<EstadoVerificacion, string> = {
  PENDIENTE: 'En revisión',
  APROBADO: 'Aprobado',
  RECHAZADO: 'Rechazado',
};

export const ESTADO_CLASES: Record<EstadoVerificacion, string> = {
  PENDIENTE: 'bg-alerta-tenue text-alerta-texto',
  APROBADO: 'bg-verificado-suave text-verificado',
  RECHAZADO: 'bg-error-tenue text-error-fuerte',
};

const TIPOS_ARCHIVO = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const MAX_BYTES = 10 * 1024 * 1024;

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Badge de docVerificado, para el perfil propio y el público.
export function DocVerificadoBadge() {
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-verificado-suave text-verificado text-xs font-semibold">
      <ShieldCheck size={12} aria-hidden="true" /> Documentación verificada
    </span>
  );
}

export function VerificacionSection() {
  const [items, setItems] = useState<Verificacion[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [tipo, setTipo] = useState<TipoVerificacion>('DNI');
  const [archivo, setArchivo] = useState<File | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getMisVerificaciones()
      .then(setItems)
      .catch((err: Error) => setLoadError(err.message || 'No se pudo cargar la documentación'))
      .finally(() => setIsLoading(false));
  }, []);

  // El admin revisó un documento: se relee la lista para ver el estado nuevo.
  useAlLlegarNotificacion(['VERIFICACION_REVISADA'], () => {
    getMisVerificaciones()
      .then(setItems)
      .catch((err) => console.error('[Verificacion] recargar:', err));
  });

  const elegirArchivo = (file: File | undefined) => {
    setError('');
    if (!file) { setArchivo(null); return; }
    if (!TIPOS_ARCHIVO.includes(file.type)) {
      setError('El archivo tiene que ser PDF, JPG, PNG o WEBP.');
      setArchivo(null);
    } else if (file.size > MAX_BYTES) {
      setError('El archivo supera el máximo de 10 MB.');
      setArchivo(null);
    } else {
      setArchivo(file);
      return;
    }
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleSubir = async () => {
    if (!archivo) return;
    setSubiendo(true);
    setError('');
    try {
      const nuevo = await subirVerificacion(archivo, tipo);
      setItems((prev) => [nuevo, ...prev]);
      setArchivo(null);
      if (inputRef.current) inputRef.current.value = '';
    } catch (err) {
      if (isApiError(err) && err.status === 413) setError('El archivo supera el máximo de 10 MB.');
      else if (isApiError(err, 'VERIFICACION_LIMITE')) setError(err.message || 'Ya tenés 5 documentos activos. Borrá uno para subir otro.');
      else setError((err as Error).message || 'No se pudo subir el archivo');
    } finally {
      setSubiendo(false);
    }
  };

  // Documento abierto en el visor (la URL firmada se pide adentro).
  const [viendo, setViendo] = useState<Verificacion | null>(null);

  const handleBorrar = async (id: string) => {
    setError('');
    setBusyId(id);
    try {
      await borrarVerificacion(id);
      setItems((prev) => prev.filter((v) => v.id !== id));
      setConfirmId(null);
    } catch (err) {
      setError((err as Error).message || 'No se pudo borrar el archivo');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="space-y-2">
      <h3 className="font-bold text-texto-tenue text-xs ml-1">Verificación</h3>
      <Card className="p-4 space-y-4">
        <p className="text-sm text-texto-secundario">
          Subí tu DNI, matrícula o certificados. Un administrador los revisa; solo él los puede ver.
        </p>

        {isLoading && <p className="text-sm text-texto-tenue">Cargando...</p>}
        {loadError && <p className="text-sm text-error-texto">{loadError}</p>}

        {!isLoading && !loadError && items.length === 0 && (
          <p className="text-sm text-texto-tenue italic">Todavía no subiste documentación.</p>
        )}

        {items.length > 0 && (
          <ul className="divide-y divide-borde-suave -mx-1">
            {items.map((v) => {
              const Icono = v.formato?.toLowerCase().includes('pdf') ? FileText : ImageIcon;
              return (
                <li key={v.id} className="py-3 px-1 space-y-1.5">
                  <div className="flex items-start gap-3">
                    <Icono size={18} className="text-icono flex-shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-sm">{TIPO_LABEL[v.tipo] ?? v.tipo}</span>
                        <span className={cn('text-[11px] font-bold px-2 py-0.5 rounded-full', ESTADO_CLASES[v.estado])}>
                          {ESTADO_LABEL[v.estado] ?? v.estado}
                        </span>
                      </div>
                      <p className="text-xs text-texto-tenue truncate">
                        {v.nombreOriginal} · {formatBytes(v.bytes)} · {formatDate(v.createdAt)}
                      </p>
                      {v.estado === 'RECHAZADO' && v.motivoRechazo && (
                        <p className="text-xs text-error-fuerte mt-1">Motivo: {v.motivoRechazo}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 pl-[30px]">
                    <button
                      type="button"
                      onClick={() => setViendo(v)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primario hover:text-primario-oscuro"
                    >
                      <Eye size={14} /> Ver
                    </button>
                    {v.estado !== 'APROBADO' && (confirmId === v.id ? (
                      <>
                        <span className="text-xs text-texto-secundario">¿Borrar?</span>
                        <button
                          type="button"
                          onClick={() => handleBorrar(v.id)}
                          disabled={busyId === v.id}
                          className="text-xs font-semibold text-error-texto hover:text-error-oscuro disabled:opacity-50"
                        >
                          {busyId === v.id ? 'Borrando...' : 'Sí, borrar'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmId(null)}
                          disabled={busyId === v.id}
                          className="text-xs text-texto-secundario hover:text-texto-cuerpo"
                        >
                          Cancelar
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmId(v.id)}
                        className="inline-flex items-center gap-1 text-xs text-texto-secundario hover:text-error-texto"
                      >
                        <Trash2 size={14} /> Borrar
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {/* Subir */}
        <div className="pt-3 border-t border-borde-suave space-y-2">
          <div className="flex flex-col sm:flex-row gap-2">
            <select
              value={tipo}
              onChange={(e) => setTipo(e.target.value as TipoVerificacion)}
              disabled={subiendo}
              className="px-3 py-2 text-sm rounded-xl border border-borde-fuerte bg-superficie focus:ring-2 focus:ring-foco focus:border-transparent"
              aria-label="Tipo de documento"
            >
              {(Object.keys(TIPO_LABEL) as TipoVerificacion[]).map((t) => (
                <option key={t} value={t}>{TIPO_LABEL[t]}</option>
              ))}
            </select>
            {/* El input nativo queda oculto: su botón y su texto dependen del
                navegador. Se abre con un botón propio. */}
            <input
              ref={inputRef}
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp"
              onChange={(e) => elegirArchivo(e.target.files?.[0])}
              disabled={subiendo}
              className="hidden"
              tabIndex={-1}
              aria-hidden="true"
            />
            <div className="flex-1 min-w-0 flex items-center gap-3">
              <Button
                type="button"
                variant="accion"
                size="sm"
                leftIcon={<Paperclip size={14} aria-hidden="true" />}
                onClick={() => inputRef.current?.click()}
                disabled={subiendo}
                className="flex-shrink-0 h-9"
              >
                Elegir archivo
              </Button>
              <span
                className={cn('min-w-0 truncate text-sm', archivo ? 'text-texto-cuerpo font-medium' : 'text-texto-secundario')}
                aria-live="polite"
                data-testid="archivo-elegido"
              >
                {archivo ? archivo.name : 'Ningún archivo elegido'}
              </span>
            </div>
          </div>
          <p className="text-xs text-texto-tenue">PDF o imagen, hasta 10 MB.</p>
          {error && <p className="text-xs text-error-texto">{error}</p>}
          <Button size="sm" leftIcon={<Upload size={14} />} isLoading={subiendo} disabled={!archivo} onClick={handleSubir}>
            Subir documento
          </Button>
        </div>
      </Card>
      {viendo && (
        <VisorDocumento
          titulo={`${TIPO_LABEL[viendo.tipo] ?? viendo.tipo} · ${viendo.nombreOriginal}`}
          formato={viendo.formato}
          pedirUrl={() => getUrlVerificacion(viendo.id)}
          onClose={() => setViendo(null)}
        />
      )}
    </section>
  );
}

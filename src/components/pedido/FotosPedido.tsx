import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Check, ChevronLeft, ChevronRight, ImagePlus, Loader2, ShieldAlert, Trash2, X } from 'lucide-react';
import {
  subirFotoPedido,
  borrarFotoPedido,
  quitarFotoAdmin,
  isApiError,
  LIMITE_FOTOS_PEDIDO,
  LIMITE_MOTIVO_FOTO,
} from '@/lib/api';
import { achicarImagen, extensionImagen, ACCEPT_IMAGEN, MAX_BYTES_IMAGEN, TIPOS_IMAGEN } from '@/lib/imagen';
import type { FotoPedido } from '@/types';
import { Button } from '@/components/ui/Button';
import { ConfirmModal, FormModal } from '@/components/ui/Modal';
import { Contador } from '@/components/ui/Contador';
import { cn } from '@/utils';

// El backend guarda hasta 1600 px de lado: achicar antes ahorra subida en mobile.
const MAX_LADO = 1600;

// ─── Fotos elegidas que todavía no se subieron ───────────────────────────────

export type EstadoSubida = 'pendiente' | 'subiendo' | 'ok' | 'error';

export interface FotoLocal {
  id: string;
  blob: Blob;
  nombre: string;
  preview: string;
  estado: EstadoSubida;
  error?: string;
}

let contador = 0;

// Valida tipo y tamaño (después de achicar) y arma las vistas previas.
// Las que no entran en el límite se descartan con un mensaje.
export async function prepararFotos(archivos: File[], lugares: number): Promise<{ fotos: FotoLocal[]; errores: string[] }> {
  const fotos: FotoLocal[] = [];
  const errores = new Set<string>();
  for (const file of archivos) {
    if (fotos.length >= lugares) {
      errores.add(`Un pedido puede tener hasta ${LIMITE_FOTOS_PEDIDO} fotos.`);
      break;
    }
    if (!TIPOS_IMAGEN.includes(file.type)) {
      errores.add('Las fotos tienen que ser JPG, PNG o WEBP.');
      continue;
    }
    const blob = await achicarImagen(file, MAX_LADO);
    if (blob.size > MAX_BYTES_IMAGEN) {
      errores.add('Cada foto puede pesar hasta 5 MB.');
      continue;
    }
    fotos.push({
      id: `local-${++contador}`,
      blob,
      nombre: `foto.${extensionImagen(blob.type || file.type)}`,
      preview: URL.createObjectURL(blob),
      estado: 'pendiente',
    });
  }
  return { fotos, errores: [...errores] };
}

export function liberarPreviews(fotos: FotoLocal[]) {
  fotos.forEach((f) => URL.revokeObjectURL(f.preview));
}

export function mensajeErrorFoto(err: unknown): string {
  if (isApiError(err) && err.status === 413) return 'La foto supera el máximo de 5 MB.';
  return (err as Error)?.message || 'No se pudo subir la foto';
}

// Sube en serie, una por request. Un 409 (límite, propuestas pendientes, pedido
// no abierto) corta el resto: todas fallarían igual.
export async function subirEnSerie(
  pedidoId: string,
  fotos: FotoLocal[],
  onCambio: (id: string, cambio: Partial<FotoLocal>) => void,
): Promise<{ subidas: FotoPedido[]; fallidas: number; conflicto: string | null }> {
  const subidas: FotoPedido[] = [];
  let fallidas = 0;
  let conflicto: string | null = null;
  for (const f of fotos) {
    if (conflicto) {
      onCambio(f.id, { estado: 'error', error: conflicto });
      fallidas++;
      continue;
    }
    onCambio(f.id, { estado: 'subiendo', error: undefined });
    try {
      subidas.push(await subirFotoPedido(pedidoId, f.blob, f.nombre));
      onCambio(f.id, { estado: 'ok' });
    } catch (err) {
      const mensaje = mensajeErrorFoto(err);
      if (isApiError(err) && err.status === 409) conflicto = mensaje;
      onCambio(f.id, { estado: 'error', error: mensaje });
      fallidas++;
    }
  }
  return { subidas, fallidas, conflicto };
}

// Botón para elegir fotos con un input oculto. multiple, y en iOS el accept
// convierte las HEIC a JPEG.
export function BotonElegirFotos({
  onElegidas,
  disabled,
  label = 'Agregar fotos',
  className,
}: {
  onElegidas: (archivos: File[]) => void;
  disabled?: boolean;
  label?: string;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        leftIcon={<ImagePlus size={14} />}
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        className={className}
      >
        {label}
      </Button>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPT_IMAGEN}
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => {
          const archivos = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (archivos.length) onElegidas(archivos);
        }}
      />
    </>
  );
}

// Grilla de fotos locales con su estado de subida. Antes de subir se pueden quitar.
export function GrillaFotosLocales({
  fotos,
  onQuitar,
}: {
  fotos: FotoLocal[];
  onQuitar?: (id: string) => void;
}) {
  if (!fotos.length) return null;
  return (
    <ul className="grid grid-cols-3 sm:grid-cols-5 gap-2">
      {fotos.map((f, i) => (
        <li key={f.id} className="relative aspect-square rounded-xl overflow-hidden bg-superficie-hundida border border-borde">
          <img src={f.preview} alt={`Foto ${i + 1}`} className={cn('w-full h-full object-cover', f.estado === 'subiendo' && 'opacity-60')} />
          {f.estado === 'subiendo' && (
            <span className="absolute inset-0 flex items-center justify-center" aria-label="Subiendo">
              <Loader2 size={22} className="text-texto-invertido animate-spin drop-shadow" />
            </span>
          )}
          {f.estado === 'ok' && (
            <span className="absolute top-1 left-1 p-0.5 rounded-full bg-primario-medio text-texto-invertido" aria-label="Subida">
              <Check size={12} />
            </span>
          )}
          {f.estado === 'error' && (
            <span
              className="absolute inset-x-0 bottom-0 bg-error/90 text-texto-invertido text-[10px] leading-tight px-1 py-0.5 flex items-center gap-0.5"
              title={f.error}
            >
              <AlertCircle size={10} className="flex-shrink-0" aria-hidden="true" />
              No se subió
            </span>
          )}
          {onQuitar && (f.estado === 'pendiente' || f.estado === 'error') && (
            <button
              type="button"
              onClick={() => onQuitar(f.id)}
              className="absolute top-1 right-1 p-1 rounded-full bg-velo/60 text-texto-invertido hover:bg-velo/80"
              aria-label={`Quitar foto ${i + 1}`}
            >
              <X size={12} />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

// ─── Galería de un pedido publicado ──────────────────────────────────────────

interface GaleriaProps {
  pedidoId: string;
  fotos: FotoPedido[];
  // Dueño con el pedido ABIERTO y sin propuestas pendientes.
  editable: boolean;
  // Dueño que no puede editar ahora: explica por qué (o null para no decir nada).
  motivoNoEditable?: string | null;
  esAdmin?: boolean;
  onFotosChange: (fotos: FotoPedido[]) => void;
  // 409 PEDIDO_CON_PROPUESTAS / PEDIDO_NO_ABIERTO / FOTO_YA_QUITADA: la página relee el pedido.
  onConflicto: (mensaje: string) => void;
}

export function GaleriaFotos({ pedidoId, fotos, editable, motivoNoEditable, esAdmin = false, onFotosChange, onConflicto }: GaleriaProps) {
  const [visor, setVisor] = useState<number | null>(null);
  const [locales, setLocales] = useState<FotoLocal[]>([]);
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState('');
  const [borrar, setBorrar] = useState<FotoPedido | null>(null);
  const [borrando, setBorrando] = useState(false);
  const [quitar, setQuitar] = useState<FotoPedido | null>(null);
  const fotosRef = useRef(fotos);
  fotosRef.current = fotos;
  // Las vistas previas se liberan al salir de la página.
  const localesRef = useRef(locales);
  localesRef.current = locales;
  useEffect(() => () => liberarPreviews(localesRef.current), []);

  const lugares = LIMITE_FOTOS_PEDIDO - fotos.length;

  const cambiarLocal = useCallback((id: string, cambio: Partial<FotoLocal>) => {
    setLocales((prev) => prev.map((f) => (f.id === id ? { ...f, ...cambio } : f)));
  }, []);

  const subir = async (pendientes: FotoLocal[]) => {
    setSubiendo(true);
    setError('');
    const { subidas, fallidas, conflicto } = await subirEnSerie(pedidoId, pendientes, cambiarLocal);
    if (subidas.length) onFotosChange([...fotosRef.current, ...subidas]);
    // Las subidas pasan a la galería; quedan solo las que fallaron, para reintentar.
    setLocales((prev) => prev.filter((f) => f.estado !== 'ok'));
    setSubiendo(false);
    if (conflicto) {
      setLocales([]);
      onConflicto(conflicto);
    } else if (fallidas) {
      setError(fallidas === 1 ? 'Una foto no se pudo subir. Podés reintentar.' : `${fallidas} fotos no se pudieron subir. Podés reintentar.`);
    }
  };

  const elegir = async (archivos: File[]) => {
    setError('');
    const { fotos: nuevas, errores } = await prepararFotos(archivos, lugares - locales.length);
    if (errores.length) setError(errores.join(' '));
    if (!nuevas.length) return;
    setLocales((prev) => [...prev, ...nuevas]);
    await subir(nuevas);
  };

  const reintentar = () => subir(locales.filter((f) => f.estado === 'error'));

  const confirmarBorrar = async () => {
    if (!borrar) return;
    setBorrando(true);
    setError('');
    try {
      await borrarFotoPedido(pedidoId, borrar.id);
      onFotosChange(fotosRef.current.filter((f) => f.id !== borrar.id));
      setBorrar(null);
      setVisor(null);
    } catch (err) {
      const mensaje = (err as Error).message || 'No se pudo borrar la foto';
      setBorrar(null);
      if (isApiError(err) && err.status === 409) onConflicto(mensaje);
      else if (isApiError(err) && err.status === 404) {
        onFotosChange(fotosRef.current.filter((f) => f.id !== borrar.id));
      } else setError(mensaje);
    } finally {
      setBorrando(false);
    }
  };

  if (!fotos.length && !editable) return null;

  return (
    <section className="space-y-2" aria-label="Fotos del pedido" data-testid="galeria-fotos">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-texto-cuerpo">
          Fotos {fotos.length > 0 && <span className="text-texto-tenue font-normal">({fotos.length})</span>}
        </h3>
        {editable && lugares - locales.length > 0 && (
          <BotonElegirFotos onElegidas={elegir} disabled={subiendo} />
        )}
      </div>

      {fotos.length > 0 && (
        <ul className="grid grid-cols-3 sm:grid-cols-5 gap-2">
          {fotos.map((f, i) => (
            <li key={f.id} className="relative aspect-square">
              <button
                type="button"
                onClick={() => setVisor(i)}
                className="block w-full h-full rounded-xl overflow-hidden bg-superficie-hundida border border-borde focus-visible:ring-2 focus-visible:ring-foco"
                aria-label={`Ver foto ${i + 1} de ${fotos.length}`}
              >
                <img
                  src={f.miniaturaUrl}
                  alt=""
                  width={f.ancho}
                  height={f.alto}
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              </button>
              {editable && (
                <button
                  type="button"
                  onClick={() => setBorrar(f)}
                  disabled={subiendo}
                  className="absolute top-1 right-1 p-1 rounded-full bg-velo/60 text-texto-invertido hover:bg-velo/80 disabled:opacity-50"
                  aria-label={`Borrar foto ${i + 1}`}
                >
                  <Trash2 size={12} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {editable && fotos.length === 0 && locales.length === 0 && (
        <p className="text-xs text-texto-secundario">
          Sumá hasta {LIMITE_FOTOS_PEDIDO} fotos para que los especialistas entiendan mejor el trabajo.
        </p>
      )}

      <GrillaFotosLocales fotos={locales} onQuitar={subiendo ? undefined : (id) => setLocales((prev) => prev.filter((f) => f.id !== id))} />

      {error && (
        <div className="flex flex-wrap items-center gap-2 text-xs text-error-texto" role="alert">
          <span>{error}</span>
          {!subiendo && locales.some((f) => f.estado === 'error') && (
            <button type="button" onClick={reintentar} className="font-semibold text-primario hover:underline">
              Reintentar
            </button>
          )}
        </div>
      )}

      {!editable && motivoNoEditable && (
        <p className="text-xs text-texto-secundario">{motivoNoEditable}</p>
      )}

      {visor !== null && fotos[visor] && (
        <VisorFotos
          fotos={fotos}
          indice={visor}
          onIndice={setVisor}
          onClose={() => setVisor(null)}
          accion={
            esAdmin ? (
              <Button
                type="button"
                size="sm"
                variant="danger"
                leftIcon={<ShieldAlert size={14} />}
                onClick={() => setQuitar(fotos[visor])}
              >
                Quitar foto
              </Button>
            ) : editable ? (
              <Button type="button" size="sm" variant="danger" leftIcon={<Trash2 size={14} />} onClick={() => setBorrar(fotos[visor])}>
                Borrar foto
              </Button>
            ) : null
          }
        />
      )}

      {borrar && (
        <ConfirmModal
          title="¿Borrar esta foto?"
          description="Se quita del pedido. Podés subir otra después."
          confirmLabel="Borrar"
          danger
          isSubmitting={borrando}
          onConfirm={confirmarBorrar}
          onCancel={() => setBorrar(null)}
        />
      )}

      {quitar && (
        <QuitarFotoModal
          foto={quitar}
          onClose={() => setQuitar(null)}
          onHecho={() => {
            const id = quitar.id;
            setQuitar(null);
            setVisor(null);
            onFotosChange(fotosRef.current.filter((f) => f.id !== id));
          }}
          onConflicto={(mensaje) => {
            setQuitar(null);
            setVisor(null);
            onConflicto(mensaje);
          }}
        />
      )}
    </section>
  );
}

// ─── Visor a pantalla completa ───────────────────────────────────────────────

function VisorFotos({
  fotos,
  indice,
  onIndice,
  onClose,
  accion,
}: {
  fotos: FotoPedido[];
  indice: number;
  onIndice: (i: number) => void;
  onClose: () => void;
  accion?: React.ReactNode;
}) {
  const foto = fotos[indice];
  const hay = fotos.length > 1;
  const anterior = () => onIndice((indice - 1 + fotos.length) % fotos.length);
  const siguiente = () => onIndice((indice + 1) % fotos.length);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && hay) anterior();
      else if (e.key === 'ArrowRight' && hay) siguiente();
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  });

  // Se monta en document.body para llegar al borde en mobile (ver Modal.tsx).
  return createPortal(
    <div
      // Sobre el Navbar y la TabBar (z-50) y debajo de los modales (z-[100]),
      // que se abren encima para borrar o quitar la foto.
      className="fixed inset-0 z-[90] bg-velo/95 flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label={`Foto ${indice + 1} de ${fotos.length}`}
      data-testid="visor-fotos"
    >
      <div className="flex items-center justify-between px-4 py-3 text-texto-invertido">
        <span className="text-sm">{indice + 1} / {fotos.length}</span>
        <button type="button" onClick={onClose} className="p-2 -mr-2 rounded-full hover:bg-velo-claro/10" aria-label="Cerrar">
          <X size={22} />
        </button>
      </div>
      <div className="relative flex-1 min-h-0 flex items-center justify-center" onClick={onClose}>
        <img
          src={foto.url}
          alt={`Foto ${indice + 1} del pedido`}
          width={foto.ancho}
          height={foto.alto}
          className="max-w-full max-h-full object-contain select-none"
          onClick={(e) => e.stopPropagation()}
        />
        {hay && (
          <>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); anterior(); }}
              className="absolute left-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-velo/50 text-texto-invertido hover:bg-velo/70"
              aria-label="Foto anterior"
            >
              <ChevronLeft size={24} />
            </button>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); siguiente(); }}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-velo/50 text-texto-invertido hover:bg-velo/70"
              aria-label="Foto siguiente"
            >
              <ChevronRight size={24} />
            </button>
          </>
        )}
      </div>
      {accion && <div className="flex justify-center px-4 py-3 pb-safe">{accion}</div>}
    </div>,
    document.body,
  );
}

// ─── Admin: quitar una foto con motivo ───────────────────────────────────────

function QuitarFotoModal({
  foto,
  onClose,
  onHecho,
  onConflicto,
}: {
  foto: FotoPedido;
  onClose: () => void;
  onHecho: () => void;
  onConflicto: (mensaje: string) => void;
}) {
  const [motivo, setMotivo] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const largo = motivo.trim().length;
  const valido = largo >= 1 && largo <= LIMITE_MOTIVO_FOTO;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valido) return;
    setError('');
    setIsSubmitting(true);
    try {
      await quitarFotoAdmin(foto.id, motivo);
      onHecho();
    } catch (err) {
      const mensaje = (err as Error).message || 'No se pudo quitar la foto';
      if (isApiError(err) && (err.status === 409 || err.status === 404)) {
        onConflicto(mensaje);
        return;
      }
      setError(mensaje);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <FormModal title="Quitar foto" onClose={onClose}>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div role="alert" className="rounded-lg bg-error-suave px-4 py-3 text-sm text-error-fuerte border border-error-borde">
              {error}
            </div>
          )}
          <img src={foto.miniaturaUrl} alt="" className="w-24 h-24 object-cover rounded-xl border border-borde" />
          <ul className="text-sm text-texto-medio space-y-1 list-disc pl-5">
            <li>Se borra el archivo y deja de verse en el pedido.</li>
            <li>El cliente recibe un aviso con el motivo.</li>
          </ul>
          <div>
            <label htmlFor="motivo-foto" className="block text-sm font-medium text-texto-cuerpo mb-1">
              Motivo <span className="font-normal text-texto-tenue">(lo ve el cliente)</span>
            </label>
            <textarea
              id="motivo-foto"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Por ejemplo: se ve la patente de un auto"
              disabled={isSubmitting}
              className="w-full px-4 py-3 rounded-xl border border-borde-fuerte focus:ring-2 focus:ring-foco focus:border-transparent min-h-[100px] text-sm"
            />
            <Contador valor={motivo} max={LIMITE_MOTIVO_FOTO} />
          </div>
          <div className="flex gap-3">
            <Button type="button" variant="outline" className="flex-1" onClick={onClose} disabled={isSubmitting}>
              Volver
            </Button>
            <Button type="submit" variant="danger" className="flex-1" isLoading={isSubmitting} disabled={!valido}>
              Quitar foto
            </Button>
          </div>
        </form>
      </FormModal>
    </>
  );
}

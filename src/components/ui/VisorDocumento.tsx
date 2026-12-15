import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, FileText, RefreshCw, X } from 'lucide-react';
import type { UrlFirmada } from '@/lib/api';
import { Button } from '@/components/ui/Button';

// Margen antes del vencimiento real: un link a punto de vencer ya se trata como vencido.
const MARGEN_MS = 15_000;

function esPdf(formato?: string | null) {
  return !!formato && formato.toLowerCase().includes('pdf');
}

function esDesktop() {
  return typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches;
}

interface Props {
  titulo: string;
  // Para elegir cómo mostrarlo: 'pdf' o un formato de imagen.
  formato?: string | null;
  // Pide la URL firmada (vence a los 10 min). Se llama al abrir y al vencer.
  pedirUrl: () => Promise<UrlFirmada>;
  onClose: () => void;
}

// Muestra un documento de verificación dentro de un modal: <img> si es imagen,
// <iframe> si es PDF en desktop. En mobile el PDF va con un link común a la URL
// ya cargada: el toque abre la pestaña con un gesto directo (nada de
// window.open después de un await, que el navegador bloquea).
export function VisorDocumento({ titulo, formato, pedirUrl, onClose }: Props) {
  const [firmada, setFirmada] = useState<UrlFirmada | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [vencida, setVencida] = useState(false);
  const pdf = esPdf(formato);
  const [desktop] = useState(esDesktop);

  // Solo vale la respuesta del último pedido de URL (dos clics seguidos en
  // "Volver a cargar", o el doble montaje de StrictMode en desarrollo).
  const pedidoActual = useRef(0);

  const cargar = useCallback(async () => {
    const n = ++pedidoActual.current;
    setCargando(true);
    setError('');
    setVencida(false);
    try {
      const nueva = await pedirUrl();
      if (n === pedidoActual.current) setFirmada(nueva);
    } catch (err) {
      if (n !== pedidoActual.current) return;
      setFirmada(null);
      setError((err as Error).message || 'No se pudo cargar el documento');
    } finally {
      if (n === pedidoActual.current) setCargando(false);
    }
  }, [pedirUrl]);

  useEffect(() => {
    cargar();
    // Solo al abrir: pedirUrl puede cambiar de identidad en cada render del padre.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Marca el link como vencido un poco antes de expiraEn.
  useEffect(() => {
    if (!firmada) return;
    const restante = new Date(firmada.expiraEn).getTime() - Date.now() - MARGEN_MS;
    if (Number.isNaN(restante)) return;
    if (restante <= 0) { setVencida(true); return; }
    const t = setTimeout(() => setVencida(true), restante);
    return () => clearTimeout(t);
  }, [firmada]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const url = firmada && !vencida ? firmada.url : null;

  let contenido: React.ReactNode;
  if (cargando) {
    contenido = (
      <div className="flex justify-center py-16">
        <div className="w-8 h-8 border-4 border-primario border-t-transparent rounded-full animate-spin" />
      </div>
    );
  } else if (error) {
    contenido = (
      <div className="py-10 text-center space-y-3">
        <p className="text-sm text-error-texto">{error}</p>
        <Button size="sm" variant="outline" leftIcon={<RefreshCw size={14} />} onClick={cargar}>
          Reintentar
        </Button>
      </div>
    );
  } else if (!url) {
    contenido = (
      <div className="py-10 text-center space-y-3">
        <p className="text-sm text-texto-medio">El enlace del documento venció (dura 10 minutos).</p>
        <Button size="sm" leftIcon={<RefreshCw size={14} />} onClick={cargar}>
          Volver a cargar
        </Button>
      </div>
    );
  } else if (!pdf) {
    contenido = (
      <div className="flex justify-center bg-superficie-suave rounded-xl overflow-auto max-h-[75vh]">
        <img
          src={url}
          alt={titulo}
          className="max-w-full h-auto object-contain"
          // Un 403/404 de Cloudinary suele ser la firma vencida: se pide otra.
          onError={() => setVencida(true)}
          data-testid="documento-imagen"
        />
      </div>
    );
  } else if (desktop) {
    contenido = (
      <iframe
        src={url}
        title={titulo}
        className="w-full h-[70vh] rounded-xl border border-borde bg-superficie-suave"
        data-testid="documento-pdf"
      />
    );
  } else {
    contenido = (
      <div className="py-8 flex flex-col items-center text-center gap-3">
        <FileText size={40} className="text-icono" aria-hidden="true" />
        <p className="text-sm text-texto-medio">En el celular el PDF se abre en otra pestaña.</p>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 h-11 px-6 rounded-xl bg-boton text-texto-invertido text-sm font-semibold hover:bg-boton-hover"
          data-testid="documento-pdf-link"
        >
          <ExternalLink size={16} aria-hidden="true" />
          Abrir PDF
        </a>
      </div>
    );
  }

  // z-[105]: por encima de la cola de documentación del admin (z-[100]), que
  // queda abierta debajo.
  return createPortal(
    <div className="fixed inset-0 z-[105] flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={titulo}>
      <div className="absolute inset-0 bg-velo/60" onClick={onClose} />
      <div className="relative w-full sm:max-w-3xl bg-superficie rounded-t-3xl sm:rounded-2xl shadow-xl p-4 sm:p-6 space-y-4 max-h-[95vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-lg font-bold truncate">{titulo}</h3>
          <button onClick={onClose} className="p-1 text-icono hover:text-icono-fuerte flex-shrink-0" aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>
        {contenido}
      </div>
    </div>,
    document.body,
  );
}

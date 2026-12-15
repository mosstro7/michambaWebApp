import { useEffect, useRef, useState } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { subirFoto, borrarFoto, isApiError, type Me } from '@/lib/api';
import {
  achicarImagen,
  extensionImagen as extension,
  ACCEPT_IMAGEN,
  MAX_BYTES_IMAGEN as MAX_BYTES,
  TIPOS_IMAGEN as TIPOS,
} from '@/lib/imagen';

const MAX_LADO = 1024;
const achicar = (file: File) => achicarImagen(file, MAX_LADO);

interface AvatarUploadProps {
  nombre: string;
  apellido?: string;
  fotoUrl?: string | null;
  onChange: (me: Me) => void;
}

export function AvatarUpload({ nombre, apellido, fotoUrl, onChange }: AvatarUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState<'subiendo' | 'borrando' | null>(null);
  const [error, setError] = useState('');

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const handleFile = async (file: File | undefined) => {
    if (inputRef.current) inputRef.current.value = '';
    if (!file) return;
    setError('');
    if (!TIPOS.includes(file.type)) {
      setError('La foto tiene que ser JPG, PNG o WEBP.');
      return;
    }
    const blob = await achicar(file);
    if (blob.size > MAX_BYTES) {
      setError('La foto supera el máximo de 5 MB.');
      return;
    }
    setPreview(URL.createObjectURL(blob));
    setBusy('subiendo');
    try {
      const me = await subirFoto(blob, `foto.${extension(blob.type || file.type)}`);
      onChange(me);
    } catch (err) {
      setError(
        isApiError(err) && err.status === 413
          ? 'La foto supera el máximo de 5 MB.'
          : (err as Error).message || 'No se pudo subir la foto',
      );
    } finally {
      setPreview(null);
      setBusy(null);
    }
  };

  const handleBorrar = async () => {
    setError('');
    setBusy('borrando');
    try {
      onChange(await borrarFoto());
    } catch (err) {
      setError((err as Error).message || 'No se pudo quitar la foto');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative">
        <Avatar
          nombre={nombre}
          apellido={apellido}
          src={preview ?? fotoUrl ?? undefined}
          size="lg"
          className={`border-4 border-borde-superficie shadow-md ${busy === 'subiendo' ? 'opacity-60' : ''}`}
        />
        {busy === 'subiendo' && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-8 h-8 border-4 border-borde-superficie border-t-transparent rounded-full animate-spin" />
          </div>
        )}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy !== null}
          className="absolute -bottom-1 -right-1 p-2 rounded-full bg-primario text-texto-invertido border-2 border-borde-superficie shadow hover:bg-primario-hover disabled:opacity-50"
          aria-label={fotoUrl ? 'Cambiar foto' : 'Subir foto'}
          title={fotoUrl ? 'Cambiar foto' : 'Subir foto'}
        >
          <Camera size={16} />
        </button>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT_IMAGEN}
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
      </div>
      {fotoUrl && (
        <button
          type="button"
          onClick={handleBorrar}
          disabled={busy !== null}
          className="inline-flex items-center gap-1 text-xs text-texto-secundario hover:text-error-texto disabled:opacity-50"
        >
          <Trash2 size={12} /> {busy === 'borrando' ? 'Quitando...' : 'Quitar foto'}
        </button>
      )}
      {error && <p className="text-xs text-error-texto text-center max-w-xs">{error}</p>}
    </div>
  );
}

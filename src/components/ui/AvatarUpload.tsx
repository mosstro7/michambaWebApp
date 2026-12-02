import { useEffect, useRef, useState } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { subirFoto, borrarFoto, isApiError, type Me } from '@/lib/api';

const TIPOS = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_LADO = 1024;

// Achica la imagen a MAX_LADO px en el lado mayor (sin recortar). Si ya es chica
// o el navegador no puede decodificarla, devuelve el archivo original.
async function achicar(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const escala = Math.min(1, MAX_LADO / Math.max(bitmap.width, bitmap.height));
    if (escala === 1) { bitmap.close(); return file; }
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * escala);
    canvas.height = Math.round(bitmap.height * escala);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, file.type, 0.85));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}

function extension(type: string): string {
  return type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
}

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
          className={`border-4 border-white shadow-md ${busy === 'subiendo' ? 'opacity-60' : ''}`}
        />
        {busy === 'subiendo' && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-8 h-8 border-4 border-white border-t-transparent rounded-full animate-spin" />
          </div>
        )}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy !== null}
          className="absolute -bottom-1 -right-1 p-2 rounded-full bg-teal-700 text-white border-2 border-white shadow hover:bg-teal-800 disabled:opacity-50"
          aria-label={fotoUrl ? 'Cambiar foto' : 'Subir foto'}
          title={fotoUrl ? 'Cambiar foto' : 'Subir foto'}
        >
          <Camera size={16} />
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
      </div>
      {fotoUrl && (
        <button
          type="button"
          onClick={handleBorrar}
          disabled={busy !== null}
          className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-red-600 disabled:opacity-50"
        >
          <Trash2 size={12} /> {busy === 'borrando' ? 'Quitando...' : 'Quitar foto'}
        </button>
      )}
      {error && <p className="text-xs text-red-600 text-center max-w-xs">{error}</p>}
    </div>
  );
}

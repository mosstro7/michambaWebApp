// Utilidades para fotos elegidas por el usuario (perfil y pedidos).

export const TIPOS_IMAGEN = ['image/jpeg', 'image/png', 'image/webp'];
// En iOS, este accept convierte las HEIC a JPEG al elegirlas.
export const ACCEPT_IMAGEN = TIPOS_IMAGEN.join(',');
export const MAX_BYTES_IMAGEN = 5 * 1024 * 1024;

// Achica la imagen a maxLado px en el lado mayor (sin recortar). Si ya es chica
// o el navegador no puede decodificarla, devuelve el archivo original.
export async function achicarImagen(file: File, maxLado: number): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file);
    const escala = Math.min(1, maxLado / Math.max(bitmap.width, bitmap.height));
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

export function extensionImagen(type: string): string {
  return type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
}

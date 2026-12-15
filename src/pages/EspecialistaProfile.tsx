import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getPerfilEspecialista } from '@/lib/api';
import type { PerfilEspecialista } from '@/lib/api';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { OficioChips } from '@/components/ui/CategoryMultiSelect';
import { DocVerificadoBadge } from '@/components/ui/VerificacionSection';
import { DesenlaceBadge, StarDisplay, formatPromedio } from '@/components/ui/Resenas';
import { CuentaDesactivadaAviso } from '@/components/ui/CuentaDesactivada';
import { estaInactivo } from '@/types';
import { formatDate } from '@/utils';
import { ChevronLeft, Briefcase } from 'lucide-react';

export function EspecialistaProfile() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [perfil, setPerfil] = useState<PerfilEspecialista | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    getPerfilEspecialista(id)
      .then(setPerfil)
      .catch((err: Error) => setError(err.message || 'No se pudo cargar el perfil'))
      .finally(() => setIsLoading(false));
  }, [id]);

  if (isLoading) {
    return (
      <div className="flex justify-center items-center py-20">
        <div className="w-8 h-8 border-4 border-primario border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (error || !perfil) {
    return (
      <div className="py-20 text-center space-y-4">
        <h2 className="text-xl font-bold">{error || 'Perfil no encontrado'}</h2>
        <Button onClick={() => navigate(-1)}>Volver</Button>
      </div>
    );
  }

  const oficios = perfil.oficios ?? [];
  // Total de reseñas (incluye trabajos cortados); totalTrabajosFinalizados cuenta solo los finalizados.
  const cantidad = perfil.cantidadCalificaciones ?? perfil.calificaciones.length;

  return (
    <div className="space-y-6 pt-4 pb-20">
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-1 -ml-1 p-1 text-texto-secundario hover:text-texto-cuerpo"
      >
        <ChevronLeft size={22} />
        <span className="text-sm font-medium">Volver</span>
      </button>

      {/* Header */}
      <div className="bg-superficie rounded-2xl border border-borde-suave p-6 flex flex-col items-center text-center gap-4">
        <Avatar nombre={perfil.nombre} apellido={perfil.apellido} src={perfil.fotoUrl ?? undefined} size="lg" />
        <div className="w-full">
          <h1 className="text-2xl font-bold text-texto text-center">
            {perfil.nombre} {perfil.apellido}
          </h1>
          <div className="flex justify-center mt-1">
            <span className="text-xs font-semibold text-primario bg-primario-suave px-2.5 py-0.5 rounded-full uppercase">
              Especialista
            </span>
          </div>
          {perfil.docVerificado && (
            <div className="flex justify-center mt-2"><DocVerificadoBadge /></div>
          )}
          {estaInactivo(perfil) && (
            <CuentaDesactivadaAviso className="mt-3 text-left">
              La cuenta de este especialista está desactivada: no está recibiendo trabajos.
            </CuentaDesactivadaAviso>
          )}
          {(oficios.length > 0 || perfil.especialidad || perfil.experiencia || perfil.descripcion) && (
            <div className="mt-4 space-y-2 text-left">
              {oficios.length > 0 && (
                <div className="space-y-1">
                  <p className="text-xs text-texto-tenue uppercase font-bold tracking-wider">Oficios</p>
                  <OficioChips oficios={oficios} />
                </div>
              )}
              {/* Texto libre anterior a los oficios: solo si todavía no eligió ninguno */}
              {oficios.length === 0 && perfil.especialidad && (
                <div>
                  <p className="text-xs text-texto-tenue uppercase font-bold tracking-wider">Especialidad</p>
                  <p className="text-sm text-texto-cuerpo">{perfil.especialidad}</p>
                </div>
              )}
              {perfil.experiencia && (
                <div>
                  <p className="text-xs text-texto-tenue uppercase font-bold tracking-wider">Experiencia</p>
                  <p className="text-sm text-texto-cuerpo">{perfil.experiencia}</p>
                </div>
              )}
              {perfil.descripcion && (
                <div>
                  <p className="text-xs text-texto-tenue uppercase font-bold tracking-wider">Descripción</p>
                  <p className="text-sm text-texto-cuerpo leading-relaxed">{perfil.descripcion}</p>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-8 pt-3 border-t border-borde-suave w-full justify-center">
          <div className="flex flex-col items-center gap-0.5">
            <div className="flex items-center gap-1.5">
              <Briefcase size={14} className="text-icono" />
              <span className="text-xl font-bold text-texto">
                {perfil.totalTrabajosFinalizados}
              </span>
            </div>
            <span className="text-xs text-texto-tenue">
              trabajo{perfil.totalTrabajosFinalizados !== 1 ? 's' : ''} finalizado{perfil.totalTrabajosFinalizados !== 1 ? 's' : ''}
            </span>
          </div>

          <div className="flex flex-col items-center gap-0.5">
            {perfil.promedioPuntuacion !== null && cantidad > 0 ? (
              <>
                <div className="flex items-center gap-1.5">
                  <StarDisplay value={perfil.promedioPuntuacion} />
                  <span className="text-xl font-bold text-texto">
                    {formatPromedio(perfil.promedioPuntuacion)}
                  </span>
                </div>
                <span className="text-xs text-texto-tenue">
                  {cantidad} reseña{cantidad !== 1 ? 's' : ''}
                </span>
              </>
            ) : (
              <span className="text-sm text-texto-tenue">Sin reseñas aún</span>
            )}
          </div>
        </div>
      </div>

      {/* Reseñas */}
      {perfil.calificaciones.length > 0 ? (
        <section className="space-y-3">
          <h2 className="font-bold text-lg">Reseñas</h2>
          {perfil.calificaciones.map((c, i) => (
            <div
              key={i}
              className="bg-superficie rounded-2xl border border-borde-suave p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <StarDisplay value={c.puntuacion} />
                <span className="text-xs text-texto-tenue">{formatDate(c.creadoEn)}</span>
              </div>
              <DesenlaceBadge desenlace={c.desenlace} />
              {c.comentario && (
                <p className="text-sm text-texto-cuerpo leading-relaxed italic break-words">
                  "{c.comentario}"
                </p>
              )}
              <p className="text-xs font-medium text-texto-secundario">
                — {c.cliente.nombre} {c.cliente.apellido}
              </p>
            </div>
          ))}
        </section>
      ) : (
        <div className="text-center py-10 bg-superficie rounded-2xl border border-borde-suave">
          <p className="text-texto-tenue text-sm">
            Este especialista aún no tiene reseñas.
          </p>
        </div>
      )}
    </div>
  );
}

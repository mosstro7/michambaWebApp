import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, ExternalLink } from 'lucide-react';
import { ActividadLista } from '@/components/admin/ActividadLista';
import { EncabezadoSeccion } from '@/components/ui/EncabezadoSeccion';

// Actividad reciente de toda la plataforma (registro de auditoría).
export function AdminActividad() {
  return (
    <div className="space-y-6 pt-4 pb-20">
      <EncabezadoSeccion
        titulo="Actividad reciente"
        subtitulo={<>Todo lo que pasa en Mi&nbsp;Chamba, de lo más nuevo a lo más viejo</>}
      />
      <ActividadLista fuente={{ tipo: 'general' }} />
    </div>
  );
}

// Historial de un usuario: lo que hizo, lo que se hizo sobre su cuenta y lo
// que lo menciona. El nombre llega en el state del link (el endpoint no lo trae).
export function AdminActividadUsuario() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const state = useLocation().state as { nombre?: string; rol?: string | null } | null;

  if (!id) return null;

  return (
    <div className="space-y-6 pt-4 pb-20">
      <div className="flex items-start gap-2">
        <button onClick={() => navigate(-1)} className="p-2 -ml-2 text-icono-secundario" aria-label="Volver">
          <ChevronLeft size={24} />
        </button>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold break-words">
            Actividad de {state?.nombre ?? 'un usuario'}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="text-texto-secundario">Lo que hizo y lo que pasó con su cuenta</span>
            {state?.rol === 'ESPECIALISTA' && (
              <Link
                to={`/especialistas/${id}`}
                className="inline-flex items-center gap-1 font-semibold text-primario hover:underline"
              >
                Ver perfil público
                <ExternalLink size={12} />
              </Link>
            )}
          </div>
        </div>
      </div>
      {/* key: al navegar de un usuario a otro, la lista arranca de cero */}
      <ActividadLista key={id} fuente={{ tipo: 'usuario', id }} vacio="Este usuario todavía no tiene actividad registrada." />
    </div>
  );
}

import { useEffect, useState } from 'react';
import {
  getUsuarios,
  deleteUsuario,
  updatePlanUsuario,
  getVerificacionesAdmin,
  getSolicitudesAdmin,
  type UsuarioAdmin,
  type PlanEspecialista,
  type VerificacionAdmin,
  type Solicitud,
} from '@/lib/api';
import { formatDate } from '@/utils';
import { Trash2, FileCheck, Inbox } from 'lucide-react';
import { RevisionVerificacionesModal } from '@/components/admin/RevisionVerificacionesModal';
import { RevisionSolicitudesModal } from '@/components/admin/RevisionSolicitudesModal';
import { useAuthStore } from '@/store/authStore';

type Usuario = UsuarioAdmin;

const PLAN_LABEL: Record<PlanEspecialista, string> = {
  GRATUITO: 'Gratuito',
  PREMIUM: 'Premium',
};

const ROL_COLORS: Record<string, string> = {
  CLIENTE: 'bg-blue-100 text-blue-700',
  ESPECIALISTA: 'bg-teal-100 text-teal-700',
  ADMIN: 'bg-purple-100 text-purple-700',
};

export function Admin() {
  const { user: currentUser } = useAuthStore();
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [confirmPlanId, setConfirmPlanId] = useState<string | null>(null);
  const [savingPlan, setSavingPlan] = useState<string | null>(null);

  // Documentación pendiente: se carga al entrar para mostrar el contador en el botón.
  const [revisionOpen, setRevisionOpen] = useState(false);
  const [pendientes, setPendientes] = useState<VerificacionAdmin[]>([]);
  const [pendientesLoading, setPendientesLoading] = useState(true);
  const [pendientesError, setPendientesError] = useState('');

  useEffect(() => {
    getUsuarios()
      .then(setUsuarios)
      .catch((err) => setError(err.message || 'Error al cargar usuarios'))
      .finally(() => setIsLoading(false));
  }, []);

  const cargarPendientes = () => {
    setPendientesLoading(true);
    setPendientesError('');
    getVerificacionesAdmin('PENDIENTE')
      .then(setPendientes)
      .catch((err) => setPendientesError(err.message || 'Error al cargar la documentación'))
      .finally(() => setPendientesLoading(false));
  };

  useEffect(cargarPendientes, []);

  const abrirRevision = () => {
    cargarPendientes(); // lista fresca: pudieron llegar documentos nuevos
    setRevisionOpen(true);
  };

  // Solicitudes de cambio (rubro y oficios) pendientes: mismo esquema que la documentación.
  const [solicitudesOpen, setSolicitudesOpen] = useState(false);
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>([]);
  const [solicitudesLoading, setSolicitudesLoading] = useState(true);
  const [solicitudesError, setSolicitudesError] = useState('');

  const cargarSolicitudes = () => {
    setSolicitudesLoading(true);
    setSolicitudesError('');
    getSolicitudesAdmin('PENDIENTE')
      .then(setSolicitudes)
      .catch((err) => setSolicitudesError(err.message || 'Error al cargar las solicitudes'))
      .finally(() => setSolicitudesLoading(false));
  };

  useEffect(cargarSolicitudes, []);

  const abrirSolicitudes = () => {
    cargarSolicitudes();
    setSolicitudesOpen(true);
  };

  const handleDelete = async (id: string) => {
    setActionError('');
    setDeleting(id);
    try {
      await deleteUsuario(id);
      setUsuarios((prev) => prev.filter((u) => u.id !== id));
      setConfirmId(null);
    } catch (err: any) {
      setActionError(err.message || 'Error al eliminar usuario');
    } finally {
      setDeleting(null);
    }
  };

  const handleCambiarPlan = async (id: string, plan: PlanEspecialista) => {
    setActionError('');
    setSavingPlan(id);
    try {
      const res = await updatePlanUsuario(id, plan);
      setUsuarios((prev) => prev.map((u) => (u.id === res.id ? { ...u, plan: res.plan } : u)));
      setConfirmPlanId(null);
    } catch (err: any) {
      setActionError(err.message || 'Error al cambiar el plan');
    } finally {
      setSavingPlan(null);
    }
  };

  return (
    <div className="space-y-6 pt-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Panel de Administración</h1>
          <p className="text-gray-500 text-sm">Gestión de usuarios registrados</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={abrirSolicitudes}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <Inbox size={16} className="text-teal-700" />
            Revisar solicitudes
            {!solicitudesLoading && solicitudes.length > 0 && (
              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-amber-500 text-white text-xs font-bold leading-5 text-center">
                {solicitudes.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={abrirRevision}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <FileCheck size={16} className="text-teal-700" />
            Revisar documentación
            {!pendientesLoading && pendientes.length > 0 && (
              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-amber-500 text-white text-xs font-bold leading-5 text-center">
                {pendientes.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {solicitudesOpen && (
        <RevisionSolicitudesModal
          pendientes={solicitudes}
          isLoading={solicitudesLoading}
          loadError={solicitudesError}
          onResuelta={(id) => setSolicitudes((prev) => prev.filter((s) => s.id !== id))}
          onClose={() => setSolicitudesOpen(false)}
        />
      )}

      {revisionOpen && (
        <RevisionVerificacionesModal
          pendientes={pendientes}
          isLoading={pendientesLoading}
          loadError={pendientesError}
          onRevisada={(id) => setPendientes((prev) => prev.filter((v) => v.id !== id))}
          onClose={() => setRevisionOpen(false)}
        />
      )}

      {isLoading && (
        <div className="flex justify-center py-20">
          <div className="w-8 h-8 border-4 border-teal-700 border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {error && (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 border border-red-200">
          {error}
        </div>
      )}

      {actionError && (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 border border-red-200">
          {actionError}
        </div>
      )}

      {!isLoading && !error && (
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 text-xs font-semibold text-gray-500 uppercase tracking-wide">
            {usuarios.length} usuarios
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500 uppercase">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">Nombre</th>
                  <th className="px-4 py-3 text-left font-semibold">Email</th>
                  <th className="px-4 py-3 text-left font-semibold">Rol</th>
                  <th className="px-4 py-3 text-left font-semibold">Plan</th>
                  <th className="px-4 py-3 text-left font-semibold">Registro</th>
                  <th className="px-4 py-3 text-right font-semibold">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {usuarios.map((u) => (
                  <tr key={u.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3 font-medium text-gray-900">{u.nombre}</td>
                    <td className="px-4 py-3 text-gray-500">{u.email}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-bold px-2 py-1 rounded-full uppercase ${
                          ROL_COLORS[u.rol] ?? 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {u.rol}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {u.rol === 'ESPECIALISTA' && u.plan ? (
                        (() => {
                          const destino: PlanEspecialista = u.plan === 'PREMIUM' ? 'GRATUITO' : 'PREMIUM';
                          return (
                            <div className="flex items-center gap-2">
                              <span
                                className={`text-xs font-bold px-2 py-1 rounded-full uppercase ${
                                  u.plan === 'PREMIUM' ? 'bg-amber-100 text-amber-800' : 'bg-gray-100 text-gray-600'
                                }`}
                              >
                                {PLAN_LABEL[u.plan]}
                              </span>
                              {confirmPlanId === u.id ? (
                                <>
                                  <span className="text-xs text-gray-500">¿Pasar a {PLAN_LABEL[destino]}?</span>
                                  <button
                                    onClick={() => handleCambiarPlan(u.id, destino)}
                                    disabled={savingPlan === u.id}
                                    className="text-xs font-semibold text-teal-700 hover:text-teal-900 disabled:opacity-50"
                                  >
                                    {savingPlan === u.id ? 'Guardando...' : 'Sí, cambiar'}
                                  </button>
                                  <button
                                    onClick={() => setConfirmPlanId(null)}
                                    disabled={savingPlan === u.id}
                                    className="text-xs text-gray-500 hover:text-gray-700 disabled:opacity-50"
                                  >
                                    Cancelar
                                  </button>
                                </>
                              ) : (
                                <button
                                  onClick={() => setConfirmPlanId(u.id)}
                                  disabled={savingPlan !== null}
                                  className="text-xs font-semibold text-teal-700 hover:text-teal-900 hover:underline disabled:opacity-50"
                                >
                                  Pasar a {PLAN_LABEL[destino]}
                                </button>
                              )}
                            </div>
                          );
                        })()
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-500">{formatDate(u.createdAt)}</td>
                    <td className="px-4 py-3 text-right">
                      {u.rol === 'ADMIN' || u.id === currentUser?.id ? (
                        // El title va en el wrapper: algunos navegadores no muestran tooltips de botones disabled
                        <span
                          className="inline-flex cursor-not-allowed"
                          title={u.rol === 'ADMIN' ? 'No se puede eliminar un administrador' : 'No podés eliminar tu propio usuario'}
                        >
                          <button
                            disabled
                            aria-label={u.rol === 'ADMIN' ? 'No se puede eliminar un administrador' : 'No podés eliminar tu propio usuario'}
                            className="p-1.5 text-gray-400 opacity-50 rounded-lg pointer-events-none"
                          >
                            <Trash2 size={16} />
                          </button>
                        </span>
                      ) : confirmId === u.id ? (
                        <div className="flex items-center justify-end gap-2">
                          <span className="text-xs text-gray-500">¿Confirmar?</span>
                          <button
                            onClick={() => handleDelete(u.id)}
                            disabled={deleting === u.id}
                            className="text-xs font-semibold text-red-600 hover:text-red-800 disabled:opacity-50"
                          >
                            {deleting === u.id ? 'Eliminando...' : 'Sí, eliminar'}
                          </button>
                          <button
                            onClick={() => setConfirmId(null)}
                            disabled={deleting === u.id}
                            className="text-xs text-gray-500 hover:text-gray-700"
                          >
                            Cancelar
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setConfirmId(u.id)}
                          className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          title="Eliminar usuario"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

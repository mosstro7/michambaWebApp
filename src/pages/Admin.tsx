import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  getUsuarios,
  setUsuarioActivo,
  isApiError,
  updatePlanUsuario,
  getVerificacionesAdmin,
  getSolicitudesAdmin,
  enviarAviso,
  actividadDe,
  LIMITE_AVISO,
  type UsuarioAdmin,
  type PlanEspecialista,
  type VerificacionAdmin,
  type Solicitud,
} from '@/lib/api';
import { formatDate, formatDateTime, tiempoRelativo } from '@/utils';
import { FileCheck, Inbox, Activity, UserX, UserCheck, MessageSquare, Mail, Star, Search } from 'lucide-react';
import { ConfirmModal, FormModal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Contador } from '@/components/ui/Contador';
import { RevisionVerificacionesModal } from '@/components/admin/RevisionVerificacionesModal';
import { RevisionSolicitudesModal } from '@/components/admin/RevisionSolicitudesModal';
import { useAuthStore } from '@/store/authStore';

type Usuario = UsuarioAdmin;

const PLAN_LABEL: Record<PlanEspecialista, string> = {
  GRATUITO: 'Gratuito',
  PREMIUM: 'Premium',
};

type Orden = 'registro' | 'alfabetico' | 'actividad';
type FiltroRol = 'TODOS' | 'CLIENTE' | 'ESPECIALISTA' | 'ADMIN';

// Sin tildes ni mayúsculas, para buscar "Quintin" y encontrar "Quintín".
const normalizar = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Búsqueda, filtros y orden: todo en el front sobre GET /admin/usuarios.
function filtrarUsuarios(
  usuarios: Usuario[],
  { busqueda, rol, oficio, orden }: { busqueda: string; rol: FiltroRol; oficio: string; orden: Orden },
): Usuario[] {
  const q = normalizar(busqueda.trim());
  const lista = usuarios.filter(
    (u) =>
      (rol === 'TODOS' || u.rol === rol) &&
      (!oficio || (u.oficios ?? []).some((o) => o.id === oficio)) &&
      (!q || normalizar(`${u.nombre} ${u.apellido ?? ''} ${u.email}`).includes(q)),
  );
  const fecha = (s?: string | null) => (s ? new Date(s).getTime() : 0);
  if (orden === 'alfabetico') {
    return lista.sort((a, b) => nombreCompleto(a).localeCompare(nombreCompleto(b), 'es', { sensitivity: 'base' }));
  }
  if (orden === 'actividad') {
    // Los que no tienen actividad registrada van al final.
    return lista.sort((a, b) => fecha(actividadDe(b)) - fecha(actividadDe(a)));
  }
  return lista.sort((a, b) => fecha(b.createdAt) - fecha(a.createdAt));
}

const selectClass =
  'px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm text-gray-700 focus:ring-2 focus:ring-teal-600 focus:border-transparent';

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
  // Usuario a desactivar o reactivar (abre el ConfirmModal).
  const [confirmActivo, setConfirmActivo] = useState<{ usuario: Usuario; activo: boolean } | null>(null);
  const [savingActivo, setSavingActivo] = useState(false);
  const [actionError, setActionError] = useState('');
  const [confirmPlanId, setConfirmPlanId] = useState<string | null>(null);
  const [savingPlan, setSavingPlan] = useState<string | null>(null);
  const [avisoPara, setAvisoPara] = useState<Usuario | null>(null);
  const [okMessage, setOkMessage] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [orden, setOrden] = useState<Orden>('registro');
  const [filtroRol, setFiltroRol] = useState<FiltroRol>('TODOS');
  const [filtroOficio, setFiltroOficio] = useState('');

  // Oficios que aparecen en la lista, para el filtro.
  const oficios = useMemo(() => {
    const m = new Map<string, string>();
    for (const u of usuarios) for (const o of u.oficios ?? []) m.set(o.id, o.nombre);
    return [...m].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }, [usuarios]);
  const visibles = useMemo(
    () => filtrarUsuarios(usuarios, { busqueda, rol: filtroRol, oficio: filtroOficio, orden }),
    [usuarios, busqueda, filtroRol, filtroOficio, orden],
  );
  const hayFiltros = !!busqueda.trim() || filtroRol !== 'TODOS' || !!filtroOficio;

  // Documentación pendiente: se carga al entrar para mostrar el contador en el botón.
  const [revisionOpen, setRevisionOpen] = useState(false);
  const [pendientes, setPendientes] = useState<VerificacionAdmin[]>([]);
  const [pendientesLoading, setPendientesLoading] = useState(true);
  const [pendientesError, setPendientesError] = useState('');

  const cargarUsuarios = () =>
    getUsuarios()
      .then(setUsuarios)
      .catch((err) => setError(err.message || 'Error al cargar usuarios'))
      .finally(() => setIsLoading(false));

  useEffect(() => {
    cargarUsuarios();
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

  // No borra nada: corta o devuelve el acceso. El usuario sigue en la lista.
  const handleCambiarActivo = async () => {
    if (!confirmActivo) return;
    const { usuario, activo } = confirmActivo;
    setActionError('');
    setSavingActivo(true);
    try {
      const res = await setUsuarioActivo(usuario.id, activo);
      setUsuarios((prev) => prev.map((u) => (u.id === res.id ? { ...u, activo: res.activo } : u)));
      setConfirmActivo(null);
    } catch (err) {
      setConfirmActivo(null);
      // 403: es un admin o la propia cuenta. 404: ya no existe. En los dos casos
      // el mensaje del backend y la lista releída.
      setActionError((err as Error).message || 'No se pudo cambiar el estado de la cuenta');
      if (isApiError(err) && (err.status === 403 || err.status === 404)) cargarUsuarios();
    } finally {
      setSavingActivo(false);
    }
  };

  const handleCambiarPlan = async (id: string, plan: PlanEspecialista) => {
    setActionError('');
    setSavingPlan(id);
    try {
      const res = await updatePlanUsuario(id, plan);
      setUsuarios((prev) => prev.map((u) => (u.id === res.id ? { ...u, plan: res.plan } : u)));
      setConfirmPlanId(null);
      // Si tenía un pedido de Premium pendiente, el backend lo canceló: sale de la cola.
      const cancelada = res.solicitudPlanCancelada;
      if (cancelada) setSolicitudes((prev) => prev.filter((s) => s.id !== cancelada));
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
          {/* Página aparte y no pestaña: la TabBar del admin ya tiene 5 en 375 px. */}
          <Link
            to="/admin/resenas"
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50"
          >
            <Star size={16} className="text-teal-700" aria-hidden="true" />
            Moderar reseñas
          </Link>
        </div>
      </div>

      {solicitudesOpen && (
        <RevisionSolicitudesModal
          pendientes={solicitudes}
          isLoading={solicitudesLoading}
          loadError={solicitudesError}
          onResuelta={(id, resultado) => {
            setSolicitudes((prev) => prev.filter((s) => s.id !== id));
            // Pase a Premium aprobado: la columna Plan queda al día sin recargar.
            if (resultado?.tipo === 'CAMBIO_PLAN' && resultado.estado === 'APROBADA' && resultado.solicitanteId) {
              const sid = resultado.solicitanteId;
              setUsuarios((prev) => prev.map((u) => (u.id === sid ? { ...u, plan: 'PREMIUM' } : u)));
            }
          }}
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

      {confirmActivo && (
        <ConfirmModal
          title={
            confirmActivo.activo
              ? `¿Reactivar a ${confirmActivo.usuario.nombre}?`
              : `¿Desactivar a ${confirmActivo.usuario.nombre}?`
          }
          description={
            confirmActivo.activo
              ? 'Va a poder volver a entrar con su contraseña y todo funciona como antes.'
              : 'No se borra nada: sus pedidos, propuestas, chats y reseñas quedan como están. Se le corta el acceso en el momento (se cierra su sesión y no puede volver a entrar). Lo podés reactivar cuando quieras.'
          }
          confirmLabel={confirmActivo.activo ? 'Reactivar' : 'Desactivar'}
          danger={!confirmActivo.activo}
          isSubmitting={savingActivo}
          onConfirm={handleCambiarActivo}
          onCancel={() => setConfirmActivo(null)}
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

      {okMessage && (
        <div role="status" className="rounded-lg bg-teal-50 px-4 py-3 text-sm text-teal-800 border border-teal-200">
          {okMessage}
        </div>
      )}

      {avisoPara && (
        <AvisoModal
          usuario={avisoPara}
          onClose={() => setAvisoPara(null)}
          onEnviado={() => {
            setOkMessage(`Le enviamos el aviso a ${nombreCompleto(avisoPara)}.`);
            setAvisoPara(null);
          }}
          onError={(mensaje, inactivo) => {
            const id = avisoPara.id;
            setAvisoPara(null);
            setActionError(mensaje);
            // Lo desactivaron mientras tanto: la fila pasa a desactivada.
            if (inactivo) setUsuarios((prev) => prev.map((u) => (u.id === id ? { ...u, activo: false } : u)));
            else cargarUsuarios();
          }}
        />
      )}

      {!isLoading && !error && (
        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 space-y-3" data-testid="usuarios-filtros">
            <div className="flex flex-wrap gap-2">
              <label className="relative flex-1 min-w-[200px]">
                <span className="sr-only">Buscar por nombre o email</span>
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
                <input
                  type="search"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar por nombre o email"
                  data-testid="usuarios-busqueda"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 text-sm focus:ring-2 focus:ring-teal-600 focus:border-transparent"
                />
              </label>
              <select
                value={orden}
                onChange={(e) => setOrden(e.target.value as Orden)}
                aria-label="Ordenar"
                data-testid="usuarios-orden"
                className={selectClass}
              >
                <option value="registro">Más nuevos primero</option>
                <option value="alfabetico">Alfabético</option>
                <option value="actividad">Última actividad</option>
              </select>
              <select
                value={filtroRol}
                onChange={(e) => {
                  const rol = e.target.value as FiltroRol;
                  setFiltroRol(rol);
                  // Solo los especialistas tienen oficios.
                  if (rol !== 'TODOS' && rol !== 'ESPECIALISTA') setFiltroOficio('');
                }}
                aria-label="Filtrar por rol"
                data-testid="usuarios-rol"
                className={selectClass}
              >
                <option value="TODOS">Todos los roles</option>
                <option value="CLIENTE">Clientes</option>
                <option value="ESPECIALISTA">Especialistas</option>
                <option value="ADMIN">Administradores</option>
              </select>
              <select
                value={filtroOficio}
                onChange={(e) => {
                  setFiltroOficio(e.target.value);
                  if (e.target.value) setFiltroRol('ESPECIALISTA');
                }}
                aria-label="Filtrar por oficio"
                data-testid="usuarios-oficio"
                disabled={filtroRol === 'CLIENTE' || filtroRol === 'ADMIN'}
                className={`${selectClass} disabled:opacity-50`}
              >
                <option value="">Todos los oficios</option>
                {oficios.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-gray-500 uppercase tracking-wide">
              <span data-testid="usuarios-cantidad">
                {hayFiltros ? `${visibles.length} de ${usuarios.length} usuarios` : `${usuarios.length} usuarios`}
                {usuarios.some((u) => u.activo === false) &&
                  ` · ${usuarios.filter((u) => u.activo === false).length} desactivados`}
              </span>
              {hayFiltros && (
                <button
                  type="button"
                  onClick={() => {
                    setBusqueda('');
                    setFiltroRol('TODOS');
                    setFiltroOficio('');
                  }}
                  className="normal-case tracking-normal font-semibold text-teal-700 hover:underline"
                >
                  Limpiar filtros
                </button>
              )}
            </div>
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
                  <th className="px-4 py-3 text-left font-semibold">Última actividad</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {visibles.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-sm text-gray-400">
                      Ningún usuario coincide con la búsqueda o los filtros.
                    </td>
                  </tr>
                )}
                {visibles.map((u) => {
                  const inactivo = u.activo === false;
                  const protegido = u.rol === 'ADMIN' || u.id === currentUser?.id;
                  const acciones = (
                    <AccionesUsuario
                      usuario={u}
                      protegido={protegido}
                      esPropia={u.id === currentUser?.id}
                      disabled={savingActivo}
                      onCambiarActivo={(activo) => setConfirmActivo({ usuario: u, activo })}
                      onAviso={() => {
                        setActionError('');
                        setOkMessage('');
                        setAvisoPara(u);
                      }}
                    />
                  );
                  return (
                  <tr key={u.id} className={`hover:bg-gray-50 transition-colors ${inactivo ? 'bg-gray-50/70' : ''}`}>
                    <td className="px-4 py-3 font-medium text-gray-900">
                      <div className="flex flex-col items-start gap-1">
                        <span className={inactivo ? 'text-gray-500' : ''}>{nombreCompleto(u)}</span>
                        {inactivo && (
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-gray-200 text-gray-700">
                            Desactivado
                          </span>
                        )}
                        {/* Debajo del nombre en todos los tamaños: con cuatro acciones, una columna
                            propia hacía que la tabla se saliera del ancho también en desktop. */}
                        <div className="flex flex-wrap gap-x-1 -ml-2 whitespace-nowrap">{acciones}</div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-gray-500">{u.email}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-bold px-2 py-1 rounded-full uppercase ${
                          ROL_COLORS[u.rol] ?? 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {u.rol}
                      </span>
                      {(u.oficios?.length ?? 0) > 0 && (
                        <p className="mt-1.5 text-xs text-gray-500 max-w-[180px]" data-testid="usuario-oficios">
                          {u.oficios!.map((o) => o.nombre).join(', ')}
                        </p>
                      )}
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
                    <td className="px-4 py-3 text-gray-500 whitespace-nowrap" data-testid="usuario-actividad">
                      <UltimaActividad usuario={u} />
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function UltimaActividad({ usuario }: { usuario: Usuario }) {
  if (!usuario.ultimaActividad) return <span className="text-gray-400">—</span>;
  const cuando = actividadDe(usuario);
  if (!cuando) return <span className="text-gray-400">Sin actividad registrada</span>;
  return <span title={formatDateTime(cuando)}>{tiempoRelativo(cuando)}</span>;
}

function nombreCompleto(u: Usuario) {
  return `${u.nombre} ${u.apellido ?? ''}`.trim();
}

// Para comunicaciones largas: el cliente de mail del admin, con el nombre en el asunto.
function mailtoUsuario(u: Usuario) {
  const asunto = `Mi Chamba · ${nombreCompleto(u)}`;
  return `mailto:${encodeURIComponent(u.email)}?subject=${encodeURIComponent(asunto)}`;
}

// Aviso del admin: le llega al usuario como notificación (1 a 1000 caracteres).
function AvisoModal({
  usuario,
  onClose,
  onEnviado,
  onError,
}: {
  usuario: Usuario;
  onClose: () => void;
  onEnviado: () => void;
  // 409 USUARIO_INACTIVO / 403 / 404: se cierra y la página muestra el mensaje.
  onError: (mensaje: string, inactivo: boolean) => void;
}) {
  const [mensaje, setMensaje] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const largo = mensaje.trim().length;
  const valido = largo >= 1 && largo <= LIMITE_AVISO;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valido) return;
    setError('');
    setIsSubmitting(true);
    try {
      await enviarAviso(usuario.id, mensaje);
      onEnviado();
    } catch (err) {
      const texto = (err as Error).message || 'No se pudo enviar el aviso';
      if (isApiError(err, 'USUARIO_INACTIVO') || (isApiError(err) && (err.status === 403 || err.status === 404))) {
        onError(texto, isApiError(err, 'USUARIO_INACTIVO'));
        return;
      }
      setError(texto);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormModal title={`Enviar aviso a ${nombreCompleto(usuario)}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 border border-red-200">
            {error}
          </div>
        )}
        <p className="text-sm text-gray-600">
          Le llega como notificación en Mi Chamba. Para algo más largo o con adjuntos,{' '}
          <a href={mailtoUsuario(usuario)} className="font-semibold text-teal-700 hover:underline">
            escribile por mail
          </a>
          .
        </p>
        <div>
          <label htmlFor="mensaje-aviso" className="block text-sm font-medium text-gray-700 mb-1">
            Mensaje
          </label>
          <textarea
            id="mensaje-aviso"
            value={mensaje}
            onChange={(e) => setMensaje(e.target.value)}
            placeholder="Por ejemplo: tu pedido tenía un teléfono en la descripción y lo dimos de baja."
            disabled={isSubmitting}
            className="w-full px-4 py-3 rounded-xl border border-gray-300 focus:ring-2 focus:ring-teal-600 focus:border-transparent min-h-[140px] text-sm"
          />
          <Contador valor={mensaje} max={LIMITE_AVISO} />
        </div>
        <div className="flex gap-3">
          <Button type="button" variant="outline" className="flex-1" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" className="flex-1" isLoading={isSubmitting} disabled={!valido}>
            Enviar aviso
          </Button>
        </div>
      </form>
    </FormModal>
  );
}

// Acciones de una fila: ver actividad, aviso, mail y desactivar/reactivar.
// Van debajo del nombre (en una columna propia la tabla se salía del ancho y
// había que desplazarla de costado).
function AccionesUsuario({
  usuario: u,
  protegido,
  esPropia,
  disabled,
  onCambiarActivo,
  onAviso,
}: {
  usuario: Usuario;
  protegido: boolean;
  esPropia: boolean;
  disabled: boolean;
  onCambiarActivo: (activo: boolean) => void;
  onAviso: () => void;
}) {
  const inactivo = u.activo === false;
  // El backend responde 403 a un aviso para un admin o la propia cuenta, y 409 a un desactivado.
  const motivoSinAviso = protegido
    ? u.rol === 'ADMIN'
      ? 'No se le envían avisos a un administrador'
      : 'No podés enviarte un aviso'
    : inactivo
    ? 'La cuenta está desactivada y no puede ver avisos. Escribile por mail.'
    : null;
  return (
    <>
      <Link
        to={`/admin/actividad/usuario/${u.id}`}
        state={{ nombre: u.nombre, rol: u.rol }}
        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-teal-700 hover:bg-teal-50"
      >
        <Activity size={14} aria-hidden="true" />
        Ver actividad
      </Link>
      {motivoSinAviso ? (
        <span className="inline-flex cursor-not-allowed" title={motivoSinAviso}>
          <button
            disabled
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-gray-400 opacity-60 pointer-events-none"
          >
            <MessageSquare size={14} aria-hidden="true" />
            Enviar aviso
          </button>
        </span>
      ) : (
        <button
          onClick={onAviso}
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-teal-700 hover:bg-teal-50"
        >
          <MessageSquare size={14} aria-hidden="true" />
          Enviar aviso
        </button>
      )}
      {!esPropia && (
        <a
          href={mailtoUsuario(u)}
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-teal-700 hover:bg-teal-50"
        >
          <Mail size={14} aria-hidden="true" />
          Enviar mail
        </a>
      )}
      {protegido ? (
        // El title va en el wrapper: algunos navegadores no muestran tooltips de botones disabled
        <span
          className="inline-flex cursor-not-allowed"
          title={u.rol === 'ADMIN' ? 'No se puede desactivar un administrador' : 'No podés desactivar tu propia cuenta'}
        >
          <button
            disabled
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-gray-400 opacity-60 pointer-events-none"
          >
            <UserX size={14} aria-hidden="true" />
            Desactivar
          </button>
        </span>
      ) : inactivo ? (
        <button
          onClick={() => onCambiarActivo(true)}
          disabled={disabled}
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-50"
        >
          <UserCheck size={14} aria-hidden="true" />
          Reactivar
        </button>
      ) : (
        <button
          onClick={() => onCambiarActivo(false)}
          disabled={disabled}
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
        >
          <UserX size={14} aria-hidden="true" />
          Desactivar
        </button>
      )}
    </>
  );
}

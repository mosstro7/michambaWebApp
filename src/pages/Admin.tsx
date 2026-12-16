import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  getUsuarios,
  setUsuarioActivo,
  isApiError,
  updatePlanUsuario,
  getVerificacionesAdmin,
  getSolicitudesAdmin,
  actividadDe,
  type UsuarioAdmin,
  type PlanEspecialista,
  type VerificacionAdmin,
  type Solicitud,
} from '@/lib/api';
import { formatDateTime, formatFechaAR, tiempoRelativo } from '@/utils';
import { FileCheck, Inbox, Star, Search } from 'lucide-react';
import { ConfirmModal } from '@/components/ui/Modal';
import { EncabezadoSeccion } from '@/components/ui/EncabezadoSeccion';
import { AccionesUsuario, AvisoModal, nombreCompleto } from '@/components/admin/AccionesUsuario';
import { RevisionVerificacionesModal } from '@/components/admin/RevisionVerificacionesModal';
import { RevisionSolicitudesModal } from '@/components/admin/RevisionSolicitudesModal';
import { useAuthStore } from '@/store/authStore';
import { BadgePlus, PlusCancelado } from '@/components/ui/BadgePlus';
import { useAlLlegarNotificacion, NOTIS_PLUS } from '@/hooks/useAlLlegarNotificacion';

type Usuario = UsuarioAdmin;

const PLAN_LABEL: Record<PlanEspecialista, string> = {
  GRATUITO: 'Gratuito',
  PREMIUM: 'Plus',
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
  'px-3 py-2 rounded-xl border border-borde bg-superficie text-sm text-texto-cuerpo focus:ring-2 focus:ring-foco focus:border-transparent';

const ROL_COLORS: Record<string, string> = {
  CLIENTE: 'bg-rol-cliente-suave text-rol-cliente',
  ESPECIALISTA: 'bg-rol-especialista-suave text-rol-especialista',
  ADMIN: 'bg-rol-admin-suave text-rol-admin',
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

  // Un especialista canceló o reanudó su Plus: la columna Plan se relee sin recargar.
  useAlLlegarNotificacion(NOTIS_PLUS, () => { cargarUsuarios(); });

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
      // Cambiar el plan a mano limpia la cancelación del Plus.
      setUsuarios((prev) =>
        prev.map((u) => (u.id === res.id ? { ...u, plan: res.plan, premiumCancelado: false, premiumHasta: null } : u)),
      );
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
      <EncabezadoSeccion
        envolver
        titulo="Panel de Administración"
        subtitulo="Gestión de usuarios registrados"
        acciones={
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={abrirSolicitudes}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-borde bg-superficie text-sm font-medium text-texto-cuerpo hover:bg-superficie-hover"
          >
            <Inbox size={16} className="text-primario" />
            Revisar solicitudes
            {!solicitudesLoading && solicitudes.length > 0 && (
              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-contador text-texto-invertido text-xs font-bold leading-5 text-center">
                {solicitudes.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={abrirRevision}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-borde bg-superficie text-sm font-medium text-texto-cuerpo hover:bg-superficie-hover"
          >
            <FileCheck size={16} className="text-primario" />
            Revisar documentación
            {!pendientesLoading && pendientes.length > 0 && (
              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-contador text-texto-invertido text-xs font-bold leading-5 text-center">
                {pendientes.length}
              </span>
            )}
          </button>
          {/* Página aparte y no pestaña: la TabBar del admin ya tiene 5 en 375 px. */}
          <Link
            to="/admin/resenas"
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-borde bg-superficie text-sm font-medium text-texto-cuerpo hover:bg-superficie-hover"
          >
            <Star size={16} className="text-primario" aria-hidden="true" />
            Moderar reseñas
          </Link>
        </div>
        }
      />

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
          <div className="w-8 h-8 border-4 border-primario border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {error && (
        <div className="rounded-lg bg-error-suave px-4 py-3 text-sm text-error-fuerte border border-error-borde">
          {error}
        </div>
      )}

      {actionError && (
        <div className="rounded-lg bg-error-suave px-4 py-3 text-sm text-error-fuerte border border-error-borde">
          {actionError}
        </div>
      )}

      {okMessage && (
        <div role="status" className="rounded-lg bg-primario-suave px-4 py-3 text-sm text-primario-fuerte border border-primario-borde">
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
        <div className="bg-superficie rounded-2xl border border-borde-suave overflow-hidden">
          <div className="px-4 py-3 border-b border-borde-suave space-y-3" data-testid="usuarios-filtros">
            <div className="flex flex-wrap gap-2">
              <label className="relative flex-1 min-w-[200px]">
                <span className="sr-only">Buscar por nombre o email</span>
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-icono" aria-hidden="true" />
                <input
                  type="search"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar por nombre o email"
                  data-testid="usuarios-busqueda"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-borde text-sm focus:ring-2 focus:ring-foco focus:border-transparent"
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
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-texto-secundario">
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
                  className="normal-case tracking-normal font-semibold text-primario hover:underline"
                >
                  Limpiar filtros
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-superficie-suave text-xs text-texto-secundario">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">Nombre</th>
                  <th className="px-4 py-3 text-left font-semibold">Email</th>
                  <th className="px-4 py-3 text-left font-semibold">Rol</th>
                  <th className="px-4 py-3 text-left font-semibold">Plan</th>
                  <th className="px-4 py-3 text-left font-semibold">Registro</th>
                  <th className="px-4 py-3 text-left font-semibold">Última actividad</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-borde-tenue">
                {visibles.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-sm text-texto-tenue">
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
                  <tr key={u.id} className={`hover:bg-superficie-hover transition-colors ${inactivo ? 'bg-superficie-suave/70' : ''}`}>
                    <td className="px-4 py-3 font-medium text-texto">
                      <div className="flex flex-col items-start gap-1">
                        <span className={inactivo ? 'text-texto-secundario' : ''}>{nombreCompleto(u)}</span>
                        {inactivo && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-superficie-marcada text-texto-cuerpo">
                            Desactivado
                          </span>
                        )}
                        {/* Debajo del nombre en todos los tamaños: con cuatro acciones, una columna
                            propia hacía que la tabla se saliera del ancho también en desktop.
                            El ancho mínimo las deja en dos líneas, no una por línea. */}
                        <div className={accionesFilaClass}>{acciones}</div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-texto-secundario">
                      <span className="block max-w-[210px] truncate" title={u.email}>{u.email}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-bold px-2 py-1 rounded-full ${
                          ROL_COLORS[u.rol] ?? 'bg-superficie-hundida text-texto-medio'
                        }`}
                      >
                        {u.rol}
                      </span>
                      {(u.oficios?.length ?? 0) > 0 && (
                        <p className="mt-1.5 text-xs text-texto-secundario max-w-[180px]" data-testid="usuario-oficios">
                          {u.oficios!.map((o) => o.nombre).join(', ')}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {u.rol === 'ESPECIALISTA' && u.plan ? (
                        (() => {
                          const destino: PlanEspecialista = u.plan === 'PREMIUM' ? 'GRATUITO' : 'PREMIUM';
                          return (
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 max-w-[210px]">
                              {u.plan === 'PREMIUM' ? (
                                <>
                                  <BadgePlus />
                                  {u.premiumCancelado && <PlusCancelado hasta={u.premiumHasta} />}
                                </>
                              ) : (
                                <span className="text-xs font-bold px-2 py-1 rounded-full bg-superficie-hundida text-texto-medio">
                                  {PLAN_LABEL[u.plan]}
                                </span>
                              )}
                              {confirmPlanId === u.id ? (
                                <>
                                  <span className="text-xs text-texto-secundario">¿Pasar a {PLAN_LABEL[destino]}?</span>
                                  <button
                                    onClick={() => handleCambiarPlan(u.id, destino)}
                                    disabled={savingPlan === u.id}
                                    className="text-xs font-semibold text-primario hover:text-primario-oscuro disabled:opacity-50"
                                  >
                                    {savingPlan === u.id ? 'Guardando...' : 'Sí, cambiar'}
                                  </button>
                                  <button
                                    onClick={() => setConfirmPlanId(null)}
                                    disabled={savingPlan === u.id}
                                    className="text-xs text-texto-secundario hover:text-texto-cuerpo disabled:opacity-50"
                                  >
                                    Cancelar
                                  </button>
                                </>
                              ) : (
                                <button
                                  onClick={() => setConfirmPlanId(u.id)}
                                  disabled={savingPlan !== null}
                                  className="text-xs font-semibold text-primario hover:text-primario-oscuro hover:underline disabled:opacity-50"
                                >
                                  Pasar a {PLAN_LABEL[destino]}
                                </button>
                              )}
                            </div>
                          );
                        })()
                      ) : (
                        <span className="text-texto-tenue">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-texto-secundario whitespace-nowrap">{formatFechaAR(u.createdAt)}</td>
                    <td className="px-4 py-3 text-texto-secundario whitespace-nowrap" data-testid="usuario-actividad">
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

// Acciones de la fila: chicas, y la última (Desactivar / Reactivar) separada del
// resto con una línea vertical.
const accionesFilaClass = [
  'flex flex-wrap items-center min-w-[19rem] -ml-1.5 whitespace-nowrap',
  '[&_a]:px-1.5 [&_a]:py-1 [&_button]:px-1.5 [&_button]:py-1',
  '[&>:last-child]:relative [&>:last-child]:ml-3',
  "[&>:last-child]:before:content-[''] [&>:last-child]:before:absolute [&>:last-child]:before:-left-1.5",
  '[&>:last-child]:before:top-1/2 [&>:last-child]:before:-translate-y-1/2',
  '[&>:last-child]:before:h-4 [&>:last-child]:before:w-px [&>:last-child]:before:bg-borde-fuerte',
].join(' ');

function UltimaActividad({ usuario }: { usuario: Usuario }) {
  if (!usuario.ultimaActividad) return <span className="text-texto-tenue">—</span>;
  const cuando = actividadDe(usuario);
  if (!cuando) return <span className="text-texto-tenue">Sin actividad registrada</span>;
  return <span title={formatDateTime(cuando)}>{tiempoRelativo(cuando)}</span>;
}

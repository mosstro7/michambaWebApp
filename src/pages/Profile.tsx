import { useEffect, useState } from 'react';
import { useAlLlegarNotificacion, NOTIS_PERFIL } from '@/hooks/useAlLlegarNotificacion';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/store/authStore';
import { getMe, updateMe, getPerfilEspecialista, crearSolicitud, cancelarSolicitud, isApiError, LIMITES_NOMBRE } from '@/lib/api';
import type { Me, Calificacion, Solicitud } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Avatar } from '@/components/ui/Avatar';
import { AvatarUpload } from '@/components/ui/AvatarUpload';
import { VerificacionSection, DocVerificadoBadge } from '@/components/ui/VerificacionSection';
import { CupoPropuestas } from '@/components/ui/CupoPropuestas';
import { PedirPremium } from '@/components/ui/PedirPremium';
import { formatDate } from '@/utils';
import { Role, type Category } from '@/types';
import { useCategorias } from '@/hooks/useCategorias';
import { CategoryMultiSelect, OficioChips, CambioChips } from '@/components/ui/CategoryMultiSelect';
import {
  Phone, MapPin, ShieldCheck, LogOut, Settings, ChevronRight,
  Star, Briefcase, Wrench, FileText, Clock, User as UserIcon,
} from 'lucide-react';

function StarDisplay({ value }: { value: number }) {
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          size={14}
          className={n <= Math.round(value) ? 'text-amber-400 fill-amber-400' : 'text-gray-200 fill-gray-200'}
        />
      ))}
    </div>
  );
}

interface FieldCardProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  onSave: (val: string) => Promise<void>;
  textarea?: boolean;
  placeholder?: string;
}

function FieldCard({ icon, label, value, onSave, textarea = false, placeholder }: FieldCardProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { if (!editing) setDraft(value); }, [value, editing]);

  const handleSave = async () => {
    const trimmed = draft.trim();
    if (trimmed === value.trim()) { setEditing(false); return; }
    setSaving(true);
    setError('');
    try {
      await onSave(trimmed);
      setEditing(false);
    } catch (e: any) {
      setError(e.message || 'Error al guardar');
    } finally {
      setSaving(false);
    }
  };

  const cancel = () => { setEditing(false); setDraft(value); setError(''); };

  return (
    <Card className="p-4 space-y-2">
      <div className="flex items-start justify-between">
        <div className="flex items-center space-x-3 min-w-0">
          <div className="p-2 bg-gray-100 rounded-lg text-gray-500 flex-shrink-0">{icon}</div>
          <div className="min-w-0">
            <p className="text-xs text-gray-400 uppercase font-bold tracking-wider">{label}</p>
            {!editing && (
              <p className="font-medium mt-0.5 break-words">
                {value || <span className="text-gray-400 italic text-sm font-normal">Sin completar</span>}
              </p>
            )}
          </div>
        </div>
        {!editing && (
          <Button variant="ghost" size="sm" className="flex-shrink-0 ml-2" onClick={() => setEditing(true)}>
            Editar
          </Button>
        )}
      </div>
      {editing && (
        <div className="space-y-2 pl-[52px]">
          {textarea ? (
            <textarea
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={placeholder}
              className="w-full px-3 py-2 text-sm rounded-xl border border-gray-300 focus:ring-2 focus:ring-teal-600 focus:border-transparent min-h-[80px]"
            />
          ) : (
            <input
              autoFocus
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={placeholder}
              className="w-full px-3 py-2 text-sm rounded-xl border border-gray-300 focus:ring-2 focus:ring-teal-600 focus:border-transparent"
            />
          )}
          {error && <p className="text-xs text-red-600">{error}</p>}
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={cancel} disabled={saving}>
              Cancelar
            </Button>
            <Button size="sm" isLoading={saving} onClick={handleSave}>
              Guardar
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}

// Nombre y apellido se editan juntos: con trim, obligatorios y de 1 a 60.
// Sirve para las cuentas viejas que quedaron con el apellido vacío.
function NombreCard({
  nombre,
  apellido,
  onSave,
}: {
  nombre: string;
  apellido: string;
  onSave: (nombre: string, apellido: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draftNombre, setDraftNombre] = useState(nombre);
  const [draftApellido, setDraftApellido] = useState(apellido);
  const [saving, setSaving] = useState(false);
  const [intentado, setIntentado] = useState(false);
  const [errores, setErrores] = useState<string[]>([]);

  const start = () => {
    setDraftNombre(nombre);
    setDraftApellido(apellido);
    setIntentado(false);
    setErrores([]);
    setEditing(true);
  };

  const nombreOk = draftNombre.trim().length > 0;
  const apellidoOk = draftApellido.trim().length > 0;

  const handleSave = async () => {
    setIntentado(true);
    setErrores([]);
    if (!nombreOk || !apellidoOk) return;
    const n = draftNombre.trim();
    const a = draftApellido.trim();
    if (n === nombre && a === apellido) { setEditing(false); return; }
    setSaving(true);
    try {
      await onSave(n, a);
      setEditing(false);
    } catch (e) {
      setErrores(isApiError(e) && e.messages?.length ? e.messages : [(e as Error).message || 'Error al guardar']);
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full px-3 py-2 text-sm rounded-xl border border-gray-300 focus:ring-2 focus:ring-teal-600 focus:border-transparent';

  return (
    <Card className="p-4 space-y-2">
      <div className="flex items-start justify-between">
        <div className="flex items-center space-x-3 min-w-0">
          <div className="p-2 bg-gray-100 rounded-lg text-gray-500 flex-shrink-0"><UserIcon size={20} /></div>
          <div className="min-w-0">
            <p className="text-xs text-gray-400 uppercase font-bold tracking-wider">Nombre y apellido</p>
            {!editing && (
              <p className="font-medium mt-0.5 break-words">
                {nombre} {apellido || <span className="text-amber-700 italic text-sm font-normal">(falta el apellido)</span>}
              </p>
            )}
          </div>
        </div>
        {!editing && (
          <Button variant="ghost" size="sm" className="flex-shrink-0 ml-2" onClick={start}>
            Editar
          </Button>
        )}
      </div>
      {editing && (
        <div className="space-y-2 pl-[52px]">
          <div>
            <label htmlFor="perfil-nombre" className="block text-xs font-medium text-gray-600 mb-1">Nombre</label>
            <input
              id="perfil-nombre"
              autoFocus
              type="text"
              autoComplete="given-name"
              maxLength={LIMITES_NOMBRE.max}
              value={draftNombre}
              onChange={(e) => setDraftNombre(e.target.value)}
              aria-invalid={intentado && !nombreOk}
              className={inputClass}
            />
            {intentado && !nombreOk && <p className="mt-1 text-xs text-red-600">Ingresá tu nombre</p>}
          </div>
          <div>
            <label htmlFor="perfil-apellido" className="block text-xs font-medium text-gray-600 mb-1">Apellido</label>
            <input
              id="perfil-apellido"
              type="text"
              autoComplete="family-name"
              maxLength={LIMITES_NOMBRE.max}
              value={draftApellido}
              onChange={(e) => setDraftApellido(e.target.value)}
              aria-invalid={intentado && !apellidoOk}
              className={inputClass}
            />
            {intentado && !apellidoOk && <p className="mt-1 text-xs text-red-600">Ingresá tu apellido</p>}
          </div>
          {errores.map((m) => (
            <p key={m} className="text-xs text-red-600">{m}</p>
          ))}
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setEditing(false)} disabled={saving}>
              Cancelar
            </Button>
            <Button size="sm" isLoading={saving} onClick={handleSave}>
              Guardar
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}

interface OficiosCardProps {
  oficios: Category[];
  solicitud: Solicitud | null;
  // Primera carga (sin oficios): PATCH /usuarios/me directo.
  onSave: (ids: string[]) => Promise<void>;
  onSolicitudChange: (s: Solicitud | null) => void;
  // Vuelve a leer /usuarios/me (p. ej. ante un 409 SOLICITUD_PENDIENTE).
  onRecargar: () => void;
}

// Sin oficios, se guardan directo. Con oficios, el cambio es una solicitud que
// revisa un administrador; mientras hay una pendiente no se puede pedir otra.
function OficiosCard({ oficios, solicitud, onSave, onSolicitudChange, onRecargar }: OficiosCardProps) {
  const { categorias, isLoading, error: catsError } = useCategorias();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);
  const [motivo, setMotivo] = useState('');
  const [saving, setSaving] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [error, setError] = useState('');
  // El PATCH respondió 409 OFICIOS_REQUIEREN_APROBACION: se ofrece mandar la solicitud.
  const [requiereAprobacion, setRequiereAprobacion] = useState(false);

  const conOficios = oficios.length > 0;
  const modoSolicitud = conOficios || requiereAprobacion;

  const start = () => {
    setDraft(oficios.map((o) => o.id));
    setMotivo('');
    setError('');
    setRequiereAprobacion(false);
    setEditing(true);
  };

  const cancel = () => { setEditing(false); setError(''); setRequiereAprobacion(false); };

  const validar = (): boolean => {
    if (draft.length === 0) {
      setError('Elegí al menos un oficio.');
      return false;
    }
    const actuales = oficios.map((o) => o.id);
    const iguales = draft.length === actuales.length && draft.every((id) => actuales.includes(id));
    if (iguales) {
      if (modoSolicitud) setError('Elegiste los mismos oficios que ya tenés.');
      else setEditing(false);
      return false;
    }
    return true;
  };

  const handleGuardarDirecto = async () => {
    if (!validar()) return;
    setSaving(true);
    setError('');
    try {
      await onSave(draft);
      setEditing(false);
    } catch (e) {
      if (isApiError(e, 'OFICIOS_REQUIEREN_APROBACION')) {
        setRequiereAprobacion(true);
        setError('');
      } else {
        setError((e as Error).message || 'Error al guardar');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleEnviarSolicitud = async () => {
    if (!validar()) return;
    setSaving(true);
    setError('');
    try {
      const nueva = await crearSolicitud({
        tipo: 'CAMBIO_OFICIOS',
        categoriaIds: draft,
        ...(motivo.trim() ? { motivo: motivo.trim() } : {}),
      });
      onSolicitudChange(nueva);
      setEditing(false);
      setRequiereAprobacion(false);
    } catch (e) {
      setError((e as Error).message || 'No se pudo enviar la solicitud');
      // Ya había una en revisión (otra pestaña): se recarga para mostrar el banner.
      if (isApiError(e, 'SOLICITUD_PENDIENTE')) {
        setEditing(false);
        onRecargar();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCancelarSolicitud = async () => {
    if (!solicitud) return;
    setCancelando(true);
    setError('');
    try {
      await cancelarSolicitud(solicitud.id);
      onSolicitudChange(null);
    } catch (e) {
      setError((e as Error).message || 'No se pudo cancelar la solicitud');
      // 409: ya la revisó un admin; se recarga para ver los oficios al día.
      if (isApiError(e) && e.status === 409) onRecargar();
    } finally {
      setCancelando(false);
    }
  };

  const agrega = solicitud?.agrega ?? [];
  const quita = solicitud?.quita ?? [];

  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-start justify-between">
        <div className="flex items-center space-x-3 min-w-0">
          <div className="p-2 bg-gray-100 rounded-lg text-gray-500 flex-shrink-0"><Briefcase size={20} /></div>
          <div className="min-w-0">
            <p className="text-xs text-gray-400 uppercase font-bold tracking-wider">Oficios</p>
            {!editing && !conOficios && (
              <p className="text-gray-400 italic text-sm mt-0.5">Sin completar</p>
            )}
            {editing && (
              <p className="text-xs text-gray-500 mt-0.5">
                {modoSolicitud
                  ? `Elegí la lista completa que querés tener (${draft.length} elegidos)`
                  : `Elegí todos los que hacés (${draft.length} elegidos)`}
              </p>
            )}
          </div>
        </div>
        {!editing && !solicitud && (
          <Button variant="ghost" size="sm" className="flex-shrink-0 ml-2" onClick={start}>
            {conOficios ? 'Pedir cambio de oficios' : 'Editar'}
          </Button>
        )}
      </div>

      {!editing && conOficios && <OficioChips oficios={oficios} />}

      {!editing && solicitud && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
            <Clock size={16} aria-hidden="true" />
            Cambio en revisión
          </div>
          <p className="text-xs text-amber-800">
            Un administrador tiene que aprobarlo. Hasta entonces seguís con tus oficios actuales.
          </p>
          {agrega.length > 0 && (
            <div className="space-y-1">
              <p className="text-[11px] font-bold uppercase text-gray-500">Agrega</p>
              <CambioChips items={agrega} tipo="agrega" />
            </div>
          )}
          {quita.length > 0 && (
            <div className="space-y-1">
              <p className="text-[11px] font-bold uppercase text-gray-500">Quita</p>
              <CambioChips items={quita} tipo="quita" />
            </div>
          )}
          {solicitud.motivo && (
            <p className="text-xs text-gray-600 italic">"{solicitud.motivo}"</p>
          )}
          <Button
            variant="outline"
            size="sm"
            isLoading={cancelando}
            onClick={handleCancelarSolicitud}
            className="border-red-200 text-red-600 hover:bg-red-50"
          >
            Cancelar solicitud
          </Button>
        </div>
      )}

      {!editing && error && <p className="text-xs text-red-600">{error}</p>}

      {editing && (
        <div className="space-y-3">
          {isLoading ? (
            <p className="text-sm text-gray-400">Cargando rubros...</p>
          ) : catsError ? (
            <p className="text-sm text-red-600">{catsError}</p>
          ) : (
            <CategoryMultiSelect categorias={categorias} value={draft} onChange={setDraft} disabled={saving} />
          )}
          {modoSolicitud && (
            <>
              {requiereAprobacion && (
                <p className="text-xs rounded-lg bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2">
                  Ya tenés oficios cargados: el cambio lo tiene que aprobar un administrador. Podés mandarlo
                  como solicitud.
                </p>
              )}
              <textarea
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Motivo (opcional): por ejemplo, la matrícula o la experiencia que tenés"
                maxLength={500}
                disabled={saving}
                className="w-full px-3 py-2 text-sm rounded-xl border border-gray-300 focus:ring-2 focus:ring-teal-600 focus:border-transparent min-h-[70px]"
              />
              <p className="text-xs text-gray-500">
                Lo revisa un administrador. Te avisamos cuando lo apruebe o lo rechace.
              </p>
            </>
          )}
          {error && <p className="text-xs text-red-600">{error}</p>}
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={cancel} disabled={saving}>
              Cancelar
            </Button>
            <Button
              size="sm"
              isLoading={saving}
              onClick={modoSolicitud ? handleEnviarSolicitud : handleGuardarDirecto}
              disabled={isLoading || !!catsError}
            >
              {modoSolicitud ? 'Enviar solicitud' : 'Guardar'}
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}

export function Profile() {
  const { user, logout, updateUser } = useAuthStore();
  const navigate = useNavigate();

  const [profile, setProfile] = useState<Me | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [calificaciones, setCalificaciones] = useState<Calificacion[]>([]);
  const [promedio, setPromedio] = useState<number | null>(null);
  const [totalTrabajos, setTotalTrabajos] = useState(0);

  const isEspecialista = user?.rol === Role.ESPECIALISTA;
  // La foto de perfil la pueden subir ESPECIALISTA y CLIENTE (el ADMIN no).
  const isCliente = user?.rol === Role.CLIENTE;

  // La foto del Navbar sale de user.avatar en el authStore: se mantiene al día con fotoUrl.
  const syncAvatar = (me: Me) => {
    if (me.fotoUrl !== undefined) updateUser({ avatar: me.fotoUrl ?? undefined });
  };

  // Respuesta de subir o quitar la foto (mismo formato que getMe).
  const applyMe = (me: Me) => {
    setProfile((prev) => (prev ? { ...prev, fotoUrl: me.fotoUrl } : me));
    syncAvatar(me);
  };

  useEffect(() => {
    getMe()
      .then((me) => {
        setProfile(me);
        syncAvatar(me);
      })
      .catch((err: Error) => setLoadError(err.message || 'Error al cargar el perfil'))
      .finally(() => setIsLoading(false));
  }, []);

  // El admin aprobó o rechazó oficios o el plan, o revisó los documentos: se
  // relee el perfil (oficios, solicitud pendiente, plan y cupo, docVerificado)
  // sin recargar la página.
  useAlLlegarNotificacion(NOTIS_PERFIL, () => {
    getMe()
      .then((me) => setProfile(me))
      .catch((err) => console.error('[Profile] getMe:', err));
  });

  useEffect(() => {
    if (!isEspecialista || !user?.id) return;
    getPerfilEspecialista(user.id)
      .then((perfil) => {
        setCalificaciones(perfil.calificaciones);
        setPromedio(perfil.promedioPuntuacion);
        setTotalTrabajos(perfil.totalTrabajosFinalizados);
      })
      .catch(() => {});
  }, [isEspecialista, user?.id]);

  const save = async (field: string, value: string) => {
    await updateMe({ [field]: value });
    setProfile((prev) => prev ? { ...prev, [field]: value } : prev);
  };

  // El Navbar y el encabezado leen nombre y apellido del authStore.
  const saveNombre = async (nombre: string, apellido: string) => {
    const res = await updateMe({ nombre, apellido });
    setProfile((prev) => (prev ? { ...prev, nombre: res.nombre, apellido: res.apellido } : prev));
    updateUser({ nombre: res.nombre, apellido: res.apellido });
  };

  // categoriaIds reemplaza la lista entera; la respuesta trae los oficios ordenados.
  const saveOficios = async (categoriaIds: string[]) => {
    const res = await updateMe({ categoriaIds });
    setProfile((prev) => prev ? { ...prev, oficios: res.oficios ?? [] } : prev);
  };

  // Oficios y solicitud al día (después de un 409 al pedir o cancelar un cambio).
  const recargarOficios = () => {
    getMe()
      .then((me) =>
        setProfile((prev) =>
          prev ? { ...prev, oficios: me.oficios ?? [], solicitudOficios: me.solicitudOficios ?? null } : me,
        ),
      )
      .catch((err) => console.error('[Profile] getMe:', err));
  };

  // Plan, cupo y solicitud de Premium al día (después de un 409 al pedirla o cancelarla).
  const recargarPlan = () => {
    getMe()
      .then((me) =>
        setProfile((prev) =>
          prev ? { ...prev, plan: me.plan, cupo: me.cupo, solicitudPlan: me.solicitudPlan ?? null } : me,
        ),
      )
      .catch((err) => console.error('[Profile] getMe:', err));
  };

  if (!user) return null;

  const handleLogout = () => { logout(); navigate('/login'); };

  return (
    <div className="space-y-6 pt-4 pb-20">
      <h1 className="text-2xl font-bold">Perfil</h1>

      {/* Avatar + nombre */}
      <section className="flex flex-col items-center space-y-4">
        {(isEspecialista || isCliente) && profile ? (
          <AvatarUpload
            nombre={user.nombre}
            apellido={user.apellido}
            fotoUrl={profile.fotoUrl}
            onChange={applyMe}
          />
        ) : (
          <div className="relative">
            <Avatar
              nombre={user.nombre}
              apellido={user.apellido}
              src={user.avatar}
              size="lg"
              className="border-4 border-white shadow-md"
            />
            {user.verificado && (
              <div className="absolute -bottom-1 -right-1 bg-green-500 text-white p-1 rounded-full border-2 border-white">
                <ShieldCheck size={16} />
              </div>
            )}
          </div>
        )}
        <div className="text-center">
          <h2 className="text-xl font-bold">{user.nombre} {user.apellido}</h2>
          <p className="text-gray-500 text-sm">{user.email}</p>
          {isEspecialista && profile?.docVerificado && (
            <div className="mt-2"><DocVerificadoBadge /></div>
          )}
        </div>
      </section>

      {isLoading && (
        <div className="flex justify-center py-6">
          <div className="w-8 h-8 border-4 border-teal-700 border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {loadError && (
        <div className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700 border border-red-200">
          {loadError}
        </div>
      )}

      {profile && (
        <>
          {/* Datos personales */}
          <section className="space-y-2">
            <h3 className="font-bold text-gray-400 text-xs uppercase tracking-widest ml-1">
              Datos personales
            </h3>
            <NombreCard nombre={profile.nombre ?? ''} apellido={profile.apellido ?? ''} onSave={saveNombre} />
            <FieldCard
              icon={<Phone size={20} />}
              label="Teléfono"
              value={profile.telefono ?? ''}
              onSave={(v) => save('telefono', v)}
              placeholder="Ej: +54 11 1234-5678"
            />
            <FieldCard
              icon={<MapPin size={20} />}
              label="Barrio"
              value={profile.barrio ?? ''}
              onSave={(v) => save('barrio', v)}
              placeholder="Ej: Palermo"
            />
          </section>

          {/* Datos profesionales (solo ESPECIALISTA) */}
          {isEspecialista && (
            <section className="space-y-2">
              <h3 className="font-bold text-gray-400 text-xs uppercase tracking-widest ml-1">
                Datos profesionales
              </h3>
              <OficiosCard
                oficios={profile.oficios ?? []}
                solicitud={profile.solicitudOficios ?? null}
                onSave={saveOficios}
                onSolicitudChange={(s) => setProfile((prev) => (prev ? { ...prev, solicitudOficios: s } : prev))}
                onRecargar={recargarOficios}
              />
              <FieldCard
                icon={<Wrench size={20} />}
                label="Experiencia"
                value={profile.experiencia ?? ''}
                onSave={(v) => save('experiencia', v)}
                placeholder="Ej: 5 años en instalaciones domiciliarias"
              />
              <FieldCard
                icon={<FileText size={20} />}
                label="Descripción"
                value={profile.descripcion ?? ''}
                onSave={(v) => save('descripcion', v)}
                textarea
                placeholder="Contá brevemente tu perfil profesional..."
              />
            </section>
          )}

          {/* Plan (solo ESPECIALISTA) */}
          {isEspecialista && profile.plan && (
            <section className="space-y-2">
              <h3 className="font-bold text-gray-400 text-xs uppercase tracking-widest ml-1">Plan</h3>
              <CupoPropuestas plan={profile.plan} cupo={profile.cupo} />
              <PedirPremium
                plan={profile.plan}
                solicitud={profile.solicitudPlan ?? null}
                onSolicitudChange={(s) => setProfile((prev) => (prev ? { ...prev, solicitudPlan: s } : prev))}
                onRecargar={recargarPlan}
              />
            </section>
          )}

          {/* Documentación de verificación (solo ESPECIALISTA) */}
          {isEspecialista && <VerificacionSection />}

          {/* Calificaciones recibidas (solo ESPECIALISTA) */}
          {isEspecialista && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-gray-400 text-xs uppercase tracking-widest ml-1">
                  Mis calificaciones
                </h3>
                <div className="flex items-center gap-2 text-sm text-gray-500">
                  <span className="font-semibold text-gray-700">{totalTrabajos}</span>
                  <span>trabajos</span>
                  {promedio !== null && (
                    <>
                      <span className="text-gray-300">·</span>
                      <StarDisplay value={promedio} />
                      <span className="font-semibold text-gray-700">{promedio.toFixed(1)}</span>
                    </>
                  )}
                </div>
              </div>
              {calificaciones.length > 0 ? (
                <div className="space-y-2">
                  {calificaciones.map((c, i) => (
                    <div
                      key={i}
                      className="bg-white rounded-2xl border border-gray-100 p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <StarDisplay value={c.puntuacion} />
                        <span className="text-xs text-gray-400">{formatDate(c.creadoEn)}</span>
                      </div>
                      <p className="text-sm text-gray-700 italic">"{c.comentario}"</p>
                      <p className="text-xs text-gray-500 font-medium">
                        — {c.cliente.nombre} {c.cliente.apellido}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-gray-100 px-4 py-8 text-center">
                  <p className="text-sm text-gray-400">Aún no tenés calificaciones.</p>
                </div>
              )}
            </section>
          )}
        </>
      )}

      {/* Ajustes */}
      <section className="space-y-3">
        <h3 className="font-bold text-gray-400 text-xs uppercase tracking-widest ml-1">Ajustes</h3>
        <Card className="divide-y divide-gray-100 p-0">
          <MenuItem icon={<Settings size={20} />} label="Configuración de cuenta" />
          <MenuItem
            icon={<LogOut size={20} className="text-red-500" />}
            label="Cerrar sesión"
            onClick={handleLogout}
            color="text-red-500"
          />
        </Card>
      </section>

      <div className="text-center text-gray-400 text-[10px] mt-8">
        Mi Chamba v0.1.0 (MVP)
      </div>
    </div>
  );
}

function MenuItem({
  icon, label, onClick, color,
}: {
  icon: React.ReactNode;
  label: string;
  onClick?: () => void;
  color?: string;
}) {
  return (
    <button
      onClick={onClick}
      className="flex items-center justify-between w-full p-4 hover:bg-gray-50 transition-colors"
    >
      <div className="flex items-center space-x-3">
        <div className="text-gray-400">{icon}</div>
        <span className={`font-medium ${color || 'text-gray-700'}`}>{label}</span>
      </div>
      <ChevronRight size={18} className="text-gray-300" />
    </button>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, Mail, MapPin, Phone, ShieldCheck, Star } from 'lucide-react';
import {
  getFichaUsuario,
  isApiError,
  setUsuarioActivo,
  updatePlanUsuario,
  type FichaUsuario,
  type PedidoFicha,
  type PlanEspecialista,
  type ResenaFicha,
} from '@/lib/api';
import { AccionesUsuario, AvisoModal, nombreCompleto } from '@/components/admin/AccionesUsuario';
import { ConfirmModal } from '@/components/ui/Modal';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { BadgePlus, PlusCancelado } from '@/components/ui/BadgePlus';
import { DesenlaceBadge, StarDisplay, formatPromedio } from '@/components/ui/Resenas';
import { textoCupo } from '@/components/ui/CupoPropuestas';
import { ESTADO_CLASES, ESTADO_LABEL, TIPO_LABEL } from '@/components/ui/VerificacionSection';
import { OcultaBadge } from '@/pages/AdminResenas';
import { useAuthStore } from '@/store/authStore';
import { OrderStatus } from '@/types';
import { cn, formatDate, formatDateTime, formatFechaAR, tiempoRelativo } from '@/utils';

const ROL_LABEL: Record<string, { label: string; className: string }> = {
  CLIENTE: { label: 'Cliente', className: 'bg-rol-cliente-suave text-rol-cliente' },
  ESPECIALISTA: { label: 'Especialista', className: 'bg-rol-especialista-suave text-rol-especialista' },
  ADMIN: { label: 'Admin', className: 'bg-rol-admin-suave text-rol-admin' },
};

const PLAN_LABEL: Record<PlanEspecialista, string> = { GRATUITO: 'Gratuito', PREMIUM: 'Plus' };

function estadoPedido(p: PedidoFicha) {
  if (p.estado === OrderStatus.CANCELADO) {
    return p.canceladoPor === 'ADMIN'
      ? { label: 'Dado de baja', className: 'bg-alerta-tenue text-alerta-texto' }
      : { label: 'Cancelado', className: 'bg-error-tenue text-error-fuerte' };
  }
  const m: Record<string, { label: string; className: string }> = {
    ABIERTO: { label: 'Abierto', className: 'bg-estado-abierto-suave text-estado-abierto' },
    EN_PROGRESO: { label: 'En progreso', className: 'bg-estado-en-curso-suave text-estado-en-curso' },
    FINALIZADO: { label: 'Finalizado', className: 'bg-superficie-hundida text-texto-cuerpo' },
  };
  return m[p.estado] ?? { label: p.estado, className: 'bg-superficie-hundida text-texto-medio' };
}

const PROPUESTAS_ORDEN = [
  { id: 'PENDIENTE', label: 'Pendientes' },
  { id: 'ACEPTADA', label: 'Aceptadas' },
  { id: 'RECHAZADA', label: 'Rechazadas' },
  { id: 'RETIRADA', label: 'Retiradas' },
  { id: 'CANCELADA', label: 'Canceladas' },
] as const;

// Ficha de un usuario para el admin: datos, y según el rol, pedidos y reseñas
// (cliente) u oficios, documentos, plan, cupo, reputación, reseñas y propuestas
// (especialista). Las acciones son las mismas de la lista de usuarios.
export function AdminUsuario() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const miId = useAuthStore((s) => s.user?.id);
  const [ficha, setFicha] = useState<FichaUsuario | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [noExiste, setNoExiste] = useState(false);
  const [actionError, setActionError] = useState('');
  const [okMessage, setOkMessage] = useState('');
  const [confirmActivo, setConfirmActivo] = useState<boolean | null>(null);
  const [savingActivo, setSavingActivo] = useState(false);
  const [avisoOpen, setAvisoOpen] = useState(false);

  const cargar = useCallback(() => {
    if (!id) return;
    setError('');
    getFichaUsuario(id)
      .then(setFicha)
      .catch((err) => {
        if (isApiError(err) && err.status === 404) setNoExiste(true);
        else setError((err as Error).message || 'No se pudo cargar la ficha');
      })
      .finally(() => setIsLoading(false));
  }, [id]);

  useEffect(() => {
    setIsLoading(true);
    setFicha(null);
    setNoExiste(false);
    cargar();
  }, [cargar]);

  const handleCambiarActivo = async () => {
    if (!ficha || confirmActivo === null) return;
    setActionError('');
    setSavingActivo(true);
    try {
      const res = await setUsuarioActivo(ficha.id, confirmActivo);
      setFicha((prev) => (prev ? { ...prev, activo: res.activo } : prev));
    } catch (err) {
      setActionError((err as Error).message || 'No se pudo cambiar el estado de la cuenta');
      cargar();
    } finally {
      setConfirmActivo(null);
      setSavingActivo(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <div className="w-8 h-8 border-4 border-primario border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (noExiste || error || !ficha) {
    return (
      <div className="py-20 text-center space-y-4">
        <p className={noExiste ? 'text-texto-medio font-medium' : 'text-error-texto font-medium'}>
          {noExiste ? 'Ese usuario no existe.' : error || 'No se pudo cargar la ficha'}
        </p>
        <Button variant="outline" onClick={() => navigate('/admin')}>
          Volver a usuarios
        </Button>
      </div>
    );
  }

  const u = ficha;
  const rol = ROL_LABEL[u.rol] ?? { label: u.rol, className: 'bg-superficie-hundida text-texto-medio' };
  const esPropia = u.id === miId;
  const protegido = u.rol === 'ADMIN' || esPropia;
  const sinActividad = new Date(u.ultimaActividad).getTime() === new Date(u.createdAt).getTime();
  // Plus cancelado y vigente: de los campos planos o, si faltan, del objeto premium.
  const plusCancelado = u.premiumCancelado ?? u.premium?.cancelado ?? false;
  const plusHasta = u.premiumHasta ?? u.premium?.premiumHasta ?? null;

  return (
    <div className="space-y-5 pt-4 pb-20" data-testid="ficha-usuario" data-rol={u.rol}>
      <Link to="/admin" className="inline-flex items-center gap-1 text-sm font-medium text-texto-secundario hover:text-texto-oscuro">
        <ChevronLeft size={18} aria-hidden="true" />
        Usuarios
      </Link>

      {/* ── Datos ── */}
      <section className="bg-superficie rounded-2xl border border-borde-suave p-4 sm:p-5 space-y-4">
        <div className="flex items-start gap-4">
          <Avatar nombre={u.nombre} apellido={u.apellido} src={u.fotoUrl ?? undefined} size="md" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <h1 className="text-xl font-bold break-words">{nombreCompleto(u)}</h1>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={cn('text-[11px] font-bold px-2 py-0.5 rounded-full', rol.className)}>{rol.label}</span>
              {u.plan === 'PREMIUM' && <BadgePlus />}
              {u.plan === 'PREMIUM' && plusCancelado && <PlusCancelado hasta={plusHasta} />}
              {u.plan === 'GRATUITO' && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-superficie-hundida text-texto-medio">
                  {PLAN_LABEL[u.plan]}
                </span>
              )}
              {!u.activo && (
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-superficie-marcada text-texto-cuerpo">
                  Desactivado
                </span>
              )}
              {u.rol === 'ESPECIALISTA' && u.docVerificado && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-verificado-suave text-verificado">
                  <ShieldCheck size={12} aria-hidden="true" />
                  Verificado
                </span>
              )}
            </div>
          </div>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
          <Dato icono={<Mail size={14} />} etiqueta="Email">
            <span className="break-all">{u.email}</span>
          </Dato>
          <Dato icono={<Phone size={14} />} etiqueta="Teléfono">
            {u.telefono || <span className="text-texto-tenue">Sin cargar</span>}
          </Dato>
          <Dato icono={<MapPin size={14} />} etiqueta="Barrio">
            {u.barrio || <span className="text-texto-tenue">Sin cargar</span>}
          </Dato>
          <Dato etiqueta="Registro">{formatDate(u.createdAt)}</Dato>
          <Dato etiqueta="Última actividad">
            <span data-testid="ficha-actividad">
              {sinActividad ? (
                <span className="text-texto-tenue">Sin actividad registrada</span>
              ) : (
                <span title={formatDateTime(u.ultimaActividad)}>{tiempoRelativo(u.ultimaActividad)}</span>
              )}
            </span>
          </Dato>
        </dl>

        <div className="flex flex-wrap items-center gap-x-1 gap-y-1 -ml-2 pt-1 border-t border-borde-suave" data-testid="ficha-acciones">
          <AccionesUsuario
            usuario={u}
            conFicha={false}
            protegido={protegido}
            esPropia={esPropia}
            disabled={savingActivo}
            onCambiarActivo={(activo) => setConfirmActivo(activo)}
            onAviso={() => {
              setActionError('');
              setOkMessage('');
              setAvisoOpen(true);
            }}
          />
          {u.rol === 'ESPECIALISTA' && u.plan && (
            <CambioPlan
              usuarioId={u.id}
              plan={u.plan}
              onCambiado={(plan) => {
                setFicha((prev) => (prev ? { ...prev, plan } : prev));
                // El cupo depende del plan: se relee la ficha.
                cargar();
              }}
              onError={setActionError}
            />
          )}
        </div>
      </section>

      {actionError && (
        <div role="alert" className="rounded-lg bg-error-suave px-4 py-3 text-sm text-error-fuerte border border-error-borde">
          {actionError}
        </div>
      )}
      {okMessage && (
        <div role="status" className="rounded-lg bg-primario-suave px-4 py-3 text-sm text-primario-fuerte border border-primario-borde">
          {okMessage}
        </div>
      )}

      {confirmActivo !== null && (
        <ConfirmModal
          title={confirmActivo ? `¿Reactivar a ${u.nombre}?` : `¿Desactivar a ${u.nombre}?`}
          description={
            confirmActivo
              ? 'Va a poder volver a entrar con su contraseña y todo funciona como antes.'
              : 'No se borra nada: sus pedidos, propuestas, chats y reseñas quedan como están. Se le corta el acceso en el momento (se cierra su sesión y no puede volver a entrar). Lo podés reactivar cuando quieras.'
          }
          confirmLabel={confirmActivo ? 'Reactivar' : 'Desactivar'}
          danger={!confirmActivo}
          isSubmitting={savingActivo}
          onConfirm={handleCambiarActivo}
          onCancel={() => setConfirmActivo(null)}
        />
      )}

      {avisoOpen && (
        <AvisoModal
          usuario={u}
          onClose={() => setAvisoOpen(false)}
          onEnviado={() => {
            setOkMessage(`Le enviamos el aviso a ${nombreCompleto(u)}.`);
            setAvisoOpen(false);
          }}
          onError={(mensaje) => {
            setAvisoOpen(false);
            setActionError(mensaje);
            cargar();
          }}
        />
      )}

      {u.rol === 'CLIENTE' && (
        <>
          <Seccion titulo="Pedidos" cantidad={u.pedidos?.length ?? 0} testId="ficha-pedidos">
            {(u.pedidos ?? []).length === 0 ? (
              <Vacio>No publicó pedidos.</Vacio>
            ) : (
              <ul className="divide-y divide-borde-suave">
                {u.pedidos!.map((p) => {
                  const e = estadoPedido(p);
                  return (
                    <li key={p.id}>
                      <Link
                        to={`/order/${p.id}`}
                        className="flex items-start justify-between gap-3 py-3 hover:bg-superficie-hover -mx-2 px-2 rounded-lg"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-texto break-words">{p.titulo}</p>
                          <p className="text-xs text-texto-secundario">
                            {p.categoria.nombre}
                            {p.tipoTrabajo && p.tipoTrabajo !== p.titulo ? ` · ${p.tipoTrabajo}` : ''} · {formatDate(p.createdAt)} ·{' '}
                            {p.cantidadPropuestas} propuesta{p.cantidadPropuestas !== 1 ? 's' : ''}
                          </p>
                        </div>
                        <span className={cn('flex-shrink-0 text-[10px] font-bold px-2 py-1 rounded-full', e.className)}>
                          {e.label}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Seccion>
          <SeccionResenas ficha={u} autor="especialista" />
        </>
      )}

      {u.rol === 'ESPECIALISTA' && (
        <>
          <Seccion titulo="Perfil" testId="ficha-perfil">
            <div className="space-y-3 text-sm">
              <div>
                <p className="text-xs font-semibold text-texto-secundario mb-1.5">Oficios</p>
                {(u.oficios ?? []).length === 0 ? (
                  <Vacio>Sin oficios.</Vacio>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {u.oficios!.map((o) => (
                      <span key={o.id} className="px-2.5 py-1 rounded-full bg-primario-suave text-primario-fuerte text-xs font-medium">
                        {o.nombre}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              {u.especialidad && <Texto etiqueta="Especialidad">{u.especialidad}</Texto>}
              {u.experiencia && <Texto etiqueta="Experiencia">{u.experiencia}</Texto>}
              {u.descripcion && <Texto etiqueta="Descripción">{u.descripcion}</Texto>}
            </div>
          </Seccion>

          <Seccion titulo="Plan y cupo" testId="ficha-cupo">
            {u.plan && u.cupo ? (
              <p className="text-sm text-texto-cuerpo">{textoCupo(u.plan, u.cupo)}</p>
            ) : (
              <Vacio>Sin datos de cupo.</Vacio>
            )}
            {u.plan === 'PREMIUM' && u.premium && (
              <div className="mt-2 space-y-0.5 text-sm text-texto-cuerpo" data-testid="ficha-plus">
                {u.premium.premiumDesde && <p>Plus desde el {formatFechaAR(u.premium.premiumDesde)}</p>}
                {plusCancelado ? (
                  <p className="font-medium text-alerta-texto">
                    Cancelado{plusHasta ? `: termina el ${formatFechaAR(plusHasta)}` : ''}
                  </p>
                ) : (
                  u.premium.proximaRenovacion && <p>Se renueva el {formatFechaAR(u.premium.proximaRenovacion)}</p>
                )}
              </div>
            )}
          </Seccion>

          <Seccion titulo="Documentos" cantidad={u.documentos?.length ?? 0} testId="ficha-documentos">
            {(u.documentos ?? []).length === 0 ? (
              <Vacio>No subió documentos.</Vacio>
            ) : (
              <ul className="divide-y divide-borde-suave">
                {u.documentos!.map((d) => (
                  <li key={d.id} className="py-2.5 flex items-start justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium text-texto">{TIPO_LABEL[d.tipo] ?? d.tipo}</p>
                      <p className="text-xs text-texto-secundario">
                        Subido el {formatDate(d.createdAt)}
                        {d.revisadoEn ? ` · revisado el ${formatDate(d.revisadoEn)}` : ''}
                      </p>
                      {d.motivoRechazo && <p className="text-xs text-error-fuerte mt-0.5">Motivo: {d.motivoRechazo}</p>}
                    </div>
                    <span
                      className={cn(
                        'flex-shrink-0 text-[10px] font-bold px-2 py-1 rounded-full',
                        ESTADO_CLASES[d.estado] ?? 'bg-superficie-hundida text-texto-medio',
                      )}
                    >
                      {ESTADO_LABEL[d.estado] ?? d.estado}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Seccion>

          <Seccion titulo="Propuestas" testId="ficha-propuestas">
            <div className="flex flex-wrap gap-2">
              {PROPUESTAS_ORDEN.map((e) => (
                <span key={e.id} className="px-3 py-1.5 rounded-xl bg-superficie-suave border border-borde-suave text-sm">
                  <span className="font-bold text-texto">{u.propuestasPorEstado?.[e.id] ?? 0}</span>{' '}
                  <span className="text-texto-secundario">{e.label.toLowerCase()}</span>
                </span>
              ))}
              <span className="px-3 py-1.5 rounded-xl bg-primario-suave border border-primario-tenue text-sm">
                <span className="font-bold text-primario-oscuro">{u.trabajosFinalizados ?? 0}</span>{' '}
                <span className="text-primario-fuerte">trabajos finalizados</span>
              </span>
            </div>
          </Seccion>

          <SeccionResenas ficha={u} autor="cliente" />
        </>
      )}
    </div>
  );
}

// ── Piezas ──

function Seccion({
  titulo,
  cantidad,
  testId,
  children,
}: {
  titulo: string;
  cantidad?: number;
  testId?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="bg-superficie rounded-2xl border border-borde-suave p-4 sm:p-5" data-testid={testId}>
      <h2 className="font-bold text-texto mb-3">
        {titulo}
        {cantidad != null && <span className="ml-1.5 text-sm font-semibold text-texto-tenue">{cantidad}</span>}
      </h2>
      {children}
    </section>
  );
}

function Vacio({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-texto-tenue">{children}</p>;
}

function Dato({ icono, etiqueta, children }: { icono?: React.ReactNode; etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 min-w-0">
      <dt className="flex items-center gap-1.5 text-texto-secundario flex-shrink-0">
        {icono && <span className="text-texto-tenue" aria-hidden="true">{icono}</span>}
        {etiqueta}:
      </dt>
      <dd className="text-texto min-w-0">{children}</dd>
    </div>
  );
}

function Texto({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold text-texto-secundario mb-0.5">{etiqueta}</p>
      <p className="text-texto-cuerpo whitespace-pre-line break-words">{children}</p>
    </div>
  );
}

function SeccionResenas({ ficha, autor }: { ficha: FichaUsuario; autor: 'cliente' | 'especialista' }) {
  const resenas = ficha.resenasRecibidas ?? [];
  const rep = ficha.reputacion;
  const ocultas = resenas.filter((r) => r.oculta).length;
  return (
    <Seccion titulo="Reseñas recibidas" cantidad={resenas.length} testId="ficha-resenas">
      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm mb-3" data-testid="ficha-reputacion">
        <Star size={15} className="text-estrella fill-estrella" aria-hidden="true" />
        {rep && rep.promedio != null && rep.cantidad > 0 ? (
          <>
            <span className="font-semibold text-texto">{formatPromedio(rep.promedio)}</span>
            <span className="text-texto-secundario">
              de 5 · {rep.cantidad} reseña{rep.cantidad !== 1 ? 's' : ''} en el promedio
            </span>
          </>
        ) : (
          <span className="text-texto-secundario">Sin reseñas que cuenten en el promedio</span>
        )}
        {ocultas > 0 && (
          <span className="text-texto-tenue">
            · {ocultas} oculta{ocultas !== 1 ? 's' : ''}
          </span>
        )}
      </p>
      {resenas.length === 0 ? (
        <Vacio>No recibió reseñas.</Vacio>
      ) : (
        <ul className="space-y-3">
          {resenas.map((r) => (
            <FilaResena key={r.id} resena={r} autor={autor} />
          ))}
        </ul>
      )}
    </Seccion>
  );
}

function FilaResena({ resena: r, autor }: { resena: ResenaFicha; autor: 'cliente' | 'especialista' }) {
  const quien = autor === 'cliente' ? r.cliente : r.especialista;
  return (
    <li
      className={cn('rounded-xl border p-3 space-y-1.5', r.oculta ? 'bg-superficie-suave border-borde' : 'border-borde-suave')}
      data-testid="ficha-resena"
      data-oculta={r.oculta ? 'true' : 'false'}
    >
      <div className={cn('space-y-1.5', r.oculta && 'opacity-60')}>
        <div className="flex flex-wrap items-center gap-2">
          <StarDisplay value={r.puntuacion} size={14} />
          <DesenlaceBadge desenlace={r.desenlace} />
          {r.oculta && <OcultaBadge />}
        </div>
        {r.comentario ? (
          <p className="text-sm text-texto-oscuro break-words">"{r.comentario}"</p>
        ) : (
          <p className="text-sm text-texto-tenue italic">Sin comentario</p>
        )}
        <p className="text-xs text-texto-secundario">
          {quien ? `${quien.nombre} ${quien.apellido}`.trim() : 'Alguien'} ·{' '}
          <Link to={`/order/${r.pedido.id}`} className="text-primario underline hover:text-primario-oscuro">
            {r.pedido.titulo}
          </Link>{' '}
          · {formatDate(r.creadoEn)}
        </p>
      </div>
      {r.oculta && (
        <p className="text-xs text-texto-cuerpo" data-testid="ficha-resena-motivo">
          <span className="font-semibold">Oculta</span>
          {r.ocultaEn ? ` el ${formatDate(r.ocultaEn)}` : ''}
          {r.motivoOcultamiento ? `. Motivo: ${r.motivoOcultamiento}` : ''}. No cuenta en el promedio.
        </p>
      )}
    </li>
  );
}

// Pasar a Premium / a Gratuito con confirmación en el lugar, como en la lista.
function CambioPlan({
  usuarioId,
  plan,
  onCambiado,
  onError,
}: {
  usuarioId: string;
  plan: PlanEspecialista;
  onCambiado: (plan: PlanEspecialista) => void;
  onError: (mensaje: string) => void;
}) {
  const [confirmando, setConfirmando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const destino: PlanEspecialista = plan === 'PREMIUM' ? 'GRATUITO' : 'PREMIUM';

  const cambiar = async () => {
    onError('');
    setGuardando(true);
    try {
      const res = await updatePlanUsuario(usuarioId, destino);
      setConfirmando(false);
      onCambiado(res.plan);
    } catch (err) {
      onError((err as Error).message || 'Error al cambiar el plan');
    } finally {
      setGuardando(false);
    }
  };

  if (!confirmando) {
    return (
      <button
        type="button"
        onClick={() => setConfirmando(true)}
        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-primario hover:bg-primario-suave"
      >
        Pasar a {PLAN_LABEL[destino]}
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-2 px-2 py-1.5 text-xs">
      <span className="text-texto-secundario">¿Pasar a {PLAN_LABEL[destino]}?</span>
      <button
        type="button"
        onClick={cambiar}
        disabled={guardando}
        className="font-semibold text-primario hover:text-primario-oscuro disabled:opacity-50"
      >
        {guardando ? 'Guardando...' : 'Sí, cambiar'}
      </button>
      <button
        type="button"
        onClick={() => setConfirmando(false)}
        disabled={guardando}
        className="text-texto-secundario hover:text-texto-cuerpo disabled:opacity-50"
      >
        Cancelar
      </button>
    </span>
  );
}

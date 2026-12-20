import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, ChevronDown, Megaphone, MessageCircle, RotateCcw, UserX, type LucideIcon } from 'lucide-react';
import { useNotificationStore } from '@/store/notificationStore';
import type { Notificacion } from '@/types';
import { cn, tiempoRelativo as timeAgo } from '@/utils';

const MAX_VISIBLE = 20;

// Más de ~3 líneas en el panel: se muestra recortada hasta que se despliega.
const LARGO_RECORTE = 160;

function esLarga(n: Notificacion) {
  return n.contenido.length > LARGO_RECORTE || n.contenido.includes('\n');
}

// Tanda N: llevan ícono en lugar del punto de no leída.
const ICONO_TIPO: Partial<Record<string, LucideIcon>> = {
  PROPUESTA_REVIVIDA: RotateCcw,
  PROPUESTA_DESISTIDA: UserX,
};

// Rutas de App.tsx: /chats/:id, /order/:id, /profile y /admin.
// AVISO_ADMIN no tiene destino: se lee completo en el panel (se despliega).
// PEDIDO_DADO_DE_BAJA, FOTO_QUITADA y RESENA_OCULTADA traen pedidoId y van al pedido. Un tipo desconocido sin
// pedido ni chat queda sin destino, igual que el aviso.
// Las solicitudes de cambio de rubro traen pedidoId y van al pedido; las de
// oficios y las de pasar a Premium no traen nada: la nueva lleva al admin a su
// panel y el resultado (aprobada o rechazada) lleva al especialista a su Perfil
// (oficios y sección Plan).
// MENSAJE_NUEVO trae chatId y va al chat (abrirlo la marca leída en el backend).
// CALIFICACION_RECIBIDA (solo al especialista) va a su perfil público, donde
// están las reseñas, aunque traiga pedidoId. PEDIDO_FINALIZADO y
// PEDIDO_CANCELADO invitan a reseñar "desde el chat": van al chat o al pedido.
// PROPUESTA_DESISTIDA y PROPUESTA_REVIVIDA traen pedidoId y, si hay chat, chatId:
// misma regla, al chat o al pedido.
function targetPath(n: Notificacion): string | null {
  if (n.tipo === 'AVISO_ADMIN') return null;
  if (n.tipo === 'CALIFICACION_RECIBIDA') return `/especialistas/${n.usuarioId}`;
  if (n.chatId) return `/chats/${n.chatId}`;
  if (n.pedidoId) return `/order/${n.pedidoId}`;
  switch (n.tipo) {
    // Revisión de la documentación: el resultado está en el Perfil.
    case 'VERIFICACION_REVISADA':
    case 'SOLICITUD_APROBADA':
    case 'SOLICITUD_RECHAZADA':
      return '/profile';
    case 'SOLICITUD_NUEVA':
    // Tanda K: un especialista canceló o reanudó su Plus. No traen el id del
    // especialista: llevan a Usuarios, donde se ve "cancelado · vence el …".
    case 'PREMIUM_CANCELADO':
    case 'PREMIUM_REANUDADO':
      return '/admin';
    default:
      return null;
  }
}

export function NotificationBell() {
  const items = useNotificationStore((s) => s.items);
  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const markRead = useNotificationStore((s) => s.markRead);
  const markAllRead = useNotificationStore((s) => s.markAllRead);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  // Notificaciones sin destino (AVISO_ADMIN o un tipo desconocido) que se
  // desplegaron para leerlas completas.
  const [expandidas, setExpandidas] = useState<Set<string>>(() => new Set());

  const handleClick = (n: Notificacion) => {
    if (!n.leido) markRead(n.id);
    const path = targetPath(n);
    if (path) {
      setOpen(false);
      navigate(path);
      return;
    }
    // Sin destino: el texto se lee acá. Si es largo, el clic lo despliega o pliega.
    if (esLarga(n)) {
      setExpandidas((prev) => {
        const next = new Set(prev);
        if (next.has(n.id)) next.delete(n.id);
        else next.add(n.id);
        return next;
      });
    }
  };

  const visible = items.slice(0, MAX_VISIBLE);
  const badge = unreadCount > 9 ? '9+' : String(unreadCount);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative p-2 text-texto-secundario hover:text-primario transition-colors"
        // El nombre empieza con el número del badge: el texto visible tiene que estar en el nombre.
        aria-label={unreadCount > 0 ? `${badge} notificaciones sin leer` : 'Notificaciones'}
        aria-expanded={open}
        aria-haspopup="true"
      >
        <Bell size={20} />
        {unreadCount > 0 && (
          <span className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-no-leidos-aviso text-texto-invertido text-[10px] font-bold leading-[18px] text-center">
            {badge}
          </span>
        )}
      </button>

      {open && (
        // Mobile: panel de ancho completo bajo el navbar (h-16). Desktop: dropdown.
        // Queda dentro del <nav> (z-50), por debajo de los modales (z-[100]).
        <div
          className={cn(
            'fixed left-0 right-0 top-16 bg-superficie border-b border-borde shadow-lg',
            'md:absolute md:left-auto md:right-0 md:top-full md:mt-2 md:w-96 md:rounded-xl md:border',
          )}
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-borde-suave">
            <span className="font-semibold text-texto">Notificaciones</span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAllRead()}
                className="text-sm font-medium text-primario hover:text-primario-fuerte"
              >
                Marcar todas como leídas
              </button>
            )}
          </div>

          {visible.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-texto-secundario">No tenés notificaciones</p>
          ) : (
            <ul className="max-h-[60vh] overflow-y-auto divide-y divide-borde-suave">
              {visible.map((n) => {
                const sinDestino = targetPath(n) === null;
                const larga = sinDestino && esLarga(n);
                const expandida = expandidas.has(n.id);
                const esAviso = n.tipo === 'AVISO_ADMIN';
                const IconoTipo = ICONO_TIPO[n.tipo];
                return (
                <li key={n.id} data-tipo={n.tipo}>
                  <button
                    type="button"
                    onClick={() => handleClick(n)}
                    aria-expanded={larga ? expandida : undefined}
                    className={cn(
                      'w-full text-left px-4 py-3 flex gap-3 transition-colors',
                      n.leido ? 'bg-superficie hover:bg-superficie-hover' : 'bg-primario-suave hover:bg-primario-tenue',
                    )}
                  >
                    {n.tipo === 'MENSAJE_NUEVO' ? (
                      // Mensaje de chat: ícono en lugar del punto (relleno si no está leída).
                      <MessageCircle
                        size={16}
                        className={cn('mt-0.5 flex-shrink-0', n.leido ? 'text-icono' : 'text-primario-medio fill-primario-tenue')}
                        aria-hidden="true"
                      />
                    ) : IconoTipo ? (
                      <IconoTipo
                        size={16}
                        className={cn('mt-0.5 flex-shrink-0', n.leido ? 'text-icono' : 'text-primario-medio')}
                        aria-hidden="true"
                      />
                    ) : (
                      <span
                        className={cn(
                          'mt-1.5 w-2 h-2 rounded-full flex-shrink-0',
                          n.leido ? 'bg-transparent' : 'bg-primario-medio',
                        )}
                        aria-hidden="true"
                      />
                    )}
                    <span className="flex-1 min-w-0">
                      {esAviso && (
                        <span className="flex items-center gap-1 text-[11px] font-bold text-alerta mb-0.5">
                          <Megaphone size={12} aria-hidden="true" />
                          Aviso del equipo de Mi&nbsp;Chamba
                        </span>
                      )}
                      <span
                        className={cn(
                          'block text-sm break-words whitespace-pre-line',
                          n.leido ? 'text-texto-medio' : 'text-texto font-medium',
                          larga && !expandida && 'line-clamp-3',
                        )}
                      >
                        {n.contenido}
                      </span>
                      <span className="flex items-center gap-2 text-xs text-texto-tenue mt-0.5">
                        {timeAgo(n.createdAt)}
                        {larga && (
                          <span className="inline-flex items-center gap-0.5 font-semibold text-primario">
                            {expandida ? 'Ver menos' : 'Ver completo'}
                            <ChevronDown size={12} className={cn('transition-transform', expandida && 'rotate-180')} aria-hidden="true" />
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

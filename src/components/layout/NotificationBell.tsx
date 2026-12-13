import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, ChevronDown, Megaphone, MessageCircle } from 'lucide-react';
import { useNotificationStore } from '@/store/notificationStore';
import type { Notificacion } from '@/types';
import { cn } from '@/utils';

const MAX_VISIBLE = 20;

const rtf = new Intl.RelativeTimeFormat('es-AR', { numeric: 'auto' });

function timeAgo(date: string): string {
  const seconds = Math.round((new Date(date).getTime() - Date.now()) / 1000);
  const abs = Math.abs(seconds);
  if (abs < 60) return 'recién';
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), 'hour');
  if (abs < 86400 * 30) return rtf.format(Math.round(seconds / 86400), 'day');
  if (abs < 86400 * 365) return rtf.format(Math.round(seconds / (86400 * 30)), 'month');
  return rtf.format(Math.round(seconds / (86400 * 365)), 'year');
}

// Más de ~3 líneas en el panel: se muestra recortada hasta que se despliega.
const LARGO_RECORTE = 160;

function esLarga(n: Notificacion) {
  return n.contenido.length > LARGO_RECORTE || n.contenido.includes('\n');
}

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
        className="relative p-2 text-gray-500 hover:text-teal-700 transition-colors"
        aria-label={unreadCount > 0 ? `Notificaciones (${unreadCount} sin leer)` : 'Notificaciones'}
        aria-expanded={open}
        aria-haspopup="true"
      >
        <Bell size={20} />
        {unreadCount > 0 && (
          <span className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold leading-[18px] text-center">
            {badge}
          </span>
        )}
      </button>

      {open && (
        // Mobile: panel de ancho completo bajo el navbar (h-16). Desktop: dropdown.
        // Queda dentro del <nav> (z-50), por debajo de los modales (z-[100]).
        <div
          className={cn(
            'fixed left-0 right-0 top-16 bg-white border-b border-gray-200 shadow-lg',
            'md:absolute md:left-auto md:right-0 md:top-full md:mt-2 md:w-96 md:rounded-xl md:border',
          )}
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
            <span className="font-semibold text-gray-900">Notificaciones</span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAllRead()}
                className="text-sm font-medium text-teal-700 hover:text-teal-800"
              >
                Marcar todas como leídas
              </button>
            )}
          </div>

          {visible.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-gray-500">No tenés notificaciones</p>
          ) : (
            <ul className="max-h-[60vh] overflow-y-auto divide-y divide-gray-100">
              {visible.map((n) => {
                const sinDestino = targetPath(n) === null;
                const larga = sinDestino && esLarga(n);
                const expandida = expandidas.has(n.id);
                const esAviso = n.tipo === 'AVISO_ADMIN';
                return (
                <li key={n.id} data-tipo={n.tipo}>
                  <button
                    type="button"
                    onClick={() => handleClick(n)}
                    aria-expanded={larga ? expandida : undefined}
                    className={cn(
                      'w-full text-left px-4 py-3 flex gap-3 transition-colors',
                      n.leido ? 'bg-white hover:bg-gray-50' : 'bg-teal-50 hover:bg-teal-100',
                    )}
                  >
                    {n.tipo === 'MENSAJE_NUEVO' ? (
                      // Mensaje de chat: ícono en lugar del punto (relleno si no está leída).
                      <MessageCircle
                        size={16}
                        className={cn('mt-0.5 flex-shrink-0', n.leido ? 'text-gray-400' : 'text-teal-600 fill-teal-100')}
                        aria-hidden="true"
                      />
                    ) : (
                      <span
                        className={cn(
                          'mt-1.5 w-2 h-2 rounded-full flex-shrink-0',
                          n.leido ? 'bg-transparent' : 'bg-teal-600',
                        )}
                        aria-hidden="true"
                      />
                    )}
                    <span className="flex-1 min-w-0">
                      {esAviso && (
                        <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-amber-700 mb-0.5">
                          <Megaphone size={12} aria-hidden="true" />
                          Aviso del equipo de Mi Chamba
                        </span>
                      )}
                      <span
                        className={cn(
                          'block text-sm break-words whitespace-pre-line',
                          n.leido ? 'text-gray-600' : 'text-gray-900 font-medium',
                          larga && !expandida && 'line-clamp-3',
                        )}
                      >
                        {n.contenido}
                      </span>
                      <span className="flex items-center gap-2 text-xs text-gray-400 mt-0.5">
                        {timeAgo(n.createdAt)}
                        {larga && (
                          <span className="inline-flex items-center gap-0.5 font-semibold text-teal-700">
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

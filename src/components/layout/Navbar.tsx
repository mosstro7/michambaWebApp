import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { Avatar } from '@/components/ui/Avatar';
import { ConfirmModal } from '@/components/ui/Modal';
import { NotificationBell } from './NotificationBell';
import { NoLeidosBadge } from '@/components/ui/NoLeidos';
import { useChatStore, totalNoLeidos } from '@/store/chatStore';
import { Role } from '@/types';
import { cn } from '@/utils';
import { itemActivo } from '@/lib/navegacion';

// chats: el link lleva el total de mensajes sin leer.
const NAV_LINKS: Record<Role, { to: string; label: string; chats?: boolean }[]> = {
  [Role.CLIENTE]: [
    { to: '/', label: 'Mis Pedidos' },
    { to: '/contact', label: 'Área de contacto', chats: true },
    { to: '/profile', label: 'Perfil' },
  ],
  [Role.ESPECIALISTA]: [
    { to: '/', label: 'Feed' },
    { to: '/my-jobs', label: 'Mis Trabajos', chats: true },
    { to: '/profile', label: 'Perfil' },
  ],
  [Role.ADMIN]: [
    { to: '/admin', label: 'Usuarios' },
    { to: '/admin/pedidos', label: 'Pedidos' },
    { to: '/admin/actividad', label: 'Actividad' },
    { to: '/admin/reports', label: 'Reportes' },
    { to: '/profile', label: 'Perfil' },
  ],
};

export function Navbar() {
  const { user, logout, isAuthenticated } = useAuthStore();
  const links = user?.rol ? NAV_LINKS[user.rol] : [];
  const noLeidos = useChatStore((s) => totalNoLeidos(s.chats));
  const { pathname } = useLocation();
  const [confirmarSalida, setConfirmarSalida] = useState(false);

  return (
    <nav aria-label="Barra superior" className="sticky top-0 z-50 bg-superficie border-b border-borde h-16 shadow-sm">
      {/* Mismo ancho que el contenedor de Layout (en mobile, ancho completo). Para el
          admin va por rol y no por ruta: así no salta al pasar a Perfil. */}
      <div
        className={cn(
          'w-full h-full mx-auto px-4 flex items-center justify-between md:max-w-2xl',
          user?.rol === Role.ADMIN ? 'lg:max-w-[1200px]' : 'lg:max-w-4xl',
        )}
      >
        {/* Left: logo + nav links */}
        <div className="flex items-center gap-1">
          <Link to="/" className="flex items-center space-x-2 flex-shrink-0 mr-3">
            <div className="w-8 h-8 bg-boton rounded-lg flex items-center justify-center">
              <span className="text-texto-invertido font-bold">M</span>
            </div>
            <span className="font-bold text-xl tracking-tight whitespace-nowrap">Mi Chamba</span>
          </Link>

          {/* Mayúsculas solo acá: 13 px, 600, .16em. Activo: 700 con subrayado de 2 px. */}
          {isAuthenticated && links.map((link) => {
            const activo = itemActivo(user?.rol, link.to, pathname);
            return (
              <Link
                key={link.to}
                to={link.to}
                aria-current={activo ? 'page' : undefined}
                className={cn(
                  'hidden md:flex items-center gap-1.5 px-2 lg:px-3 h-16 border-b-2 text-[13px] uppercase tracking-[0.16em] transition-colors',
                  activo
                    ? 'font-bold text-texto border-primario'
                    : 'font-semibold text-texto-medio border-transparent hover:text-texto',
                )}
              >
                {link.label}
                {link.chats && <NoLeidosBadge count={noLeidos} />}
              </Link>
            );
          })}
        </div>

        {/* Right: user info + logout */}
        {isAuthenticated ? (
          <div className="flex items-center space-x-3 flex-shrink-0">
            <NotificationBell />
            <Link
              to="/profile"
              className="flex items-center space-x-2 text-texto-cuerpo hover:text-boton transition-colors"
            >
              <Avatar nombre={user?.nombre || ''} apellido={user?.apellido} src={user?.avatar} size="sm" />
              {/* Entre md y lg no entra junto a los 5 links del admin. */}
            <span className="hidden lg:block font-medium text-sm">{user?.nombre}</span>
            </Link>
            <button
              onClick={() => setConfirmarSalida(true)}
              className="p-2 text-icono-secundario hover:text-error transition-colors"
              title="Cerrar Sesión"
            >
              <LogOut size={20} />
            </button>
          </div>
        ) : (
          <Link
            to="/login"
            className="px-4 py-2 bg-boton text-texto-invertido rounded-lg font-semibold hover:bg-boton-hover transition-colors"
          >
            Ingresar
          </Link>
        )}
      </div>
      {confirmarSalida && (
        <ConfirmModal
          title="¿Cerrar sesión?"
          confirmLabel="Cerrar sesión"
          cancelLabel="Cancelar"
          onConfirm={() => { setConfirmarSalida(false); logout(); }}
          onCancel={() => setConfirmarSalida(false)}
        />
      )}
    </nav>
  );
}

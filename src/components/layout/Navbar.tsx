import { Link, NavLink } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { Avatar } from '@/components/ui/Avatar';
import { NotificationBell } from './NotificationBell';
import { NoLeidosBadge } from '@/components/ui/NoLeidos';
import { useChatStore, totalNoLeidos } from '@/store/chatStore';
import { Role } from '@/types';
import { cn } from '@/utils';

// chats: el link lleva el total de mensajes sin leer.
const NAV_LINKS: Record<Role, { to: string; label: string; end?: boolean; chats?: boolean }[]> = {
  [Role.CLIENTE]: [
    { to: '/', label: 'Mis Pedidos', end: true },
    { to: '/contact', label: 'Área de contacto', chats: true },
    { to: '/profile', label: 'Perfil' },
  ],
  [Role.ESPECIALISTA]: [
    { to: '/', label: 'Feed', end: true },
    { to: '/my-jobs', label: 'Mis Trabajos', chats: true },
    { to: '/profile', label: 'Perfil' },
  ],
  [Role.ADMIN]: [
    { to: '/admin', label: 'Usuarios', end: true },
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

  return (
    <nav className="sticky top-0 z-50 bg-superficie border-b border-borde h-16 shadow-sm">
      {/* Mismo ancho que el contenedor de Layout (en mobile, ancho completo) */}
      <div className="w-full h-full mx-auto px-4 flex items-center justify-between md:max-w-2xl lg:max-w-4xl">
        {/* Left: logo + nav links */}
        <div className="flex items-center gap-1">
          <Link to="/" className="flex items-center space-x-2 flex-shrink-0 mr-3">
            <div className="w-8 h-8 bg-boton rounded-lg flex items-center justify-center">
              <span className="text-texto-invertido font-bold">M</span>
            </div>
            <span className="font-bold text-xl tracking-tight">Mi Chamba</span>
          </Link>

          {isAuthenticated && links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) =>
                cn(
                  'hidden md:flex items-center gap-1.5 px-2 lg:px-3 py-1.5 rounded-lg text-sm font-medium transition-colors',
                  isActive
                    ? 'font-bold text-primario bg-primario-suave'
                    : 'text-texto-medio hover:text-texto hover:bg-superficie-hover',
                )
              }
            >
              {link.label}
              {link.chats && <NoLeidosBadge count={noLeidos} />}
            </NavLink>
          ))}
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
              onClick={logout}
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
    </nav>
  );
}

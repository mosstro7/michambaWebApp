import React from 'react';
import { NavLink } from 'react-router-dom';
import { Home, ListChecks, User, LayoutDashboard, MessageCircle, Briefcase, Flag, Activity, ClipboardList } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useChatStore, totalNoLeidos } from '@/store/chatStore';
import { Role } from '@/types';
import { cn } from '@/utils';

// chats: la pestaña lleva el total de mensajes sin leer (Mis Trabajos / Contacto).
type TabItem = { to: string; icon: React.ComponentType<{ size?: number }>; label: string; end?: boolean; chats?: boolean };

const TAB_CONFIG: Record<Role, TabItem[]> = {
  [Role.CLIENTE]: [
    { to: '/', icon: Home, label: 'Mis Pedidos', end: true },
    { to: '/contact', icon: MessageCircle, label: 'Contacto', chats: true },
    { to: '/profile', icon: User, label: 'Perfil' },
  ],
  [Role.ESPECIALISTA]: [
    { to: '/', icon: ListChecks, label: 'Feed', end: true },
    { to: '/my-jobs', icon: Briefcase, label: 'Mis Trabajos', chats: true },
    { to: '/profile', icon: User, label: 'Perfil' },
  ],
  [Role.ADMIN]: [
    { to: '/admin', icon: LayoutDashboard, label: 'Panel', end: true },
    { to: '/admin/pedidos', icon: ClipboardList, label: 'Pedidos' },
    { to: '/admin/actividad', icon: Activity, label: 'Actividad' },
    { to: '/admin/reports', icon: Flag, label: 'Reportes' },
    { to: '/profile', icon: User, label: 'Perfil' },
  ],
};

export function TabBar() {
  const { user } = useAuthStore();
  const tabs = user?.rol ? (TAB_CONFIG[user.rol] ?? []) : [];
  const noLeidos = useChatStore((s) => totalNoLeidos(s.chats));

  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 bg-superficie border-t border-borde md:hidden flex items-center justify-around h-20 px-2 pb-safe">
      {tabs.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end={tab.end}
          className={({ isActive }) =>
            cn(
              'flex flex-col items-center justify-center w-full h-full space-y-1 transition-colors',
              isActive ? 'text-primario font-bold' : 'text-texto-tenue',
            )
          }
        >
          <span className="relative">
            <tab.icon size={22} />
            {tab.chats && noLeidos > 0 && (
              <span
                className="absolute -top-2 -right-3 min-w-[18px] h-[18px] px-1 rounded-full bg-no-leidos text-texto-invertido text-[10px] font-bold leading-[18px] text-center ring-2 ring-borde-superficie tabular-nums"
                data-testid="tab-no-leidos"
              >
                {noLeidos > 99 ? '99+' : noLeidos}
              </span>
            )}
          </span>
          <span className="text-[10px] font-medium">
            {tab.label}
            {tab.chats && noLeidos > 0 && <span className="sr-only">{` (${noLeidos} sin leer)`}</span>}
          </span>
        </NavLink>
      ))}
    </div>
  );
}

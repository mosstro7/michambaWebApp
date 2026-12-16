import { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { cn } from '@/utils';
import { Navbar } from './Navbar';
import { TabBar } from './TabBar';
import { useAuthStore } from '@/store/authStore';
import { useNotificationsSocket } from '@/hooks/useNotificationsSocket';

interface LayoutProps {
  children: ReactNode;
  showNavigation?: boolean;
}

export function Layout({ children, showNavigation = true }: LayoutProps) {
  const { isAuthenticated } = useAuthStore();
  useNotificationsSocket();
  const { pathname } = useLocation();
  const esAdmin = pathname === '/admin' || pathname.startsWith('/admin/');

  return (
    <div className="min-h-screen flex flex-col">
      {showNavigation && <Navbar />}
      
      <main className="flex-1 pb-20 md:pb-0 md:pt-4">
        {/* El admin trabaja con tablas: sus pantallas son más anchas en desktop. */}
        <div className={cn('max-w-md mx-auto w-full px-4 md:max-w-2xl', esAdmin ? 'lg:max-w-[1200px]' : 'lg:max-w-4xl')}>
          {children}
        </div>
      </main>

      {showNavigation && isAuthenticated && <TabBar />}
    </div>
  );
}

import { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/utils';
import { Loader2 } from 'lucide-react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  // aceptar: Aceptar propuesta u oferta y Aprobar del admin (verde, con tilde).
  // chat: Iniciar chat / Abrir chat / Ver conversación.
  // accion: secundarios de acción (Editar pedido, Cambiar rubro), con ícono.
  // rechazar: Rechazar y acciones destructivas en outline.
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'aceptar' | 'chat' | 'accion' | 'rechazar';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  isLoading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

export function Button({
  className,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  leftIcon,
  rightIcon,
  children,
  disabled,
  ...props
}: ButtonProps) {
  const variants = {
    primary: 'bg-boton text-texto-invertido hover:bg-boton-hover shadow-sm disabled:bg-boton-deshabilitado',
    secondary: 'bg-superficie-hundida text-texto hover:bg-superficie-marcada disabled:bg-superficie-suave',
    outline: 'border border-borde bg-superficie text-texto-cuerpo hover:bg-superficie-hover disabled:bg-superficie-suave',
    ghost: 'text-texto-medio hover:bg-superficie-hundida disabled:bg-transparent',
    danger: 'bg-peligro text-texto-invertido hover:bg-peligro-hover shadow-sm disabled:bg-peligro-deshabilitado',
    aceptar: 'bg-aceptar text-texto-invertido hover:bg-aceptar-hover shadow-sm disabled:opacity-50',
    chat: 'border-[1.5px] border-chat-borde bg-chat-suave text-chat-texto hover:bg-superficie-hundida disabled:opacity-50',
    accion: 'border-[1.5px] border-primario bg-superficie text-primario hover:bg-primario-suave disabled:opacity-50',
    rechazar: 'border-[1.5px] border-rechazar-borde bg-superficie text-rechazar hover:bg-error-suave disabled:opacity-50',
  };

  const sizes = {
    sm: 'h-8 px-3 text-xs',
    md: 'h-11 px-6 text-sm font-semibold',
    lg: 'h-14 px-8 text-base font-semibold',
    icon: 'h-10 w-10 p-0',
  };

  return (
    <button
      className={cn(
        'inline-flex items-center justify-center rounded-xl transition-all active:scale-[0.98] disabled:active:scale-100 disabled:cursor-not-allowed outline-none focus-visible:ring-2 focus-visible:ring-boton-vivo',
        variants[variant],
        sizes[size],
        className
      )}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <Loader2 className="w-5 h-5 animate-spin" />
      ) : (
        <>
          {leftIcon && <span className="mr-2">{leftIcon}</span>}
          {children}
          {rightIcon && <span className="ml-2">{rightIcon}</span>}
        </>
      )}
    </button>
  );
}

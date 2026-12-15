import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isApiError, login, MOTIVO_LOGOUT_KEY } from '@/lib/api';

function leerMotivoLogout(): string | null {
  try {
    return sessionStorage.getItem(MOTIVO_LOGOUT_KEY);
  } catch {
    return null;
  }
}
import { Role } from '@/types';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Mail, Lock } from 'lucide-react';

export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [desactivada, setDesactivada] = useState(() => leerMotivoLogout() === 'CUENTA_DESACTIVADA');
  // message del 403 CUENTA_DESACTIVADA al intentar entrar.
  const [rechazoDesactivada, setRechazoDesactivada] = useState('');
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setRechazoDesactivada('');
    // El motivo se borra recién al intentar entrar, no al montar: al cerrar la
    // sesión el login se monta dos veces (la navegación de ProtectedRoute y
    // después la recarga de endSession) y el segundo montaje tiene que leerlo.
    setDesactivada(false);
    try {
      sessionStorage.removeItem(MOTIVO_LOGOUT_KEY);
    } catch {
      // Sin sessionStorage no hay nada que borrar.
    }
    setIsLoading(true);
    try {
      const { user } = await login(email, password);
      navigate(user.rol === Role.ADMIN ? '/admin' : '/');
    } catch (err: any) {
      // 403 con la contraseña correcta: la cuenta está desactivada. Es un
      // rechazo del login, no una sesión vencida: se muestra el message tal cual.
      if (isApiError(err, 'CUENTA_DESACTIVADA')) {
        setRechazoDesactivada(err.message);
        return;
      }
      setError(err.message || 'Email o contraseña incorrectos');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <h2 className="mt-6 text-center text-3xl font-extrabold text-texto">
          Inicia sesión en Mi Chamba
        </h2>
        <p className="mt-2 text-center text-sm text-texto-medio">
          O{' '}
          <button
            onClick={() => navigate('/register')}
            className="font-medium text-primario hover:text-primario-medio"
          >
            crea una cuenta nueva
          </button>
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <Card className="px-4 py-8 sm:px-10">
          <form className="space-y-6" onSubmit={handleSubmit}>
            {desactivada && (
              <div role="alert" className="rounded-lg bg-alerta-suave px-4 py-3 text-sm text-alerta-oscuro border border-alerta-borde">
                <p className="font-semibold">Tu cuenta fue desactivada</p>
                <p>Se cerró tu sesión. Si creés que es un error, comunicate con el equipo de Mi Chamba.</p>
              </div>
            )}
            {rechazoDesactivada && (
              <div role="alert" className="rounded-lg bg-alerta-suave px-4 py-3 text-sm text-alerta-oscuro border border-alerta-borde">
                {rechazoDesactivada}
              </div>
            )}
            {error && (
              <div role="alert" className="rounded-lg bg-error-suave px-4 py-3 text-sm text-error-fuerte border border-error-borde">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="email" className="block text-sm font-medium text-texto-cuerpo">
                Email
              </label>
              <div className="mt-1 relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Mail className="h-5 w-5 text-icono" />
                </div>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="appearance-none block w-full pl-10 px-3 py-2 border border-borde-fuerte rounded-xl shadow-sm placeholder-texto-placeholder focus:outline-none focus:ring-foco-suave focus:border-foco-suave sm:text-sm"
                  placeholder="tu@email.com"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-texto-cuerpo">
                Contraseña
              </label>
              <div className="mt-1 relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Lock className="h-5 w-5 text-icono" />
                </div>
                <input
                  id="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="appearance-none block w-full pl-10 px-3 py-2 border border-borde-fuerte rounded-xl shadow-sm placeholder-texto-placeholder focus:outline-none focus:ring-foco-suave focus:border-foco-suave sm:text-sm"
                  placeholder="••••••••"
                />
              </div>
            </div>

            <Button type="submit" className="w-full" isLoading={isLoading}>
              Ingresar
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}

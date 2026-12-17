import { useEffect, useState } from 'react';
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

// Respaldo por si el 429 llega sin message.
const TEXTO_LIMITE = 'Demasiados intentos fallidos. Probá de nuevo en unos minutos.';

const normalizarEmail = (email: string) => email.trim().toLowerCase();

export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [desactivada, setDesactivada] = useState(() => leerMotivoLogout() === 'CUENTA_DESACTIVADA');
  // message del 403 CUENTA_DESACTIVADA al intentar entrar.
  const [rechazoDesactivada, setRechazoDesactivada] = useState('');
  // 429 por demasiados intentos: el aviso, el email (normalizado) que lo recibió
  // y, si vino reintentarEn, hasta cuándo (en ms) queda deshabilitado el botón.
  // Solo en memoria: recargar lo limpia.
  const [limite, setLimite] = useState<{ texto: string; email: string; hasta: number | null } | null>(null);
  const enEspera = !!limite?.hasta;
  const navigate = useNavigate();

  // Se compara contra el reloj en vez de usar un único setTimeout: con el celular
  // suspendido los timers se frenan y el botón tardaría de más en volver.
  useEffect(() => {
    const hasta = limite?.hasta;
    if (!hasta) return;
    const id = setInterval(() => {
      if (Date.now() >= hasta) setLimite(null);
    }, 500);
    return () => clearInterval(id);
  }, [limite]);

  // El bloqueo es por email + IP: con otro email se puede intentar ya. Si vuelve
  // al bloqueado no se re-bloquea acá, el backend responde 429 de nuevo.
  useEffect(() => {
    if (limite && normalizarEmail(email) !== limite.email) setLimite(null);
  }, [email, limite]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLimite(null);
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
      if (isApiError(err) && err.status === 429) {
        // Se lee del body: sin message, err.message es un "Error 429" genérico.
        const { message, reintentarEn } = err.data ?? {};
        setLimite({
          texto: typeof message === 'string' && message ? message : TEXTO_LIMITE,
          email: normalizarEmail(email),
          hasta: typeof reintentarEn === 'number' && reintentarEn > 0 ? Date.now() + reintentarEn * 1000 : null,
        });
        return;
      }
      setError(err.message || 'Email o contraseña incorrectos');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex flex-col justify-center py-12 px-0 sm:px-6 lg:px-8">
      {/* Madera de fondo (solo landing y login) */}
      <div className="fixed inset-0 -z-10 bg-madera-veta" aria-hidden="true" />
      <div className="vidrio rounded-3xl shadow-sm px-4 pt-6 pb-6 sm:px-8 sm:mx-auto sm:w-full sm:max-w-lg">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <h1 className="mt-2 text-center text-3xl font-semibold text-texto">
          Iniciá sesión en Mi&nbsp;Chamba
        </h1>
        <p className="mt-2 text-center text-sm text-texto-medio">
          O{' '}
          <button
            onClick={() => navigate('/register')}
            className="font-semibold text-primario underline underline-offset-2 hover:text-primario-oscuro"
          >
            creá una cuenta nueva
          </button>
        </p>
        <div className="flex items-center gap-3 mt-5" aria-hidden="true">
          <span className="h-px flex-1 bg-primario/25" />
          <span className="w-1.5 h-1.5 rotate-45 bg-primario/45" />
          <span className="h-px flex-1 bg-primario/25" />
        </div>
      </div>

      <div className="mt-5 sm:mx-auto sm:w-full sm:max-w-md">
        <Card className="px-4 py-8 sm:px-10">
          <form className="space-y-6" onSubmit={handleSubmit}>
            {desactivada && (
              <div role="alert" className="rounded-lg bg-alerta-suave px-4 py-3 text-sm text-alerta-oscuro border border-alerta-borde">
                <p className="font-semibold">Tu cuenta fue desactivada</p>
                <p>Se cerró tu sesión. Si creés que es un error, comunicate con el equipo de Mi&nbsp;Chamba.</p>
              </div>
            )}
            {rechazoDesactivada && (
              <div role="alert" className="rounded-lg bg-alerta-suave px-4 py-3 text-sm text-alerta-oscuro border border-alerta-borde">
                {rechazoDesactivada}
              </div>
            )}
            {limite && (
              <div role="alert" className="rounded-lg bg-alerta-suave px-4 py-3 text-sm text-alerta-oscuro border border-alerta-borde">
                {limite.texto}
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

            <Button type="submit" className="w-full" isLoading={isLoading} disabled={enEspera}>
              {enEspera ? 'Esperá para volver a intentar' : 'Ingresar'}
            </Button>
          </form>
        </Card>
      </div>
      </div>
    </div>
  );
}

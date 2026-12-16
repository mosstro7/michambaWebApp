import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { register, login, reglasPassword, LIMITES_NOMBRE, LIMITES_PASSWORD, isApiError } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Role } from '@/types';
import { Mail, Lock, User as UserIcon, Briefcase, Check, X } from 'lucide-react';

const inputClass =
  'appearance-none block w-full pl-10 px-3 py-2 border border-borde-fuerte rounded-xl shadow-sm placeholder-texto-placeholder focus:outline-none focus:ring-foco-suave focus:border-foco-suave sm:text-sm';

export function Register() {
  const [nombre, setNombre] = useState('');
  const [apellido, setApellido] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [repetir, setRepetir] = useState('');
  const [rol, setRol] = useState<Role>(Role.CLIENTE);
  const [isLoading, setIsLoading] = useState(false);
  const [errores, setErrores] = useState<string[]>([]);
  // Los errores de cada campo se muestran recién después del primer intento.
  const [intentado, setIntentado] = useState(false);
  const navigate = useNavigate();

  const reglas = reglasPassword(password);
  const passwordOk = reglas.every((r) => r.ok);
  const coinciden = repetir === password;
  const nombreOk = nombre.trim().length > 0;
  const apellidoOk = apellido.trim().length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIntentado(true);
    setErrores([]);
    // Repetir contraseña se valida solo acá: no viaja al backend.
    if (!nombreOk || !apellidoOk || !passwordOk || !coinciden) return;
    setIsLoading(true);
    try {
      await register({ nombre, apellido, email, password, rol });
      await login(email.trim(), password);
      navigate('/');
    } catch (err: unknown) {
      if (isApiError(err) && err.messages?.length) setErrores(err.messages);
      else setErrores([err instanceof Error && err.message ? err.message : 'Error al crear la cuenta']);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <h1 className="mt-6 text-center text-3xl font-extrabold text-texto">
          Creá tu cuenta en Mi&nbsp;Chamba
        </h1>
        <p className="mt-2 text-center text-sm text-texto-medio">
          ¿Ya tenés cuenta?{' '}
          <button
            onClick={() => navigate('/login')}
            className="font-medium text-primario hover:text-primario-medio"
          >
            Iniciá sesión
          </button>
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <Card className="px-4 py-8 sm:px-10">
          <form className="space-y-6" onSubmit={handleSubmit} noValidate>
            {errores.length > 0 && (
              <div role="alert" className="rounded-lg bg-error-suave px-4 py-3 text-sm text-error-fuerte border border-error-borde">
                {errores.length === 1 ? (
                  errores[0]
                ) : (
                  <ul className="list-disc pl-4 space-y-0.5">
                    {errores.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="nombre" className="block text-sm font-medium text-texto-cuerpo">
                  Nombre
                </label>
                <div className="mt-1 relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <UserIcon className="h-5 w-5 text-icono" />
                  </div>
                  <input
                    id="nombre"
                    type="text"
                    autoComplete="given-name"
                    required
                    maxLength={LIMITES_NOMBRE.max}
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    aria-invalid={intentado && !nombreOk}
                    className={inputClass}
                    placeholder="Tu nombre"
                  />
                </div>
                {intentado && !nombreOk && <p className="mt-1 text-xs text-error-texto">Ingresá tu nombre</p>}
              </div>

              <div>
                <label htmlFor="apellido" className="block text-sm font-medium text-texto-cuerpo">
                  Apellido
                </label>
                <div className="mt-1 relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <UserIcon className="h-5 w-5 text-icono" />
                  </div>
                  <input
                    id="apellido"
                    type="text"
                    autoComplete="family-name"
                    required
                    maxLength={LIMITES_NOMBRE.max}
                    value={apellido}
                    onChange={(e) => setApellido(e.target.value)}
                    aria-invalid={intentado && !apellidoOk}
                    className={inputClass}
                    placeholder="Tu apellido"
                  />
                </div>
                {intentado && !apellidoOk && <p className="mt-1 text-xs text-error-texto">Ingresá tu apellido</p>}
              </div>
            </div>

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
                  className={inputClass}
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
                  autoComplete="new-password"
                  required
                  maxLength={LIMITES_PASSWORD.max}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-describedby="reglas-password"
                  aria-invalid={intentado && !passwordOk}
                  className={inputClass}
                  placeholder="Mínimo 8, con letras y números"
                />
              </div>
              <ul id="reglas-password" className="mt-2 space-y-0.5 text-xs">
                {reglas.map((r) => {
                  const mal = !r.ok && (intentado || password.length > 0);
                  return (
                    <li
                      key={r.id}
                      className={`flex items-center gap-1.5 ${r.ok ? 'text-primario' : mal ? 'text-error-texto' : 'text-texto-secundario'}`}
                    >
                      {r.ok ? <Check size={14} aria-hidden /> : <X size={14} aria-hidden />}
                      <span>{r.texto}</span>
                      <span className="sr-only">{r.ok ? '(cumplida)' : '(falta)'}</span>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div>
              <label htmlFor="repetir" className="block text-sm font-medium text-texto-cuerpo">
                Repetir contraseña
              </label>
              <div className="mt-1 relative">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Lock className="h-5 w-5 text-icono" />
                </div>
                <input
                  id="repetir"
                  type="password"
                  autoComplete="new-password"
                  required
                  maxLength={LIMITES_PASSWORD.max}
                  value={repetir}
                  onChange={(e) => setRepetir(e.target.value)}
                  aria-invalid={(intentado || repetir.length > 0) && !coinciden}
                  className={inputClass}
                  placeholder="Escribila de nuevo"
                />
              </div>
              {(intentado || repetir.length >= password.length) && repetir.length > 0 && !coinciden && (
                <p className="mt-1 text-xs text-error-texto">Las contraseñas no coinciden</p>
              )}
              {intentado && repetir.length === 0 && (
                <p className="mt-1 text-xs text-error-texto">Repetí la contraseña</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-texto-cuerpo mb-2">
                ¿Cómo vas a usar Mi&nbsp;Chamba?
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setRol(Role.CLIENTE)}
                  className={`flex flex-col items-center justify-center p-4 rounded-xl border-2 transition-all gap-2 ${
                    rol === Role.CLIENTE
                      ? 'border-primario bg-primario-suave text-primario'
                      : 'border-borde bg-superficie text-texto-medio hover:border-borde-fuerte'
                  }`}
                >
                  <UserIcon size={24} />
                  <span className="text-sm font-semibold">Cliente</span>
                  <span className="text-xs text-center leading-tight text-texto-secundario">
                    Busco especialistas
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setRol(Role.ESPECIALISTA)}
                  className={`flex flex-col items-center justify-center p-4 rounded-xl border-2 transition-all gap-2 ${
                    rol === Role.ESPECIALISTA
                      ? 'border-primario bg-primario-suave text-primario'
                      : 'border-borde bg-superficie text-texto-medio hover:border-borde-fuerte'
                  }`}
                >
                  <Briefcase size={24} />
                  <span className="text-sm font-semibold">Especialista</span>
                  <span className="text-xs text-center leading-tight text-texto-secundario">
                    Ofrezco servicios
                  </span>
                </button>
              </div>
            </div>

            <Button type="submit" className="w-full" isLoading={isLoading}>
              Crear cuenta
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}

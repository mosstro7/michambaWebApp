import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, IdCard, Mail, MessageSquare, UserCheck, UserX } from 'lucide-react';
import { enviarAviso, isApiError, LIMITE_AVISO, type UsuarioAdmin } from '@/lib/api';
import { FormModal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Contador } from '@/components/ui/Contador';

// Lo mínimo de un usuario para las acciones del admin (fila de GET /admin/usuarios o ficha).
export type UsuarioAccion = Pick<UsuarioAdmin, 'id' | 'nombre' | 'apellido' | 'email' | 'rol' | 'activo'>;

export function nombreCompleto(u: Pick<UsuarioAccion, 'nombre' | 'apellido'>) {
  return `${u.nombre} ${u.apellido ?? ''}`.trim();
}

// Para comunicaciones largas: el cliente de mail del admin, con el nombre en el asunto.
export function mailtoUsuario(u: UsuarioAccion) {
  const asunto = `Mi Chamba · ${nombreCompleto(u)}`;
  return `mailto:${encodeURIComponent(u.email)}?subject=${encodeURIComponent(asunto)}`;
}

// Aviso del admin: le llega al usuario como notificación (1 a 1000 caracteres).
export function AvisoModal({
  usuario,
  onClose,
  onEnviado,
  onError,
}: {
  usuario: UsuarioAccion;
  onClose: () => void;
  onEnviado: () => void;
  // 409 USUARIO_INACTIVO / 403 / 404: se cierra y la página muestra el mensaje.
  onError: (mensaje: string, inactivo: boolean) => void;
}) {
  const [mensaje, setMensaje] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const largo = mensaje.trim().length;
  const valido = largo >= 1 && largo <= LIMITE_AVISO;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valido) return;
    setError('');
    setIsSubmitting(true);
    try {
      await enviarAviso(usuario.id, mensaje);
      onEnviado();
    } catch (err) {
      const texto = (err as Error).message || 'No se pudo enviar el aviso';
      if (isApiError(err, 'USUARIO_INACTIVO') || (isApiError(err) && (err.status === 403 || err.status === 404))) {
        onError(texto, isApiError(err, 'USUARIO_INACTIVO'));
        return;
      }
      setError(texto);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormModal title={`Enviar aviso a ${nombreCompleto(usuario)}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div role="alert" className="rounded-lg bg-error-suave px-4 py-3 text-sm text-error-fuerte border border-error-borde">
            {error}
          </div>
        )}
        <p className="text-sm text-texto-medio">
          Le llega como notificación en Mi&nbsp;Chamba. Para algo más largo o con adjuntos,{' '}
          <a href={mailtoUsuario(usuario)} className="font-semibold text-primario hover:underline">
            escribile por mail
          </a>
          .
        </p>
        <div>
          <label htmlFor="mensaje-aviso" className="block text-sm font-medium text-texto-cuerpo mb-1">
            Mensaje
          </label>
          <textarea
            id="mensaje-aviso"
            value={mensaje}
            onChange={(e) => setMensaje(e.target.value)}
            placeholder="Por ejemplo: tu pedido tenía un teléfono en la descripción y lo dimos de baja."
            disabled={isSubmitting}
            className="w-full px-4 py-3 rounded-xl border border-borde-fuerte focus:ring-2 focus:ring-foco focus:border-transparent min-h-[140px] text-sm"
          />
          <Contador valor={mensaje} max={LIMITE_AVISO} />
        </div>
        <div className="flex gap-3">
          <Button type="button" variant="outline" className="flex-1" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" className="flex-1" isLoading={isSubmitting} disabled={!valido}>
            Enviar aviso
          </Button>
        </div>
      </form>
    </FormModal>
  );
}

// Acciones de un usuario (fila de la lista y ficha): ver ficha, ver actividad,
// aviso, mail y desactivar/reactivar.
// Van debajo del nombre (en una columna propia la tabla se salía del ancho y
// había que desplazarla de costado).
export function AccionesUsuario({
  usuario: u,
  protegido,
  esPropia,
  disabled,
  onCambiarActivo,
  onAviso,
  conFicha = true,
}: {
  usuario: UsuarioAccion;
  // false en la propia ficha.
  conFicha?: boolean;
  protegido: boolean;
  esPropia: boolean;
  disabled: boolean;
  onCambiarActivo: (activo: boolean) => void;
  onAviso: () => void;
}) {
  const inactivo = u.activo === false;
  // El backend responde 403 a un aviso para un admin o la propia cuenta, y 409 a un desactivado.
  const motivoSinAviso = protegido
    ? u.rol === 'ADMIN'
      ? 'No se le envían avisos a un administrador'
      : 'No podés enviarte un aviso'
    : inactivo
    ? 'La cuenta está desactivada y no puede ver avisos. Escribile por mail.'
    : null;
  return (
    <>
      {conFicha && (
        <Link
          to={`/admin/usuarios/${u.id}`}
          data-testid="ver-ficha"
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-primario hover:bg-primario-suave"
        >
          <IdCard size={14} aria-hidden="true" />
          Ver ficha
        </Link>
      )}
      <Link
        to={`/admin/actividad/usuario/${u.id}`}
        state={{ nombre: u.nombre, rol: u.rol }}
        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-primario hover:bg-primario-suave"
      >
        <Activity size={14} aria-hidden="true" />
        Ver actividad
      </Link>
      {motivoSinAviso ? (
        <span className="inline-flex cursor-not-allowed" title={motivoSinAviso}>
          <button
            disabled
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-texto-tenue opacity-60 pointer-events-none"
          >
            <MessageSquare size={14} aria-hidden="true" />
            Enviar aviso
          </button>
        </span>
      ) : (
        <button
          onClick={onAviso}
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-primario hover:bg-primario-suave"
        >
          <MessageSquare size={14} aria-hidden="true" />
          Enviar aviso
        </button>
      )}
      {!esPropia && (
        <a
          href={mailtoUsuario(u)}
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-primario hover:bg-primario-suave"
        >
          <Mail size={14} aria-hidden="true" />
          Enviar mail
        </a>
      )}
      {protegido ? (
        // El title va en el wrapper: algunos navegadores no muestran tooltips de botones disabled
        <span
          className="inline-flex cursor-not-allowed"
          title={u.rol === 'ADMIN' ? 'No se puede desactivar un administrador' : 'No podés desactivar tu propia cuenta'}
        >
          <button
            disabled
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-texto-tenue opacity-60 pointer-events-none"
          >
            <UserX size={14} aria-hidden="true" />
            Desactivar
          </button>
        </span>
      ) : inactivo ? (
        <button
          onClick={() => onCambiarActivo(true)}
          disabled={disabled}
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-primario hover:bg-primario-suave disabled:opacity-50"
        >
          <UserCheck size={14} aria-hidden="true" />
          Reactivar
        </button>
      ) : (
        <button
          onClick={() => onCambiarActivo(false)}
          disabled={disabled}
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-error-texto hover:bg-error-suave disabled:opacity-50"
        >
          <UserX size={14} aria-hidden="true" />
          Desactivar
        </button>
      )}
    </>
  );
}

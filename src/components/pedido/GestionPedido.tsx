import { useState } from 'react';
import { Ban, ShieldAlert } from 'lucide-react';
import {
  cancelOrder,
  editarPedido,
  isApiError,
  reabrirPedido,
  LIMITES_PEDIDO,
  type EdicionPedido,
  type OrderDetalle,
} from '@/lib/api';
import { BARRIOS } from '@/data/mockData';
import { tiposDeTrabajo } from '@/data/tiposTrabajo';
import { FormModal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Contador } from '@/components/ui/Contador';
import type { Order } from '@/types';
import { cn, formatDateTime } from '@/utils';

const LIMITE_MOTIVO_CANCELACION = 500;

const inputClass =
  'w-full px-4 py-3 rounded-xl border border-borde-fuerte focus:ring-2 focus:ring-foco focus:border-transparent text-sm';

function ErrorBox({ children }: { children: React.ReactNode }) {
  return (
    <div role="alert" className="rounded-lg bg-error-suave px-4 py-3 text-sm text-error-fuerte border border-error-borde">
      {children}
    </div>
  );
}

// ─── Cancelar un pedido ABIERTO (cliente) ───────────────────────────────────
// Motivo opcional. Las propuestas PENDIENTE quedan CANCELADA sin desenlace.
// 409: ya no está abierto (lo aceptaron o lo cancelaron en otra pestaña).

export function CancelarPedidoModal({
  pedidoId,
  pendientes,
  publicarOtro = false,
  onClose,
  onCancelado,
  onConflicto,
}: {
  pedidoId: string;
  pendientes: number;
  // Viene de "Cancelar y publicar otro": cambia el texto del botón.
  publicarOtro?: boolean;
  onClose: () => void;
  onCancelado: () => void;
  // El pedido cambió: la página lo relee y muestra el mensaje.
  onConflicto: (mensaje: string) => void;
}) {
  const [motivo, setMotivo] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const largo = motivo.trim().length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (largo > LIMITE_MOTIVO_CANCELACION) return;
    setError('');
    setIsSubmitting(true);
    try {
      await cancelOrder(pedidoId, motivo);
      onCancelado();
    } catch (err) {
      const mensaje = (err as Error).message || 'No se pudo cancelar el pedido';
      if (isApiError(err) && (err.status === 409 || err.status === 400)) {
        onConflicto(mensaje);
        return;
      }
      setError(mensaje);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormModal title="Cancelar pedido" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <ErrorBox>{error}</ErrorBox>}
        <div className="text-sm text-texto-medio space-y-2">
          <p>El pedido deja de estar visible para los especialistas y no se puede reabrir.</p>
          {pendientes > 0 && (
            <p className="rounded-lg bg-alerta-suave border border-alerta-borde px-3 py-2 text-alerta-oscuro">
              {pendientes === 1
                ? 'La propuesta pendiente se va a cerrar'
                : `Las ${pendientes} propuestas pendientes se van a cerrar`}{' '}
              y le avisamos a cada especialista. No les consume cupo.
            </p>
          )}
          {publicarOtro && <p>Después te llevamos a publicar el pedido nuevo.</p>}
        </div>
        <div>
          <label htmlFor="motivo-cancelacion" className="block text-sm font-medium text-texto-cuerpo mb-1">
            Motivo <span className="font-normal text-texto-tenue">(opcional)</span>
          </label>
          <textarea
            id="motivo-cancelacion"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Por ejemplo: ya lo resolví"
            disabled={isSubmitting}
            className={cn(inputClass, 'min-h-[90px]')}
          />
          <Contador valor={motivo} max={LIMITE_MOTIVO_CANCELACION} />
          {pendientes > 0 && (
            <p className="text-xs text-texto-tenue">Los especialistas ven el motivo en el aviso.</p>
          )}
        </div>
        <div className="flex gap-3">
          <Button type="button" variant="outline" className="flex-1" onClick={onClose} disabled={isSubmitting}>
            Volver
          </Button>
          <Button
            type="submit"
            variant="danger"
            className="flex-1"
            isLoading={isSubmitting}
            disabled={largo > LIMITE_MOTIVO_CANCELACION}
          >
            {publicarOtro ? 'Cancelar y publicar otro' : 'Cancelar pedido'}
          </Button>
        </div>
      </form>
    </FormModal>
  );
}

// ─── Elegir otra propuesta con el pedido EN_PROGRESO (cliente, Tanda N) ─────
// Motivo obligatorio: lo recibe el especialista que estaba aceptado. 409: el
// pedido ya no está en progreso (se finalizó, se canceló o el especialista se retiró).

export function ElegirOtraModal({
  pedidoId,
  onClose,
  onReabierto,
  onConflicto,
}: {
  pedidoId: string;
  onClose: () => void;
  onReabierto: () => void;
  // El pedido cambió: la página lo relee y muestra el mensaje.
  onConflicto: (mensaje: string) => void;
}) {
  const [motivo, setMotivo] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const largo = motivo.trim().length;
  const invalido = largo === 0 || largo > LIMITE_MOTIVO_CANCELACION;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (invalido) return;
    setError('');
    setIsSubmitting(true);
    try {
      await reabrirPedido(pedidoId, motivo);
      onReabierto();
    } catch (err) {
      if (isApiError(err) && err.status === 409) {
        onConflicto('Este pedido ya no está en progreso, así que no pudimos reabrirlo. Fijate abajo cómo quedó.');
        return;
      }
      const mensaje = (err as Error).message || 'No pudimos reabrir el pedido. Probá de nuevo.';
      if (isApiError(err) && err.status === 400) {
        onConflicto(mensaje);
        return;
      }
      setError(mensaje);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormModal title="Elegir otra propuesta" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <ErrorBox>{error}</ErrorBox>}
        <p className="text-sm text-texto-medio">
          El pedido vuelve a estar abierto y las demás propuestas vuelven a estar disponibles. El especialista va a
          recibir tu motivo.
        </p>
        <div>
          <label htmlFor="motivo-elegir-otra" className="block text-sm font-medium text-texto-cuerpo mb-1">
            Motivo
          </label>
          <textarea
            id="motivo-elegir-otra"
            required
            // Con teclado físico el foco entra al modal; en el celular no, para no tapar el texto.
            autoFocus={window.matchMedia('(pointer: fine)').matches}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Contale por qué preferís elegir otra propuesta"
            disabled={isSubmitting}
            className={cn(inputClass, 'min-h-[90px]')}
          />
          <Contador valor={motivo} max={LIMITE_MOTIVO_CANCELACION} />
        </div>
        <div className="flex gap-3">
          <Button type="button" variant="outline" className="flex-1" onClick={onClose} disabled={isSubmitting}>
            Volver
          </Button>
          <Button type="submit" className="flex-1 px-3" isLoading={isSubmitting} disabled={invalido}>
            Elegir otra propuesta
          </Button>
        </div>
      </form>
    </FormModal>
  );
}

// ─── Editar un pedido ABIERTO sin propuestas pendientes (cliente) ───────────
// Se mandan solo los campos que cambiaron. El rubro sigue por "Cambiar rubro".

export function EditarPedidoModal({
  pedido,
  rubro,
  onClose,
  onGuardado,
  onConflicto,
}: {
  pedido: OrderDetalle;
  // Nombre del rubro, para ofrecer sus trabajos comunes.
  rubro?: string | null;
  onClose: () => void;
  onGuardado: (actualizado: Order) => void;
  // 409 PEDIDO_CON_PROPUESTAS o PEDIDO_NO_ABIERTO: la página relee el pedido.
  onConflicto: (mensaje: string) => void;
}) {
  const [titulo, setTitulo] = useState(pedido.titulo);
  const [descripcion, setDescripcion] = useState(pedido.descripcion);
  const [barrio, setBarrio] = useState(pedido.barrio);
  // El chip se mantiene aunque se edite el título; solo se quita a mano.
  const [tipo, setTipo] = useState<string | null>(pedido.tipoTrabajo ?? null);
  const tipos = tiposDeTrabajo(rubro);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  // El barrio actual puede no estar en la lista (pedidos viejos).
  const barrios = BARRIOS.includes(pedido.barrio) ? BARRIOS : [pedido.barrio, ...BARRIOS];

  const t = titulo.trim();
  const d = descripcion.trim();
  const invalido =
    !t || !d || !barrio || t.length > LIMITES_PEDIDO.titulo || d.length > LIMITES_PEDIDO.descripcion;

  const cambios: EdicionPedido = {};
  if (t !== pedido.titulo) cambios.titulo = t;
  if (d !== pedido.descripcion) cambios.descripcion = d;
  if (barrio !== pedido.barrio) cambios.barrio = barrio;
  if (tipo !== (pedido.tipoTrabajo ?? null)) cambios.tipoTrabajo = tipo;
  const sinCambios = Object.keys(cambios).length === 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (invalido || sinCambios) return;
    setError('');
    setIsSubmitting(true);
    try {
      const actualizado = await editarPedido(pedido.id, cambios);
      onGuardado(actualizado);
    } catch (err) {
      const mensaje = (err as Error).message || 'No se pudieron guardar los cambios';
      if (isApiError(err, 'PEDIDO_CON_PROPUESTAS') || isApiError(err, 'PEDIDO_NO_ABIERTO')) {
        onConflicto(mensaje);
        return;
      }
      setError(mensaje);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <FormModal title="Editar pedido" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <ErrorBox>{error}</ErrorBox>}
        <div>
          <label htmlFor="editar-titulo" className="block text-sm font-medium text-texto-cuerpo mb-1">
            Título
          </label>
          <input
            id="editar-titulo"
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            disabled={isSubmitting}
            className={inputClass}
          />
          <Contador valor={titulo} max={LIMITES_PEDIDO.titulo} />
        </div>
        <div>
          <label htmlFor="editar-descripcion" className="block text-sm font-medium text-texto-cuerpo mb-1">
            Descripción
          </label>
          <textarea
            id="editar-descripcion"
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            disabled={isSubmitting}
            className={cn(inputClass, 'min-h-[120px]')}
          />
          <Contador valor={descripcion} max={LIMITES_PEDIDO.descripcion} />
        </div>
        <div>
          <label htmlFor="editar-barrio" className="block text-sm font-medium text-texto-cuerpo mb-1">
            Barrio
          </label>
          <select
            id="editar-barrio"
            value={barrio}
            onChange={(e) => setBarrio(e.target.value)}
            disabled={isSubmitting}
            className={cn(inputClass, 'bg-superficie')}
          >
            {barrios.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>
        {(tipos.length > 0 || tipo) && (
          <div className="space-y-2" data-testid="editar-tipo-trabajo">
            <p className="text-sm font-medium text-texto-cuerpo">
              Tipo de trabajo <span className="font-normal text-texto-tenue">(opcional)</span>
            </p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Tipo de trabajo">
              {/* Un chip que ya no está en el catálogo se muestra igual para poder quitarlo. */}
              {[...(tipo && !tipos.some((x) => x.titulo === tipo) ? [tipo] : []), ...tipos.map((x) => x.titulo)].map((titulo) => {
                const activo = tipo === titulo;
                return (
                  <button
                    key={titulo}
                    type="button"
                    aria-pressed={activo}
                    onClick={() => setTipo(activo ? null : titulo)}
                    disabled={isSubmitting}
                    className={cn(
                      'px-3 py-1.5 rounded-full border text-sm transition-colors text-left',
                      activo
                        ? 'bg-primario border-primario text-texto-invertido'
                        : 'bg-superficie border-borde-fuerte text-texto-cuerpo hover:border-primario-medio hover:text-primario',
                    )}
                  >
                    {titulo}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-texto-secundario">Sirve para estimar el rango de ofertas. Tocalo de nuevo para quitarlo.</p>
          </div>
        )}
        {sinCambios && !invalido && <p className="text-xs text-texto-secundario">Todavía no cambiaste nada.</p>}
        <div className="flex gap-3">
          <Button type="button" variant="outline" className="flex-1" onClick={onClose} disabled={isSubmitting}>
            Cerrar
          </Button>
          <Button type="submit" className="flex-1" isLoading={isSubmitting} disabled={invalido || sinCambios}>
            Guardar cambios
          </Button>
        </div>
      </form>
    </FormModal>
  );
}

// ─── Editar con propuestas pendientes: explica y ofrece cancelar ───────────

export function EditarBloqueadoModal({
  pendientes,
  onClose,
  onCancelarYPublicar,
}: {
  pendientes: number;
  onClose: () => void;
  onCancelarYPublicar: () => void;
}) {
  return (
    <FormModal title="No se puede editar" onClose={onClose}>
      <p className="text-sm text-texto-medio">
        {pendientes === 1 ? 'Este pedido ya tiene una propuesta pendiente' : `Este pedido ya tiene ${pendientes} propuestas pendientes`}
        : los especialistas ofertaron sobre lo que publicaste, así que no se puede cambiar.
      </p>
      <p className="text-sm text-texto-medio">
        Si necesitás cambiar algo, podés cancelarlo y publicar uno nuevo. Las propuestas pendientes se cierran y no les
        consume cupo a los especialistas.
      </p>
      <div className="flex flex-col sm:flex-row gap-3">
        <Button type="button" variant="outline" className="flex-1" onClick={onClose}>
          Volver
        </Button>
        <Button type="button" variant="danger" className="flex-1" onClick={onCancelarYPublicar}>
          Cancelar y publicar otro
        </Button>
      </div>
    </FormModal>
  );
}

// ─── Pedido CANCELADO: quién lo canceló y el motivo ─────────────────────────
// El motivo solo llega al cliente dueño y al admin (el especialista no lo recibe).

export function PedidoCanceladoAviso({
  pedido,
  vista,
  className,
}: {
  pedido: Pick<Order, 'canceladoPor' | 'motivoCancelacion' | 'canceladoEn'>;
  vista: 'cliente' | 'admin';
  className?: string;
}) {
  const porAdmin = pedido.canceladoPor === 'ADMIN';
  const titulo = porAdmin
    ? 'Dado de baja por un administrador'
    : pedido.canceladoPor === 'CLIENTE'
    ? vista === 'cliente'
      ? 'Lo cancelaste'
      : 'Cancelado por el cliente'
    : 'Pedido cancelado';
  const Icono = porAdmin ? ShieldAlert : Ban;
  return (
    <div
      role="status"
      className={cn(
        'rounded-2xl border p-4 flex items-start gap-3',
        porAdmin ? 'bg-alerta-suave border-alerta-borde' : 'bg-superficie-suave border-borde',
        className,
      )}
    >
      <Icono size={18} className={cn('flex-shrink-0 mt-0.5', porAdmin ? 'text-alerta' : 'text-icono-secundario')} aria-hidden="true" />
      <div className="min-w-0 space-y-1">
        <p className={cn('text-sm font-semibold', porAdmin ? 'text-alerta-oscuro' : 'text-texto-oscuro')}>{titulo}</p>
        {pedido.motivoCancelacion && (
          <p className="text-sm text-texto-cuerpo break-words">
            <span className="text-texto-secundario">Motivo: </span>
            {pedido.motivoCancelacion}
          </p>
        )}
        {pedido.canceladoEn && <p className="text-xs text-texto-tenue">{formatDateTime(pedido.canceladoEn)}</p>}
      </div>
    </div>
  );
}

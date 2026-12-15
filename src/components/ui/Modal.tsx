import { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Check, CheckCircle, X } from 'lucide-react';
import { Button } from './Button';

// Los modales se montan en document.body: si quedaran como hijos de un
// contenedor space-y-*, Tailwind 4 les pone margin-bottom y la hoja inferior
// de mobile quedaba 24 px por encima del borde de la pantalla.
// Exportado para las hojas que no usan estos modales (ProposalModal y otras).
export function Portal({ children }: { children: ReactNode }) {
  return createPortal(children, document.body);
}

interface ConfirmModalProps {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isSubmitting?: boolean;
  danger?: boolean;
  // Confirma una aceptación (Aceptar oferta): botón verde con tilde.
  aceptar?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  title,
  description,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  isSubmitting = false,
  danger = false,
  aceptar = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  return (
    <Portal>
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-velo/50" onClick={onCancel} />
      <div className="relative w-full sm:max-w-sm bg-superficie rounded-t-3xl sm:rounded-2xl shadow-xl p-6 space-y-4 text-center" role="dialog" aria-modal="true" aria-label={title}>
        <div
          className={`w-12 h-12 rounded-full border flex items-center justify-center mx-auto ${
            danger ? 'bg-error-suave border-error-borde' : 'bg-alerta-suave border-alerta-borde'
          }`}
        >
          <AlertTriangle size={22} className={danger ? 'text-error-medio' : 'text-alerta-medio'} />
        </div>
        <div>
          <p className="font-semibold text-base">{title}</p>
          {description && <p className="text-sm text-texto-secundario mt-1">{description}</p>}
        </div>
        <div className="flex gap-3">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={danger ? 'danger' : aceptar ? 'aceptar' : 'primary'}
            className="flex-1"
            leftIcon={aceptar ? <Check size={18} aria-hidden="true" /> : undefined}
            isLoading={isSubmitting}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
    </Portal>
  );
}

interface SuccessModalProps {
  title: string;
  description?: string;
  closeLabel?: string;
  onClose: () => void;
}

export function SuccessModal({ title, description, closeLabel = 'Cerrar', onClose }: SuccessModalProps) {
  return (
    <Portal>
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-velo/50" onClick={onClose} />
      <div className="relative w-full sm:max-w-sm bg-superficie rounded-t-3xl sm:rounded-2xl shadow-xl p-6 space-y-3 text-center" role="dialog" aria-modal="true" aria-label={title}>
        <CheckCircle size={48} className="text-exito mx-auto" />
        <p className="font-semibold text-lg">{title}</p>
        {description && <p className="text-sm text-texto-secundario">{description}</p>}
        <Button className="w-full mt-2" onClick={onClose}>
          {closeLabel}
        </Button>
      </div>
    </div>
    </Portal>
  );
}

interface FormModalProps {
  title: string;
  children: ReactNode;
  onClose: () => void;
}

export function FormModal({ title, children, onClose }: FormModalProps) {
  return (
    <Portal>
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-velo/50" onClick={onClose} />
      <div className="relative w-full sm:max-w-md bg-superficie rounded-t-3xl sm:rounded-2xl shadow-xl p-6 space-y-4 max-h-[92vh] overflow-y-auto" role="dialog" aria-modal="true" aria-label={title}>
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold">{title}</h3>
          <button onClick={onClose} className="p-1 text-icono hover:text-icono-fuerte" aria-label="Cerrar">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
    </Portal>
  );
}

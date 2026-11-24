import { Check, Lock, LockOpen, Pencil, Printer, Trash2, Trophy, X } from 'lucide-react';

const iconBtnStyle = { padding: '0.3rem 0.45rem' };
const dangerStyle = { ...iconBtnStyle, background: 'transparent', border: '1px solid #dc2626', color: '#dc2626', borderRadius: 6 };
const successStyle = { ...iconBtnStyle, background: 'transparent', border: '1px solid #16a34a', color: '#16a34a', borderRadius: 6 };

export function EditEntryButton({ onClick, title = 'Editar' }) {
  return (
    <button type="button" className="secondary compact" title={title} onClick={onClick} style={iconBtnStyle}>
      <Pencil size={15} />
    </button>
  );
}

export function RemoveButton({ onClick, title = 'Quitar' }) {
  return (
    <button type="button" className="compact" title={title} onClick={onClick} style={dangerStyle}>
      <Trash2 size={15} />
    </button>
  );
}

export function UncheckInButton({ onClick }) {
  return <RemoveButton onClick={onClick} title="Quitar del evento (deshacer check-in)" />;
}

export function CheckInButton({ onClick, title = 'Check-in' }) {
  return (
    <button type="button" className="compact" title={title} onClick={onClick} style={successStyle}>
      <Check size={15} />
    </button>
  );
}

export function SaveButton({ onClick, title = 'Guardar' }) {
  return <CheckInButton onClick={onClick} title={title} />;
}

export function CancelButton({ onClick, title = 'Cancelar' }) {
  return (
    <button type="button" className="secondary compact" title={title} onClick={onClick} style={iconBtnStyle}>
      <X size={15} />
    </button>
  );
}

export function LockButton({ onClick, disabled, title = 'Cerrar calificaciones de la categoría' }) {
  return (
    <button type="button" className="secondary compact" title={title} onClick={onClick} disabled={disabled} style={iconBtnStyle}>
      <Lock size={15} />
    </button>
  );
}

export function PickWinnerButton({ onClick, title = 'Elegir ganador' }) {
  return (
    <button type="button" className="secondary compact" title={title} onClick={onClick} style={iconBtnStyle}>
      <Trophy size={15} />
    </button>
  );
}

export function PrintPapeletaButton({ onClick, title = 'Imprimir papeleta' }) {
  return (
    <button type="button" className="secondary compact" title={title} onClick={onClick} style={iconBtnStyle}>
      <Printer size={15} />
    </button>
  );
}

export function UnlockButton({ onClick, title = 'Reabrir calificaciones de la categoría' }) {
  return (
    <button type="button" className="secondary compact" title={title} onClick={onClick} style={iconBtnStyle}>
      <LockOpen size={15} />
    </button>
  );
}

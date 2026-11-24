export function Modal({ title, onClose, children, width = 540 }) {
  return (
    <div
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: '1rem' }}
      onClick={onClose}
    >
      <div
        className="card"
        style={{ width: '100%', maxWidth: width, maxHeight: '90vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h2 style={{ margin: 0 }}>{title}</h2>
          <button className="secondary compact" type="button" onClick={onClose}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ConfirmModal({ title, message, confirmLabel = 'Confirmar', danger = false, onConfirm, onClose }) {
  return (
    <Modal title={title} onClose={onClose} width={440}>
      <p style={{ marginTop: 0 }}>{message}</p>
      <div className="actions">
        <button onClick={onConfirm} style={danger ? { background: '#dc2626' } : undefined}>{confirmLabel}</button>
        <button type="button" className="secondary" onClick={onClose}>Cancelar</button>
      </div>
    </Modal>
  );
}

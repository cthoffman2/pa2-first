import './ConfirmModal.css'

/**
 * Reusable confirmation modal for destructive actions.
 * @param {boolean} isOpen
 * @param {string} title
 * @param {string} message
 * @param {string} [confirmLabel='Confirm']
 * @param {function} onConfirm - Called when user confirms; modal closes after
 * @param {function} onCancel - Called when user cancels or clicks overlay
 */
export default function ConfirmModal({ isOpen, title, message, confirmLabel = 'Confirm', onConfirm, onCancel }) {
  if (!isOpen) return null

  const handleConfirm = () => {
    onConfirm?.()
    onCancel?.()
  }

  return (
    <div className="confirm-modal-overlay" onClick={onCancel} role="dialog" aria-modal="true" aria-labelledby="confirm-modal-title">
      <div className="confirm-modal" onClick={e => e.stopPropagation()}>
        <h2 id="confirm-modal-title" className="confirm-modal-title">{title}</h2>
        <p className="confirm-modal-message">{message}</p>
        <div className="confirm-modal-actions">
          <button type="button" className="confirm-modal-btn cancel" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="confirm-modal-btn danger" onClick={handleConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

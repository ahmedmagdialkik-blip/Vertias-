import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, X } from 'lucide-react';
import { APPLE_EASE, PANEL_SPRING } from './ui/motion';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = true,
  busy = false,
  onCancel,
  onConfirm
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, busy, onCancel]);

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="vmp-confirm-backdrop"
          className="vmp-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="v-confirm-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: APPLE_EASE }}
          onClick={() => {
            if (!busy) onCancel();
          }}
        >
          <motion.div
            className="vmp-modal is-sm"
            initial={{ opacity: 0, scale: 0.95, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 4 }}
            transition={PANEL_SPRING}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="vmp-modal-head">
              <div className="flex items-center gap-2.5 min-w-0">
                {danger ? (
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#FDF0F0] text-[#C62828]">
                    <AlertTriangle size={15} aria-hidden="true" />
                  </span>
                ) : null}
                <h3 id="v-confirm-title">{title}</h3>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={onCancel}
                aria-label="Close confirmation dialog"
                className="vmp-collapse-btn"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="vmp-modal-body">
              <p className="m-0 text-[13.5px] leading-relaxed text-[#6E6E73]">{description}</p>
            </div>

            <div className="vmp-modal-foot">
              <button
                type="button"
                disabled={busy}
                onClick={onCancel}
                className="vmp-btn is-secondary"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                disabled={busy}
                aria-busy={busy}
                onClick={onConfirm}
                className={`vmp-btn ${danger ? 'is-danger' : ''}`}
              >
                {busy ? 'Working...' : confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
};

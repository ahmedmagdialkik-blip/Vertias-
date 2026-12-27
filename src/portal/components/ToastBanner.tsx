import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { APPLE_EASE } from './ui/motion';

export interface ToastMessage {
  id: number;
  kind: 'success' | 'error';
  text: string;
}

interface ToastBannerProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export const ToastBanner: React.FC<ToastBannerProps> = ({ toast, onDismiss }) => {
  return (
    <div
      className="pointer-events-none fixed right-4 bottom-4 z-[80] w-[min(92vw,380px)]"
      aria-live="polite"
      aria-atomic="true"
    >
      <AnimatePresence mode="wait">
        {toast ? (
          <motion.div
            key={toast.id}
            role={toast.kind === 'error' ? 'alert' : 'status'}
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.22, ease: APPLE_EASE }}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border bg-white/95 backdrop-blur-md px-4 py-3 text-[#1D1D1F] shadow-xl ${
              toast.kind === 'error' ? 'border-[#F0C4C4]' : 'border-[#C6E6CF]'
            }`}
          >
            {toast.kind === 'error' ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#C62828]" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1A7F37]" aria-hidden="true" />
            )}
            <p className="m-0 min-w-0 flex-1 text-[13px] font-medium leading-snug text-[#1D1D1F]">
              {toast.text}
            </p>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss notification"
              className="shrink-0 rounded-md border-0 bg-transparent p-1 text-[#6E6E73] hover:bg-[#F0F0F3] hover:text-[#1D1D1F] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
};

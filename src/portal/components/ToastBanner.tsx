import React from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';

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
  if (!toast) return null;

  const isError = toast.kind === 'error';

  return (
    <div
      className="fixed right-4 bottom-4 z-50 w-[min(92vw,380px)]"
      aria-live="polite"
      aria-atomic="true"
    >
      <div
        role={isError ? 'alert' : 'status'}
        className={`flex items-start gap-2.5 rounded-xl border bg-white px-4 py-3 text-[#1D1D1F] shadow-lg ${
          isError ? 'border-[#F0C4C4]' : 'border-[#C6E6CF]'
        }`}
      >
        {isError ? (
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
      </div>
    </div>
  );
};

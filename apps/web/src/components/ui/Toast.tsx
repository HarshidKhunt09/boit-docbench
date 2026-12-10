import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { AlertCircle, Check } from "lucide-react";

export type ToastVariant = "success" | "error";
type Notify = (message: string, variant?: ToastVariant) => void;
const ToastContext = createContext<Notify>(() => undefined);

interface ToastState {
  message: string;
  variant: ToastVariant;
  /** Changes on every notify so a repeated message replays its entrance. */
  id: number;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const seq = useRef(0);
  const notify = useCallback<Notify>((message, variant = "success") => {
    seq.current += 1;
    setToast({ message, variant, id: seq.current });
    window.clearTimeout(timer.current);
    // Errors stay a little longer so they can be read.
    timer.current = window.setTimeout(() => setToast(null), variant === "error" ? 4800 : 2400);
  }, []);
  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {toast && (
          <div key={toast.id} className={`toast toast--${toast.variant}`}>
            {toast.variant === "error" ? (
              <AlertCircle size={16} strokeWidth={2} className="toast__icon" aria-hidden />
            ) : (
              <Check size={16} strokeWidth={2} className="toast__icon" aria-hidden />
            )}
            {toast.variant === "error" && <span className="visually-hidden">Error: </span>}
            {toast.message}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): Notify {
  return useContext(ToastContext);
}

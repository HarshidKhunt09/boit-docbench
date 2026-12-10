import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { AlertCircle, Check } from "lucide-react";

export type ToastTone = "success" | "error";
type Notify = (message: string, tone?: ToastTone) => void;
const ToastContext = createContext<Notify>(() => undefined);

interface ToastState {
  message: string;
  tone: ToastTone;
  /** Changes on every notify so a repeated message replays its entrance. */
  id: number;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const seq = useRef(0);
  const notify = useCallback<Notify>((message, tone = "success") => {
    seq.current += 1;
    setToast({ message, tone, id: seq.current });
    window.clearTimeout(timer.current);
    // Errors stay a little longer so they can be read.
    timer.current = window.setTimeout(() => setToast(null), tone === "error" ? 4800 : 2400);
  }, []);
  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {toast && (
          <div key={toast.id} className={`toast toast--${toast.tone}`}>
            {toast.tone === "error" ? (
              <AlertCircle size={14} className="toast__icon" aria-hidden />
            ) : (
              <Check size={14} className="toast__icon" aria-hidden />
            )}
            {toast.tone === "error" && <span className="visually-hidden">Error: </span>}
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

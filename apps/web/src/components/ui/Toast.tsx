import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AlertIcon, CheckIcon, CloseIcon, InfoIcon } from './icons.js';

export type ToastTone = 'ok' | 'err' | 'warn' | 'info';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone: ToastTone;
}

interface ToastContextValue {
  notify: (input: { title: string; description?: string; tone?: ToastTone; durationMs?: number }) => void;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue>({
  notify: () => undefined,
  dismiss: () => undefined,
});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (input: { title: string; description?: string; tone?: ToastTone; durationMs?: number }) => {
      const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const tone: ToastTone = input.tone ?? 'info';
      setToasts((prev) => [...prev.slice(-3), { id, title: input.title, description: input.description, tone }]);
      const duration = input.durationMs ?? 4000;
      if (duration > 0) {
        window.setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, duration);
      }
    },
    [],
  );

  const value = useMemo(() => ({ notify, dismiss }), [notify, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-viewport" aria-live="polite" aria-atomic="false">
        {toasts.map((t) => (
          <div key={t.id} className={`toast-item toast-${t.tone}`} role="status">
            <span className={t.tone === 'ok' ? 'text-ok' : t.tone === 'err' ? 'text-err' : t.tone === 'warn' ? 'text-warn' : 'muted'}>
              {t.tone === 'ok' ? (
                <CheckIcon size={16} />
              ) : t.tone === 'err' || t.tone === 'warn' ? (
                <AlertIcon size={16} />
              ) : (
                <InfoIcon size={16} />
              )}
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <strong style={{ display: 'block', fontSize: '13px' }}>{t.title}</strong>
              {t.description && (
                <span className="muted small-text" style={{ display: 'block', marginTop: 2 }}>
                  {t.description}
                </span>
              )}
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss notification"
            >
              <CloseIcon size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  return useContext(ToastContext);
}

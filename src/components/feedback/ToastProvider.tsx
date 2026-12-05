'use client';

import React, { Suspense, createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { CheckCircle2, Info, AlertTriangle, XCircle, X } from 'lucide-react';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  title: string;
  description?: string;
}

interface ToastContextValue {
  showToast: (toast: Omit<ToastItem, 'id'>) => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

const FRIENDLY_SUCCESS: Record<string, string> = {
  created: 'Cadastro realizado com sucesso.',
  generated: 'Escala gerada com sucesso.',
  published: 'Escala publicada com sucesso.',
  updated: 'Alterações salvas com sucesso.',
  saved: 'Dados salvos com sucesso.',
  canceled: 'Assinatura cancelada.',
};

const FRIENDLY_ERROR: Record<string, string> = {
  limit: 'Você atingiu o limite do seu plano atual.',
  forbidden: 'Seu perfil não tem permissão para esta área.',
  unauthorized: 'Faça login para continuar.',
};

const VARIANT_STYLES: Record<ToastVariant, string> = {
  info: 'border-primary/30 bg-surface text-foreground',
  success: 'border-success/35 bg-surface text-foreground',
  warning: 'border-warning/35 bg-surface text-foreground',
  error: 'border-danger/35 bg-surface text-foreground',
};

function ToastIcon({ variant }: { variant: ToastVariant }) {
  if (variant === 'success') return <CheckCircle2 className="w-4 h-4 text-success shrink-0 mt-0.5" />;
  if (variant === 'warning') return <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />;
  if (variant === 'error') return <XCircle className="w-4 h-4 text-danger shrink-0 mt-0.5" />;
  return <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />;
}

function QueryToastWatcher({
  showToast,
}: {
  showToast: (toast: Omit<ToastItem, 'id'>) => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lastQueryKeyRef = useRef<string>('');

  useEffect(() => {
    const success = searchParams.get('success');
    const error = searchParams.get('error');
    const queryKey = `${pathname}|${success || ''}|${error || ''}`;
    if (queryKey === lastQueryKeyRef.current) return;
    lastQueryKeyRef.current = queryKey;

    if (success) {
      showToast({
        variant: 'success',
        title: 'Concluído',
        description: FRIENDLY_SUCCESS[success] || success,
      });
    } else if (error) {
      showToast({
        variant: 'error',
        title: 'Atenção',
        description: FRIENDLY_ERROR[error] || error,
      });
    }
  }, [pathname, searchParams, showToast]);

  return null;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      setTimeout(() => {
        dismiss(id);
      }, 4500);
    },
    [dismiss]
  );

  // Toast informativo + bloqueio de duplo clique em qualquer submit de formulário
  useEffect(() => {
    const handleSubmit = (event: Event) => {
      const submitEvent = event as SubmitEvent;
      const form = submitEvent.target as HTMLFormElement | null;
      const submitter = submitEvent.submitter as HTMLButtonElement | null;
      const label = submitter?.innerText?.trim();

      if (submitter && submitter.tagName === 'BUTTON') {
        submitter.disabled = true;
        submitter.setAttribute('aria-busy', 'true');
        setTimeout(() => {
          if (document.body.contains(submitter)) {
            submitter.disabled = false;
            submitter.removeAttribute('aria-busy');
          }
        }, 12000);
      } else if (form) {
        const btns = form.querySelectorAll<HTMLButtonElement>('button[type="submit"]');
        btns.forEach((b) => {
          b.disabled = true;
          b.setAttribute('aria-busy', 'true');
        });
      }

      showToast({
        variant: 'info',
        title: label ? `Processando: ${label}` : 'Processando solicitação...',
        description: 'Aguarde um instante enquanto salvamos os dados.',
      });
    };

    const handleUnhandledRejection = () => {
      showToast({
        variant: 'error',
        title: 'Não foi possível concluir a ação',
        description: 'Verifique os dados informados e tente novamente.',
      });
    };

    document.addEventListener('submit', handleSubmit, true);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    return () => {
      document.removeEventListener('submit', handleSubmit, true);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, [showToast]);

  return (
    <ToastContext.Provider value={{ showToast }}>
      <Suspense fallback={null}>
        <QueryToastWatcher showToast={showToast} />
      </Suspense>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-96 z-50 flex flex-col gap-2 pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto rounded-xl border shadow-lg p-3.5 flex items-start gap-2.5 animate-in fade-in slide-in-from-bottom-2 ${VARIANT_STYLES[t.variant]}`}
          >
            <ToastIcon variant={t.variant} />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-foreground">{t.title}</p>
              {t.description && (
                <p className="text-xs text-text-secondary mt-0.5 break-words">{t.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Fechar aviso"
              className="text-text-muted hover:text-foreground p-0.5 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

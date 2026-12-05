'use client';

import React, { useEffect, useState } from 'react';
import { X, Info } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface FormModalTriggerProps {
  triggerLabel: string;
  triggerVariant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success';
  triggerSize?: 'sm' | 'md' | 'lg' | 'icon';
  triggerClassName?: string;
  triggerIcon?: React.ReactNode;
  title: string;
  description?: string;
  helpText?: string;
  children: React.ReactNode;
}

export function FormModalTrigger({
  triggerLabel,
  triggerVariant = 'primary',
  triggerSize = 'md',
  triggerClassName = '',
  triggerIcon,
  title,
  description,
  helpText,
  children,
}: FormModalTriggerProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <Button
        type="button"
        variant={triggerVariant}
        size={triggerSize}
        className={triggerClassName}
        onClick={() => setOpen(true)}
      >
        {triggerIcon}
        <span>{triggerLabel}</span>
      </Button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-border bg-surface shadow-xl"
            onSubmit={() => {
              // Fecha o modal suavemente após o envio do formulário
              setTimeout(() => setOpen(false), 350);
            }}
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-4 px-5 py-4 border-b border-border bg-surface">
              <div>
                <h2 className="text-base font-semibold text-foreground">{title}</h2>
                {description && <p className="text-xs text-text-secondary mt-0.5">{description}</p>}
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fechar modal"
                className="p-1.5 rounded-lg text-text-muted hover:text-foreground hover:bg-surface-secondary transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              {helpText && (
                <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 flex items-start gap-2 text-xs text-text-secondary">
                  <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <span>{helpText}</span>
                </div>
              )}
              {children}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

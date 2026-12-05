'use client';

import React from 'react';
import { useFormStatus } from 'react-dom';
import { Loader2 } from 'lucide-react';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'success';
type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-primary-foreground hover:bg-primary-hover shadow-[0_1px_2px_rgba(79,70,229,0.28),inset_0_1px_0_rgba(255,255,255,0.18)] border border-primary/80',
  secondary:
    'bg-secondary text-secondary-foreground hover:opacity-92 shadow-soft border border-transparent',
  outline:
    'bg-surface text-foreground border border-border hover:bg-surface-secondary hover:border-text-muted/40 shadow-soft',
  ghost:
    'bg-transparent text-text-secondary hover:text-foreground hover:bg-surface-secondary border border-transparent',
  danger:
    'bg-danger text-white hover:opacity-92 shadow-[0_1px_2px_rgba(220,38,38,0.25)] border border-danger/80',
  success:
    'bg-success text-white hover:opacity-92 shadow-[0_1px_2px_rgba(5,150,105,0.25)] border border-success/80',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs rounded-lg gap-1.5',
  md: 'h-9 px-4 text-sm rounded-lg gap-2',
  lg: 'h-11 px-5 text-sm rounded-xl gap-2',
  icon: 'h-9 w-9 rounded-lg justify-center',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  className = '',
  disabled,
  children,
  ...props
}: ButtonProps) {
  const { pending } = useFormStatus();
  const isBusy = Boolean(loading || (props.type !== 'button' && pending));

  return (
    <button
      disabled={disabled || isBusy}
      aria-busy={isBusy}
      className={`inline-flex items-center justify-center font-semibold tracking-[-0.01em] transition-all duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-50 disabled:pointer-events-none ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    >
      {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
      {children}
    </button>
  );
}

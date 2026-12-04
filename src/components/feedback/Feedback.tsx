import React from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle } from 'lucide-react';

type AlertVariant = 'info' | 'success' | 'warning' | 'danger';

const STYLES: Record<AlertVariant, { box: string; icon: React.ReactNode }> = {
  info: {
    box: 'bg-info-bg border-info/25 text-info',
    icon: <Info className="w-4 h-4 shrink-0 mt-0.5" />,
  },
  success: {
    box: 'bg-success-bg border-success/25 text-success',
    icon: <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />,
  },
  warning: {
    box: 'bg-warning-bg border-warning/30 text-warning',
    icon: <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />,
  },
  danger: {
    box: 'bg-danger-bg border-danger/30 text-danger',
    icon: <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />,
  },
};

export function AlertBanner({
  variant = 'info',
  title,
  description,
  action,
  className = '',
}: {
  variant?: AlertVariant;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  const style = STYLES[variant];
  return (
    <div
      role="alert"
      className={`flex items-start justify-between gap-3 px-4 py-3 rounded-xl border ${style.box} ${className}`}
    >
      <div className="flex items-start gap-2.5">
        {style.icon}
        <div className="text-sm">
          <p className="font-semibold text-foreground">{title}</p>
          {description && <p className="text-xs text-text-secondary mt-0.5">{description}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6 border border-dashed border-border rounded-xl bg-surface-secondary/40">
      {icon && (
        <div className="w-11 h-11 rounded-full bg-surface border border-border flex items-center justify-center text-text-muted mb-3">
          {icon}
        </div>
      )}
      <h4 className="text-sm font-semibold text-foreground">{title}</h4>
      <p className="text-xs text-text-secondary max-w-md mt-1">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-surface-secondary ${className}`} />;
}

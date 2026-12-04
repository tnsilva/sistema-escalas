import React from 'react';

export function MogescaMark({
  size = 36,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  const gradId = 'mogesca-mark-grad';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id={gradId} x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4F46E5" />
          <stop offset="55%" stopColor="#6366F1" />
          <stop offset="100%" stopColor="#7C3AED" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="36" height="36" rx="10" fill={`url(#${gradId})`} />
      <rect
        x="2.5"
        y="2.5"
        width="35"
        height="35"
        rx="9.5"
        stroke="white"
        strokeOpacity="0.18"
      />
      {/* Stylized interlocking M representing synchronized shifts & scheduling grid */}
      <path
        d="M10.5 28V14.5C10.5 13.1193 11.6193 12 13 12C13.8424 12 14.6285 12.4242 15.0908 13.1286L20 20.6095L24.9092 13.1286C25.3715 12.4242 26.1576 12 27 12C28.3807 12 29.5 13.1193 29.5 14.5V28"
        stroke="white"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Precision node at top-center representing the optimization engine */}
      <circle cx="20" cy="11.5" r="2.2" fill="#A5F3FC" />
    </svg>
  );
}

export function MogescaLogo({
  size = 'md',
  subtitle,
  collapsed = false,
  darkText = false,
}: {
  size?: 'sm' | 'md' | 'lg';
  subtitle?: string;
  collapsed?: boolean;
  darkText?: boolean;
}) {
  const iconSize = size === 'sm' ? 30 : size === 'lg' ? 40 : 34;
  const titleSize =
    size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-xl' : 'text-base';

  return (
    <div className="inline-flex items-center gap-2.5 min-w-0">
      <MogescaMark size={iconSize} className="shadow-soft" />
      {!collapsed && (
        <div className="min-w-0">
          <span
            className={`block font-display font-extrabold tracking-tight leading-none ${titleSize} ${
              darkText ? 'text-white' : 'text-foreground'
            }`}
          >
            Mogesca
          </span>
          {subtitle && (
            <span
              className={`block text-[11px] truncate mt-0.5 leading-tight ${
                darkText ? 'text-slate-300' : 'text-text-muted'
              }`}
            >
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

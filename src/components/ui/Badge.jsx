'use client';

import { cn } from '@/utils/cn';

const TONES = {
  neutral: 'bg-white/[0.04] text-fg-muted border-white/[0.09]',
  accent: 'bg-white/[0.09] text-fg border-white/[0.15]',
  info: 'bg-info-soft text-info border-info/25',
  success: 'bg-success-soft text-success border-success/20',
  danger: 'bg-danger-soft text-danger border-danger/20',
  warning: 'bg-warning-soft text-warning border-warning/20',
};

const DOTS = {
  neutral: 'bg-fg-subtle',
  accent: 'bg-fg',
  info: 'bg-info',
  success: 'bg-success',
  danger: 'bg-danger',
  warning: 'bg-warning',
};

export function Badge({ tone = 'neutral', dot = true, className, children }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
        TONES[tone],
        className
      )}
    >
      {dot ? <span className={cn('h-1.5 w-1.5 rounded-full', DOTS[tone])} aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

export function SegmentedControl({ options, value, onChange, label, size = 'md', className }) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn('inline-flex items-center rounded-[10px] border border-line bg-elevated p-0.5', className)}
    >
      {options.map((option) => {
        const isActive = option.value === value;

        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={isActive}
            onClick={() => onChange(option.value)}
            className={cn(
              'rounded-lg font-medium transition-colors duration-150',
              size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-xs sm:text-[13px]',
              isActive ? 'bg-white/[0.1] text-fg' : 'text-fg-subtle hover:text-fg'
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

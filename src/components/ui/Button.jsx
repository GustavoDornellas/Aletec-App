'use client';

import { forwardRef } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/utils/cn';

const VARIANTS = {
  primary:
    'bg-accent text-accent-ink hover:bg-accent-hover border border-transparent',
  secondary:
    'bg-elevated text-fg border border-line hover:border-line-strong hover:bg-hover',
  ghost: 'bg-transparent text-fg-muted border border-transparent hover:bg-white/[0.06] hover:text-fg',
  danger: 'bg-danger text-[#0a0a0a] border border-transparent hover:brightness-110',
  'danger-ghost':
    'bg-transparent text-danger border border-transparent hover:bg-danger-soft',
  success: 'bg-success-soft text-success border border-success/20 hover:bg-success/20',
};

const SIZES = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-11 px-5 text-sm gap-2',
  icon: 'h-10 w-10 justify-center',
  'icon-sm': 'h-8 w-8 justify-center',
};

export const Button = forwardRef(function Button(
  {
    variant = 'secondary',
    size = 'md',
    loading = false,
    icon: Icon,
    className,
    children,
    disabled,
    type = 'button',
    ...props
  },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-[10px] font-semibold whitespace-nowrap transition-[background-color,border-color,color,transform,filter] duration-150 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-55',
        VARIANTS[variant],
        SIZES[size],
        className
      )}
      {...props}
    >
      {loading ? (
        <Loader2 size={size === 'sm' ? 14 : 16} className="animate-spin" aria-hidden="true" />
      ) : Icon ? (
        <Icon size={size === 'sm' || size === 'icon-sm' ? 14 : 16} aria-hidden="true" />
      ) : null}
      {children}
    </button>
  );
});

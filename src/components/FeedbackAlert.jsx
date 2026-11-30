'use client';

import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { cn } from '@/utils/cn';

export function FeedbackAlert({ feedback }) {
  if (!feedback) {
    return null;
  }

  const isError = feedback.type === 'error';
  const Icon = isError ? AlertCircle : CheckCircle2;

  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-3 rounded-xl border px-4 py-3.5 text-sm',
        isError ? 'border-danger/25 bg-danger-soft text-danger' : 'border-success/25 bg-success-soft text-success'
      )}
    >
      <Icon size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>{feedback.message}</span>
    </div>
  );
}

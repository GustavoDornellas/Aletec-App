'use client';

import { Loader2 } from 'lucide-react';

export function LoadingState({ message = 'Carregando...' }) {
  return (
    <div className="flex h-64 flex-col items-center justify-center gap-3" role="status">
      <Loader2 className="animate-spin text-accent" size={28} aria-hidden="true" />
      <p className="text-sm text-fg-subtle">{message}</p>
    </div>
  );
}

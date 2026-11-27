'use client';

import { useState } from 'react';
import { ArrowRight, Cpu } from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '@/components/AuthProvider';
import { FeedbackAlert } from '@/components/FeedbackAlert';
import { Button } from '@/components/ui/Button';

export function LoginForm() {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setErrorMessage('');
    setIsSubmitting(true);

    const response = await login(email, password);

    if (!response.success) {
      setErrorMessage(response.error.message);
    }

    setIsSubmitting(false);
  }

  const hasCredentialError = Boolean(errorMessage);

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className="w-full max-w-md rounded-2xl border border-line bg-card p-6 shadow-[0_24px_60px_rgba(0,0,0,0.45)] sm:p-8"
      >
        <div className="mb-7 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent text-white">
            <Cpu size={20} aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-fg">Aletec</h1>
            <p className="text-xs text-fg-subtle">Gestão comercial e controle de estoque</p>
          </div>
        </div>

        <div className="mb-6">
          <h2 className="text-xl font-semibold tracking-tight text-fg">Entrar na conta</h2>
          <p className="mt-1 text-sm text-fg-muted">
            Informe seu e-mail e senha para acessar a operação.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {errorMessage ? (
            <FeedbackAlert feedback={{ type: 'error', message: errorMessage }} />
          ) : null}

          <div>
            <label htmlFor="login-email" className="field-label">
              E-mail
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="field h-11"
              placeholder="voce@aletec.com.br"
              aria-invalid={hasCredentialError}
              required
            />
          </div>

          <div>
            <label htmlFor="login-password" className="field-label">
              Senha
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="field h-11"
              placeholder="Digite sua senha"
              aria-invalid={hasCredentialError}
              required
            />
          </div>

          <div className="pt-2">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={isSubmitting}
              className="w-full"
            >
              {isSubmitting ? (
                'Entrando...'
              ) : (
                <>
                  Acessar sistema
                  <ArrowRight size={16} aria-hidden="true" />
                </>
              )}
            </Button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

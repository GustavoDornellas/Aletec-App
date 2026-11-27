import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

/*
 * Utilitarios exclusivos de backend (Route Handlers em app/api/*).
 * NUNCA importe este arquivo em componentes client-side.
 */

export function getServerEnvStatus() {
  const supabaseUrl = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const supabaseAnonKey = Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const serviceRoleKey = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const mlAppId = Boolean(process.env.ML_APP_ID);
  const mlClientSecret = Boolean(process.env.ML_CLIENT_SECRET);
  const mlRedirectUri = Boolean(process.env.ML_REDIRECT_URI);
  const mlWebhookSecret = Boolean(process.env.ML_WEBHOOK_SECRET);

  return {
    supabaseReady: supabaseUrl && serviceRoleKey,
    oauthReady: supabaseUrl && serviceRoleKey && mlAppId && mlClientSecret && mlRedirectUri,
    missingVars: [
      !serviceRoleKey && 'SUPABASE_SERVICE_ROLE_KEY',
      !mlAppId && 'ML_APP_ID',
      !mlClientSecret && 'ML_CLIENT_SECRET',
      !mlRedirectUri && 'ML_REDIRECT_URI',
    ].filter(Boolean),
    optionalVars: [!mlWebhookSecret && 'ML_WEBHOOK_SECRET'].filter(Boolean),
  };
}

export function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error(
      'Defina NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY nas variaveis de ambiente do servidor.'
    );
  }

  return createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

/** Valida o token Bearer da sessao Supabase do operador logado. */
export async function requireAuthenticatedOperator(request) {
  const authHeader = request.headers.get('authorization') || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token) {
    return {
      user: null,
      errorResponse: jsonError('Sessão não informada. Faça login novamente.', 401, 'unauthorized'),
    };
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    return {
      user: null,
      errorResponse: jsonError('Supabase não configurado no servidor.', 500, 'supabase_not_configured'),
    };
  }

  const authClient = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await authClient.auth.getUser(token);

  if (error || !data?.user) {
    return {
      user: null,
      errorResponse: jsonError('Sessão inválida ou expirada.', 401, 'unauthorized'),
    };
  }

  return { user: data.user, errorResponse: null };
}

export function isMissingRelationError(error) {
  const message = `${error?.message ?? ''} ${error?.details ?? ''}`.toLowerCase();
  return (
    error?.code === '42P01' ||
    error?.code === 'PGRST205' ||
    message.includes('does not exist') ||
    message.includes('schema cache')
  );
}

export function jsonSuccess(data, message = '', status = 200) {
  return NextResponse.json({ success: true, data, message, error: null }, { status });
}

export function jsonError(message, status = 400, code = 'bad_request', details = null) {
  return NextResponse.json(
    {
      success: false,
      data: null,
      message: '',
      error: { message, code, ...(details ? { details } : {}) },
    },
    { status }
  );
}

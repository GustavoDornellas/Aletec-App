import { NextResponse } from 'next/server';
import { exchangeAuthorizationCode, mlFetch } from '@/lib/server/mlClient';
import { getSupabaseAdmin } from '@/lib/server/supabaseAdmin';

export const dynamic = 'force-dynamic';

const PKCE_COOKIE_NAME = 'aletec_ml_pkce';

function buildRedirect(request, params) {
  const target = new URL('/', request.url);
  target.searchParams.set('view', 'mercadolivre');

  Object.entries(params).forEach(([key, value]) => {
    if (value) {
      target.searchParams.set(key, value);
    }
  });

  const response = NextResponse.redirect(target);
  response.cookies.delete(PKCE_COOKIE_NAME);
  return response;
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const state = searchParams.get('state');
  const oauthError = searchParams.get('error');

  if (oauthError) {
    return buildRedirect(request, { ml_error: 'Autorização cancelada no Mercado Livre.' });
  }

  if (!code || !state) {
    return buildRedirect(request, { ml_error: 'Código de autorização inválido.' });
  }

  const rawCookie = request.cookies.get(PKCE_COOKIE_NAME)?.value;
  let stored = null;

  try {
    stored = rawCookie ? JSON.parse(rawCookie) : null;
  } catch {
    stored = null;
  }

  if (!stored?.state || stored.state !== state) {
    return buildRedirect(request, {
      ml_error: 'Sessão de autorização expirada ou inválida. Inicie a conexão novamente.',
    });
  }

  try {
    const tokenPayload = await exchangeAuthorizationCode({
      code,
      codeVerifier: stored.codeVerifier,
    });

    const profile = await mlFetch('/users/me', tokenPayload.access_token);
    const expiresAt = new Date(
      Date.now() + Number(tokenPayload.expires_in || 21600) * 1000
    ).toISOString();

    const supabaseAdmin = getSupabaseAdmin();
    const { error: upsertError } = await supabaseAdmin.from('ml_accounts').upsert(
      {
        ml_user_id: Number(profile.id || tokenPayload.user_id),
        nickname: profile.nickname || null,
        email: profile.email || null,
        site_id: profile.site_id || 'MLB',
        access_token: tokenPayload.access_token,
        refresh_token: tokenPayload.refresh_token,
        token_expires_at: expiresAt,
        scope: tokenPayload.scope || null,
      },
      { onConflict: 'ml_user_id' }
    );

    if (upsertError) {
      return buildRedirect(request, {
        ml_error: 'Não foi possível salvar a conexão no banco. Verifique a migration do Mercado Livre.',
      });
    }

    return buildRedirect(request, { ml: 'connected' });
  } catch (error) {
    return buildRedirect(request, {
      ml_error:
        error instanceof Error
          ? error.message
          : 'Erro ao concluir autenticação com o Mercado Livre.',
    });
  }
}

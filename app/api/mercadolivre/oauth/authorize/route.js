import { buildAuthorizeUrl, createPkceChallenge } from '@/lib/server/mlClient';
import {
  getServerEnvStatus,
  jsonError,
  jsonSuccess,
  requireAuthenticatedOperator,
} from '@/lib/server/supabaseAdmin';

export const dynamic = 'force-dynamic';

const PKCE_COOKIE_NAME = 'aletec_ml_pkce';

export async function POST(request) {
  const { errorResponse } = await requireAuthenticatedOperator(request);

  if (errorResponse) {
    return errorResponse;
  }

  const envStatus = getServerEnvStatus();

  if (!envStatus.oauthReady) {
    return jsonError(
      `Configure as variáveis de servidor antes de conectar: ${envStatus.missingVars.join(', ')}.`,
      400,
      'missing_env'
    );
  }

  try {
    const { state, codeVerifier, codeChallenge } = createPkceChallenge();
    const authorizeUrl = buildAuthorizeUrl({ state, codeChallenge });
    const response = jsonSuccess({ authorizeUrl });

    response.cookies.set(PKCE_COOKIE_NAME, JSON.stringify({ state, codeVerifier }), {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 600,
      path: '/',
    });

    return response;
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : 'Não foi possível iniciar a autorização OAuth.',
      500,
      'oauth_init_error'
    );
  }
}

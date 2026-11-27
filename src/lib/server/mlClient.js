import crypto from 'node:crypto';

const ML_AUTH_BASE_URL = 'https://auth.mercadolivre.com.br/authorization';
const ML_API_BASE_URL = 'https://api.mercadolibre.com';

export function getMlCredentials() {
  const appId = process.env.ML_APP_ID;
  const clientSecret = process.env.ML_CLIENT_SECRET;
  const redirectUri = process.env.ML_REDIRECT_URI;

  if (!appId || !clientSecret || !redirectUri) {
    throw new Error(
      'Credenciais do Mercado Livre ausentes. Configure ML_APP_ID, ML_CLIENT_SECRET e ML_REDIRECT_URI no servidor.'
    );
  }

  return { appId, clientSecret, redirectUri };
}

function base64Url(buffer) {
  return buffer
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

/** Gera state + PKCE (code_verifier e code_challenge S256). */
export function createPkceChallenge() {
  const state = base64Url(crypto.randomBytes(24));
  const codeVerifier = base64Url(crypto.randomBytes(48));
  const codeChallenge = base64Url(crypto.createHash('sha256').update(codeVerifier).digest());

  return { state, codeVerifier, codeChallenge };
}

export function buildAuthorizeUrl({ state, codeChallenge }) {
  const { appId, redirectUri } = getMlCredentials();
  const url = new URL(ML_AUTH_BASE_URL);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', appId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  return url.toString();
}

export async function exchangeAuthorizationCode({ code, codeVerifier }) {
  const { appId, clientSecret, redirectUri } = getMlCredentials();
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: appId,
    client_secret: clientSecret,
    code,
    redirect_uri: redirectUri,
    ...(codeVerifier ? { code_verifier: codeVerifier } : {}),
  });

  const response = await fetch(`${ML_API_BASE_URL}/oauth/token`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
    cache: 'no-store',
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok || !payload.access_token) {
    throw new Error(payload.message || payload.error_description || 'Falha ao obter token do Mercado Livre.');
  }

  return payload;
}

export async function refreshAccessToken(refreshToken) {
  const { appId, clientSecret } = getMlCredentials();
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    client_id: appId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
  });

  const response = await fetch(`${ML_API_BASE_URL}/oauth/token`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
    cache: 'no-store',
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok || !payload.access_token) {
    throw new Error(payload.message || 'Não foi possível renovar o token do Mercado Livre.');
  }

  return payload;
}

/** Garante um access_token valido, renovando-o quando faltar menos de 5 min para expirar. */
export async function ensureValidAccountToken(supabaseAdmin, account) {
  const expiresAtMs = new Date(account.token_expires_at).getTime();
  const bufferMs = 5 * 60 * 1000;

  if (Number.isFinite(expiresAtMs) && expiresAtMs - Date.now() > bufferMs) {
    return account.access_token;
  }

  const refreshed = await refreshAccessToken(account.refresh_token);
  const nextExpiresAt = new Date(Date.now() + Number(refreshed.expires_in || 21600) * 1000).toISOString();

  const { data, error } = await supabaseAdmin
    .from('ml_accounts')
    .update({
      access_token: refreshed.access_token,
      refresh_token: refreshed.refresh_token || account.refresh_token,
      token_expires_at: nextExpiresAt,
      scope: refreshed.scope || account.scope,
    })
    .eq('id', account.id)
    .select('*')
    .single();

  if (error) {
    throw new Error(`Falha ao persistir token renovado: ${error.message}`);
  }

  return data.access_token;
}

export async function mlFetch(path, accessToken, options = {}) {
  const url = path.startsWith('http') ? path : `${ML_API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
  const response = await fetch(url, {
    method: options.method || 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    cache: 'no-store',
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const error = new Error(payload?.message || payload?.error || `Erro HTTP ${response.status} na API do Mercado Livre.`);
    error.status = response.status;
    throw error;
  }

  return payload;
}

/**
 * Valida a assinatura HMAC `x-signature` enviada pelo Mercado Livre / Mercado Pago
 * quando ML_WEBHOOK_SECRET estiver configurado no ambiente.
 */
export function verifyWebhookSignature({ request, dataId }) {
  const secret = process.env.ML_WEBHOOK_SECRET;

  if (!secret) {
    return true;
  }

  const signatureHeader = request.headers.get('x-signature') || '';
  const requestId = request.headers.get('x-request-id') || '';

  if (!signatureHeader) {
    return false;
  }

  const parts = Object.fromEntries(
    signatureHeader
      .split(',')
      .map((piece) => piece.trim().split('='))
      .filter((pair) => pair.length === 2)
  );

  if (!parts.ts || !parts.v1) {
    return false;
  }

  const manifest = [
    dataId ? `id:${dataId};` : '',
    requestId ? `request-id:${requestId};` : '',
    `ts:${parts.ts};`,
  ].join('');

  const expected = crypto.createHmac('sha256', secret).update(manifest).digest('hex');
  const expectedBuf = Buffer.from(expected, 'hex');
  const receivedBuf = Buffer.from(parts.v1, 'hex');

  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

'use client';

import { getSupabaseClient } from '@/services/supabaseClient';
import { createErrorResponse, createSuccessResponse } from '@/utils/serviceResponse';

/*
 * Cliente da integracao com o Mercado Livre.
 * O frontend NUNCA recebe tokens do Mercado Livre: todas as chamadas passam
 * pelas rotas do servidor em app/api/mercadolivre/*, autenticadas com a sessao
 * do Supabase do operador.
 */

async function getAccessToken() {
  try {
    const supabase = getSupabaseClient();
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token || null;
  } catch {
    return null;
  }
}

async function request(path, { method = 'GET', body } = {}) {
  const token = await getAccessToken();

  if (!token) {
    return createErrorResponse('Sessao expirada. Entre novamente no sistema.', { code: 'unauthenticated' });
  }

  try {
    const response = await fetch(path, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });

    const payload = await response.json().catch(() => null);

    if (!response.ok || !payload?.success) {
      return createErrorResponse(
        payload?.error?.message || `Falha na comunicacao com o servidor (${response.status}).`,
        { code: payload?.error?.code || `http_${response.status}`, details: payload?.error?.details }
      );
    }

    return createSuccessResponse(payload.data, payload.message || '');
  } catch (error) {
    return createErrorResponse('Nao foi possivel conectar ao servidor da integracao.', {
      code: 'network_error',
      details: error instanceof Error ? error.message : String(error),
    });
  }
}

export function getMercadoLivreStatus() {
  return request('/api/mercadolivre/status');
}

export function startMercadoLivreConnection() {
  return request('/api/mercadolivre/oauth/authorize', { method: 'POST' });
}

export function disconnectMercadoLivre() {
  return request('/api/mercadolivre/status', { method: 'DELETE' });
}

export function listMercadoLivreListings() {
  return request('/api/mercadolivre/listings');
}

export function syncMercadoLivreListings() {
  return request('/api/mercadolivre/listings', { method: 'POST' });
}

export function linkMercadoLivreListing(listingId, { productId = null, unitId = null }) {
  return request('/api/mercadolivre/listings', {
    method: 'PATCH',
    body: { listingId, productId, unitId },
  });
}

export function reconcileMercadoLivre(days = 30) {
  return request('/api/mercadolivre/reconcile', { method: 'POST', body: { days } });
}

import {
  getServerEnvStatus,
  getSupabaseAdmin,
  isMissingRelationError,
  jsonError,
  jsonSuccess,
  requireAuthenticatedOperator,
} from '@/lib/server/supabaseAdmin';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const { errorResponse } = await requireAuthenticatedOperator(request);

  if (errorResponse) {
    return errorResponse;
  }

  const envStatus = getServerEnvStatus();

  if (!envStatus.supabaseReady) {
    return jsonSuccess({
      configured: false,
      connected: false,
      migrationPending: false,
      missingVars: envStatus.missingVars,
      optionalVars: envStatus.optionalVars,
      account: null,
      listings: { total: 0, active: 0, linked: 0 },
      events: [],
    });
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const { data: accounts, error: accountError } = await supabaseAdmin
      .from('ml_accounts')
      .select('id, ml_user_id, nickname, email, site_id, token_expires_at, last_sync_at, last_reconcile_at, updated_at')
      .order('updated_at', { ascending: false })
      .limit(1);

    if (accountError) {
      if (isMissingRelationError(accountError)) {
        return jsonSuccess({
          configured: envStatus.oauthReady,
          connected: false,
          migrationPending: true,
          missingVars: envStatus.missingVars,
          optionalVars: envStatus.optionalVars,
          account: null,
          listings: { total: 0, active: 0, linked: 0 },
          events: [],
        });
      }

      return jsonError('Não foi possível consultar o status do Mercado Livre.', 500, 'db_error');
    }

    const account = accounts?.[0] || null;

    if (!account) {
      return jsonSuccess({
        configured: envStatus.oauthReady,
        connected: false,
        migrationPending: false,
        missingVars: envStatus.missingVars,
        optionalVars: envStatus.optionalVars,
        account: null,
        listings: { total: 0, active: 0, linked: 0 },
        events: [],
      });
    }

    const [{ data: listings }, { data: events }] = await Promise.all([
      supabaseAdmin
        .from('ml_listings')
        .select('id, status, product_id, unit_id')
        .eq('ml_user_id', account.ml_user_id),
      supabaseAdmin
        .from('ml_webhook_events')
        .select('id, topic, resource, status, summary, error_message, received_at, processed_at')
        .order('received_at', { ascending: false })
        .limit(10),
    ]);

    const safeListings = listings || [];

    return jsonSuccess({
      configured: envStatus.oauthReady,
      connected: true,
      migrationPending: false,
      missingVars: envStatus.missingVars,
      optionalVars: envStatus.optionalVars,
      account: {
        mlUserId: account.ml_user_id,
        nickname: account.nickname,
        email: account.email,
        siteId: account.site_id,
        lastSyncAt: account.last_sync_at,
        lastReconcileAt: account.last_reconcile_at,
      },
      listings: {
        total: safeListings.length,
        active: safeListings.filter((item) => item.status === 'active').length,
        linked: safeListings.filter((item) => item.product_id || item.unit_id).length,
      },
      events: (events || []).map((event) => ({
        id: event.id,
        topic: event.topic,
        resource: event.resource,
        status: event.status,
        summary: event.summary,
        errorMessage: event.error_message,
        receivedAt: event.received_at,
        processedAt: event.processed_at,
      })),
    });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : 'Erro ao carregar status da integração.',
      500,
      'internal_error'
    );
  }
}

export async function DELETE(request) {
  const { errorResponse } = await requireAuthenticatedOperator(request);

  if (errorResponse) {
    return errorResponse;
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const { error } = await supabaseAdmin.from('ml_accounts').delete().neq('ml_user_id', 0);

    if (error) {
      return jsonError('Não foi possível desconectar a conta do Mercado Livre.', 500, 'db_error');
    }

    return jsonSuccess({ disconnected: true }, 'Conta do Mercado Livre desconectada.');
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : 'Erro ao desconectar conta.',
      500,
      'internal_error'
    );
  }
}

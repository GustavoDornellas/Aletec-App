import crypto from 'node:crypto';
import { verifyWebhookSignature } from '@/lib/server/mlClient';
import {
  getActiveMlAccount,
  processVerifiedClaim,
  processVerifiedItem,
  processVerifiedOrder,
} from '@/lib/server/mlSync';
import { getSupabaseAdmin, jsonError, jsonSuccess } from '@/lib/server/supabaseAdmin';

export const dynamic = 'force-dynamic';

function extractResourceId(resource) {
  const match = String(resource || '').match(/\/([^/?#]+)(?:\?.*)?$/);
  return match ? match[1] : '';
}

function buildEventKey(payload) {
  if (payload?._id) {
    return String(payload._id);
  }

  const raw = `${payload?.topic || payload?.type || 'unknown'}:${payload?.resource || payload?.data?.id || ''}:${payload?.sent || ''}`;
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export async function POST(request) {
  const payload = await request.json().catch(() => null);

  if (!payload || typeof payload !== 'object') {
    return jsonError('Payload de notificação inválido.', 400, 'invalid_payload');
  }

  const topic = String(payload.topic || payload.type || '').trim();
  const resource = String(payload.resource || payload.data?.id || '').trim();
  const resourceId = extractResourceId(resource) || String(payload.data?.id || '');

  if (!verifyWebhookSignature({ request, dataId: resourceId })) {
    return jsonError('Assinatura de webhook inválida.', 401, 'invalid_signature');
  }

  if (!topic || !resource) {
    return jsonSuccess({ ignored: true }, 'Notificação sem tópico ou recurso.');
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const eventKey = buildEventKey(payload);

    // Idempotencia: se o evento ja foi processado com sucesso, encerra imediatamente.
    const { data: existingEvent } = await supabaseAdmin
      .from('ml_webhook_events')
      .select('id, status, attempts')
      .eq('event_key', eventKey)
      .maybeSingle();

    if (existingEvent?.status === 'processed') {
      return jsonSuccess({ duplicate: true }, 'Evento já processado anteriormente.');
    }

    const { data: eventRow } = await supabaseAdmin
      .from('ml_webhook_events')
      .upsert(
        {
          event_key: eventKey,
          topic,
          resource,
          ml_user_id: payload.user_id ? Number(payload.user_id) : null,
          status: 'pending',
          attempts: existingEvent ? existingEvent.attempts + 1 : Number(payload.attempts) || 1,
          payload,
          received_at: new Date().toISOString(),
        },
        { onConflict: 'event_key' }
      )
      .select('id')
      .single();

    const account = await getActiveMlAccount(
      supabaseAdmin,
      payload.user_id ? Number(payload.user_id) : null
    );

    if (!account) {
      await supabaseAdmin
        .from('ml_webhook_events')
        .update({
          status: 'ignored',
          summary: 'Conta do Mercado Livre não conectada.',
          processed_at: new Date().toISOString(),
        })
        .eq('id', eventRow.id);

      return jsonSuccess({ ignored: true });
    }

    try {
      let result = { action: 'ignored', reason: `Tópico ${topic} não monitorado.` };

      if (topic === 'orders_v2' || topic === 'orders') {
        result = await processVerifiedOrder(supabaseAdmin, account, resourceId);
      } else if (topic === 'claims' || topic === 'post_purchase') {
        result = await processVerifiedClaim(supabaseAdmin, account, resourceId);
      } else if (topic === 'items') {
        result = await processVerifiedItem(supabaseAdmin, account, resourceId);
      }

      const finalStatus = result.action === 'ignored' ? 'ignored' : 'processed';

      await supabaseAdmin
        .from('ml_webhook_events')
        .update({
          status: finalStatus,
          summary: result.reason || result.action,
          error_message: null,
          processed_at: new Date().toISOString(),
        })
        .eq('id', eventRow.id);

      return jsonSuccess(result);
    } catch (processingError) {
      await supabaseAdmin
        .from('ml_webhook_events')
        .update({
          status: 'error',
          error_message:
            processingError instanceof Error
              ? processingError.message
              : String(processingError),
          processed_at: new Date().toISOString(),
        })
        .eq('id', eventRow.id);

      return jsonError('Falha ao verificar recurso na API do Mercado Livre.', 500, 'processing_error');
    }
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : 'Erro interno no receptor de webhook.',
      500,
      'internal_error'
    );
  }
}

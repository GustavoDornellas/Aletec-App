import { getActiveMlAccount, reconcileAccountActivity } from '@/lib/server/mlSync';
import {
  getSupabaseAdmin,
  jsonError,
  jsonSuccess,
  requireAuthenticatedOperator,
} from '@/lib/server/supabaseAdmin';

export const dynamic = 'force-dynamic';

async function executeReconciliation(days = 30) {
  const supabaseAdmin = getSupabaseAdmin();
  const account = await getActiveMlAccount(supabaseAdmin);

  if (!account) {
    return jsonError('Nenhuma conta do Mercado Livre conectada.', 400, 'not_connected');
  }

  const summary = await reconcileAccountActivity(supabaseAdmin, account, days);

  return jsonSuccess(
    summary,
    `Reconciliação concluída: ${summary.checkedOrders} pedido(s) verificado(s), ${summary.createdSales} nova(s) venda(s).`
  );
}

/** Acionado manualmente pelo operador na tela do Mercado Livre. */
export async function POST(request) {
  const { errorResponse } = await requireAuthenticatedOperator(request);

  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = await request.json().catch(() => ({}));
    return await executeReconciliation(body.days || 30);
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : 'Não foi possível executar a reconciliação.',
      500,
      'reconcile_error'
    );
  }
}

/** Compativel com agendamento automatico (ex.: Vercel Cron com CRON_SECRET). */
export async function GET(request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get('authorization') || '';

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return jsonError('Não autorizado.', 401, 'unauthorized');
  }

  try {
    return await executeReconciliation(7);
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : 'Falha na reconciliação agendada.',
      500,
      'reconcile_error'
    );
  }
}

import { ensureValidAccountToken, mlFetch } from '@/lib/server/mlClient';
import { calculateNetFromGross } from '@/utils/validateSale';
import {
  RETURN_STATUS_CANCELED,
  RETURN_STATUS_CONFIRMED,
  RETURN_STATUS_REQUESTED,
  SALE_ORIGIN_MERCADO_LIVRE,
  UNIT_STATUS_ANNOUNCED,
  UNIT_STATUS_IN_STOCK,
} from '@/utils/produtoConstants';

function toIsoDate(value, fallback = new Date()) {
  const parsed = value ? new Date(value) : fallback;
  const valid = Number.isNaN(parsed.getTime()) ? fallback : parsed;
  return valid.toISOString().slice(0, 10);
}

export async function getActiveMlAccount(supabaseAdmin, mlUserId = null) {
  let query = supabaseAdmin.from('ml_accounts').select('*').order('updated_at', { ascending: false }).limit(1);

  if (mlUserId) {
    query = supabaseAdmin.from('ml_accounts').select('*').eq('ml_user_id', mlUserId).limit(1);
  }

  const { data, error } = await query;

  if (error) {
    throw error;
  }

  return data?.[0] || null;
}

/**
 * Sincroniza os anuncios publicados da conta Mercado Livre conectada.
 * Caso o vendedor informe o SN no SKU (`seller_custom_field`), faz sugestao/vinculo
 * automatico quando encontra correspondencia unica em `units` ou `products`.
 */
export async function syncAccountListings(supabaseAdmin, account) {
  const accessToken = await ensureValidAccountToken(supabaseAdmin, account);
  const itemIds = [];
  let offset = 0;
  const limit = 50;

  while (offset < 250) {
    const search = await mlFetch(
      `/users/${account.ml_user_id}/items/search?limit=${limit}&offset=${offset}`,
      accessToken
    );
    const results = Array.isArray(search?.results) ? search.results : [];
    itemIds.push(...results);

    if (results.length < limit) {
      break;
    }

    offset += limit;
  }

  const uniqueItemIds = [...new Set(itemIds)];
  const items = [];

  for (let index = 0; index < uniqueItemIds.length; index += 20) {
    const chunk = uniqueItemIds.slice(index, index + 20);
    const batch = await mlFetch(`/items?ids=${chunk.join(',')}`, accessToken);

    if (Array.isArray(batch)) {
      batch.forEach((entry) => {
        if (entry?.code === 200 && entry.body?.id) {
          items.push(entry.body);
        }
      });
    }
  }

  const [{ data: existingListings }, { data: units }, { data: products }] = await Promise.all([
    supabaseAdmin.from('ml_listings').select('*').eq('ml_user_id', account.ml_user_id),
    supabaseAdmin.from('units').select('id, product_id, sn, status'),
    supabaseAdmin.from('products').select('id, pn'),
  ]);

  const existingByItemId = new Map((existingListings || []).map((row) => [row.ml_item_id, row]));
  const unitBySn = new Map();
  (units || []).forEach((unit) => {
    const key = String(unit.sn || '').trim().toLowerCase();

    if (key && !unitBySn.has(key)) {
      unitBySn.set(key, unit);
    }
  });
  const productByPn = new Map(
    (products || []).map((product) => [String(product.pn || '').trim().toLowerCase(), product])
  );

  const nowIso = new Date().toISOString();
  const rowsToUpsert = items.map((item) => {
    const current = existingByItemId.get(item.id);
    const customSku = String(item.seller_custom_field || '').trim();
    const skuKey = customSku.toLowerCase();

    let unitId = current?.unit_id || null;
    let productId = current?.product_id || null;

    if (!unitId && !productId && skuKey) {
      const matchedUnit = unitBySn.get(skuKey);
      const matchedProduct = productByPn.get(skuKey);

      if (matchedUnit) {
        unitId = matchedUnit.id;
        productId = matchedUnit.product_id;
      } else if (matchedProduct) {
        productId = matchedProduct.id;
      }
    }

    return {
      ml_item_id: item.id,
      ml_user_id: account.ml_user_id,
      product_id: productId,
      unit_id: unitId,
      title: item.title || item.id,
      price: Number(item.price) || 0,
      available_quantity: Number(item.available_quantity) || 0,
      sold_quantity: Number(item.sold_quantity) || 0,
      status: item.status || 'active',
      permalink: item.permalink || null,
      thumbnail: item.secure_thumbnail || item.thumbnail || null,
      seller_custom_field: customSku || null,
      last_synced_at: nowIso,
    };
  });

  if (rowsToUpsert.length > 0) {
    const { error: upsertError } = await supabaseAdmin
      .from('ml_listings')
      .upsert(rowsToUpsert, { onConflict: 'ml_item_id' });

    if (upsertError) {
      throw upsertError;
    }

    // Unidades em estoque vinculadas a anuncios ativos passam para `available` (Anunciada).
    const activeUnitIds = rowsToUpsert
      .filter((row) => row.unit_id && row.status === 'active' && row.available_quantity > 0)
      .map((row) => row.unit_id);

    if (activeUnitIds.length > 0) {
      await supabaseAdmin
        .from('units')
        .update({ status: UNIT_STATUS_ANNOUNCED })
        .in('id', activeUnitIds)
        .eq('status', UNIT_STATUS_IN_STOCK);
    }
  }

  await supabaseAdmin
    .from('ml_accounts')
    .update({ last_sync_at: nowIso })
    .eq('id', account.id);

  return { synced: rowsToUpsert.length };
}

async function resolveTargetUnitForOrder(supabaseAdmin, mlItemId) {
  const { data: listing } = await supabaseAdmin
    .from('ml_listings')
    .select('*')
    .eq('ml_item_id', mlItemId)
    .maybeSingle();

  if (!listing) {
    return { listing: null, unit: null };
  }

  if (listing.unit_id) {
    const { data: directUnit } = await supabaseAdmin
      .from('units')
      .select('*')
      .eq('id', listing.unit_id)
      .maybeSingle();

    if (directUnit && [UNIT_STATUS_ANNOUNCED, UNIT_STATUS_IN_STOCK].includes(directUnit.status)) {
      return { listing, unit: directUnit };
    }
  }

  if (listing.product_id) {
    // Prioriza unidade marcada como Anunciada, depois Em estoque.
    const { data: candidates } = await supabaseAdmin
      .from('units')
      .select('*')
      .eq('product_id', listing.product_id)
      .in('status', [UNIT_STATUS_ANNOUNCED, UNIT_STATUS_IN_STOCK])
      .order('updated_at', { ascending: true })
      .limit(5);

    const announced = (candidates || []).find((unit) => unit.status === UNIT_STATUS_ANNOUNCED);
    return { listing, unit: announced || candidates?.[0] || null };
  }

  return { listing, unit: null };
}

/**
 * Consulta um pedido diretamente na API oficial do Mercado Livre (`GET /orders/{id}`)
 * e registra/atualiza a venda no Aletec somente apos verificacao oficial.
 */
export async function processVerifiedOrder(supabaseAdmin, account, orderId) {
  const accessToken = await ensureValidAccountToken(supabaseAdmin, account);
  const order = await mlFetch(`/orders/${orderId}`, accessToken);

  if (!order?.id) {
    return { action: 'ignored', reason: 'Pedido inválido na API.' };
  }

  const externalOrderId = String(order.id);
  const { data: existingSale } = await supabaseAdmin
    .from('sales')
    .select('*')
    .eq('external_order_id', externalOrderId)
    .maybeSingle();

  // Se o pedido foi cancelado apos venda ja registrada no Aletec, registra/confirma devolucao.
  if (order.status === 'cancelled' && existingSale) {
    await supabaseAdmin.from('returns').upsert(
      {
        sale_id: existingSale.id,
        status: RETURN_STATUS_CONFIRMED,
        teve_custo: false,
        valor_prejuizo: 0,
        motivo: 'Pedido cancelado/estornado no Mercado Livre',
        data_devolucao: toIsoDate(order.date_closed || new Date()),
        external_claim_id: `cancel-${externalOrderId}`,
      },
      { onConflict: 'sale_id' }
    );

    return { action: 'order_cancelled_return_confirmed', orderId: externalOrderId };
  }

  if (order.status !== 'paid') {
    return { action: 'ignored', reason: `Pedido em status ${order.status}` };
  }

  const firstItem = order.order_items?.[0];
  const mlItemId = firstItem?.item?.id;
  const grossAmount =
    Number(order.total_amount) ||
    Number(firstItem?.unit_price || 0) * Number(firstItem?.quantity || 1);
  const saleFee = Number(firstItem?.sale_fee || 0) * Number(firstItem?.quantity || 1);

  // Tenta obter valores e datas reais de liberacao a partir do pagamento aprovado;
  // caso o pedido nao detalhe taxa nem pagamento, aplica a taxa padrao de 13% do ML.
  let netAmount = saleFee > 0 ? Math.max(0, grossAmount - saleFee) : calculateNetFromGross(grossAmount);
  let expectedReceiptDate = null;
  let receiptDate = null;

  const approvedPayment = (order.payments || []).find((payment) => payment.status === 'approved');

  if (approvedPayment?.id) {
    try {
      const paymentDetail = await mlFetch(`/v1/payments/${approvedPayment.id}`, accessToken);
      const netReceived = Number(paymentDetail?.transaction_details?.net_received_amount);

      if (Number.isFinite(netReceived) && netReceived >= 0) {
        netAmount = netReceived;
      }

      if (paymentDetail?.money_release_date) {
        const releaseDateKey = toIsoDate(paymentDetail.money_release_date);

        if (paymentDetail.money_release_status === 'released') {
          receiptDate = releaseDateKey;
        } else {
          expectedReceiptDate = releaseDateKey;
        }
      }
    } catch {
      // Caso o escopo da aplicacao nao inclua /v1/payments, mantem o calculo via sale_fee.
    }
  }

  const saleDate = toIsoDate(order.date_closed || order.date_created);

  if (existingSale) {
    await supabaseAdmin
      .from('sales')
      .update({
        valor_vendido: grossAmount,
        valor_liquido: netAmount,
        previsao_recebimento: expectedReceiptDate ?? existingSale.previsao_recebimento,
        data_recebimento: receiptDate ?? existingSale.data_recebimento,
      })
      .eq('id', existingSale.id);

    return { action: 'sale_updated', orderId: externalOrderId };
  }

  if (!mlItemId) {
    return { action: 'ignored', reason: 'Pedido sem item associado.' };
  }

  const { unit } = await resolveTargetUnitForOrder(supabaseAdmin, mlItemId);

  if (!unit) {
    return {
      action: 'ignored',
      reason: `Anúncio ${mlItemId} ainda não possui unidade disponível vinculada no Aletec.`,
    };
  }

  const { error: insertError } = await supabaseAdmin.from('sales').insert({
    unit_id: unit.id,
    valor_vendido: grossAmount,
    valor_liquido: netAmount,
    data_venda: saleDate,
    previsao_recebimento: expectedReceiptDate,
    data_recebimento: receiptDate,
    origem: SALE_ORIGIN_MERCADO_LIVRE,
    external_order_id: externalOrderId,
    observacao: `Pedido ML #${externalOrderId} (${mlItemId})`,
  });

  if (insertError) {
    throw insertError;
  }

  return { action: 'sale_created', orderId: externalOrderId, unitId: unit.id };
}

/**
 * Consulta uma reclamacao/devolucao na API oficial e diferencia solicitacao
 * em andamento (`requested`) de devolucao efetivamente confirmada (`confirmed`).
 */
export async function processVerifiedClaim(supabaseAdmin, account, claimId) {
  const accessToken = await ensureValidAccountToken(supabaseAdmin, account);
  const claim = await mlFetch(`/post-purchase/v1/claims/${claimId}`, accessToken);

  if (!claim?.id || !claim?.resource_id) {
    return { action: 'ignored', reason: 'Reclamação sem pedido associado.' };
  }

  const externalOrderId = String(claim.resource_id);
  const { data: sale } = await supabaseAdmin
    .from('sales')
    .select('*')
    .eq('external_order_id', externalOrderId)
    .maybeSingle();

  if (!sale) {
    return { action: 'ignored', reason: `Pedido #${externalOrderId} não registrado no Aletec.` };
  }

  let returnStatus = RETURN_STATUS_REQUESTED;

  if (claim.status === 'closed') {
    const benefitedBuyer =
      claim.resolution?.benefited?.includes?.('complainant') ||
      claim.resolution?.reason === 'return_ finalized' ||
      claim.resolution?.applied_coverage === false;

    returnStatus = benefitedBuyer ? RETURN_STATUS_CONFIRMED : RETURN_STATUS_CANCELED;
  }

  if (claim.related_entities?.includes?.('return')) {
    try {
      const claimReturn = await mlFetch(`/post-purchase/v2/claims/${claim.id}/returns`, accessToken);

      if (['delivered', 'closed', 'refunded'].includes(claimReturn?.status)) {
        returnStatus = RETURN_STATUS_CONFIRMED;
      } else if (['cancelled', 'expired'].includes(claimReturn?.status)) {
        returnStatus = RETURN_STATUS_CANCELED;
      }
    } catch {
      // Mantem avaliacao da claim principal quando endpoint v2 de retorno nao se aplica.
    }
  }

  const { error } = await supabaseAdmin.from('returns').upsert(
    {
      sale_id: sale.id,
      status: returnStatus,
      motivo: claim.reason_id
        ? `Mercado Livre (${claim.reason_id})`
        : 'Solicitação aberta no Mercado Livre',
      data_devolucao: toIsoDate(claim.date_created),
      external_claim_id: String(claim.id),
      observacao: `Reclamação ML #${claim.id} — status ${claim.status}`,
    },
    { onConflict: 'sale_id' }
  );

  if (error) {
    throw error;
  }

  return { action: `return_${returnStatus}`, claimId: String(claim.id) };
}

export async function processVerifiedItem(supabaseAdmin, account, itemId) {
  const accessToken = await ensureValidAccountToken(supabaseAdmin, account);
  const item = await mlFetch(`/items/${itemId}`, accessToken);

  if (!item?.id) {
    return { action: 'ignored', reason: 'Anúncio não encontrado.' };
  }

  await supabaseAdmin.from('ml_listings').upsert(
    {
      ml_item_id: item.id,
      ml_user_id: account.ml_user_id,
      title: item.title || item.id,
      price: Number(item.price) || 0,
      available_quantity: Number(item.available_quantity) || 0,
      sold_quantity: Number(item.sold_quantity) || 0,
      status: item.status || 'active',
      permalink: item.permalink || null,
      thumbnail: item.secure_thumbnail || item.thumbnail || null,
      seller_custom_field: item.seller_custom_field || null,
      last_synced_at: new Date().toISOString(),
    },
    { onConflict: 'ml_item_id' }
  );

  return { action: 'item_synced', itemId: item.id };
}

/**
 * Reconciliacao periodica: consulta pedidos e reclamacoes recentes para recuperar
 * eventuais webhooks perdidos.
 */
export async function reconcileAccountActivity(supabaseAdmin, account, days = 30) {
  const accessToken = await ensureValidAccountToken(supabaseAdmin, account);
  const safeDays = Math.min(90, Math.max(1, Number(days) || 30));
  const fromDate = new Date(Date.now() - safeDays * 86400000).toISOString();

  await syncAccountListings(supabaseAdmin, account);

  const ordersSearch = await mlFetch(
    `/orders/search?seller=${account.ml_user_id}&order.date_created.from=${encodeURIComponent(fromDate)}&sort=date_desc&limit=50`,
    accessToken
  );

  const orders = Array.isArray(ordersSearch?.results) ? ordersSearch.results : [];
  let createdSales = 0;
  let updatedSales = 0;

  for (const orderSummary of orders) {
    if (!orderSummary?.id) {
      continue;
    }

    const result = await processVerifiedOrder(supabaseAdmin, account, orderSummary.id);

    if (result.action === 'sale_created') {
      createdSales += 1;
    } else if (result.action === 'sale_updated') {
      updatedSales += 1;
    }
  }

  let syncedClaims = 0;

  try {
    const claimsSearch = await mlFetch(
      `/post-purchase/v1/claims/search?player_role=respondent&player_user_id=${account.ml_user_id}&limit=30`,
      accessToken
    );
    const claims = Array.isArray(claimsSearch?.data) ? claimsSearch.data : [];

    for (const claimSummary of claims) {
      if (!claimSummary?.id) {
        continue;
      }

      const result = await processVerifiedClaim(supabaseAdmin, account, claimSummary.id);

      if (result.action?.startsWith('return_')) {
        syncedClaims += 1;
      }
    }
  } catch {
    // Conta sem claims ou sem permissao especifica de claims continua com os pedidos sincronizados.
  }

  const nowIso = new Date().toISOString();
  await supabaseAdmin
    .from('ml_accounts')
    .update({ last_reconcile_at: nowIso, last_sync_at: nowIso })
    .eq('id', account.id);

  return {
    checkedOrders: orders.length,
    createdSales,
    updatedSales,
    syncedClaims,
  };
}

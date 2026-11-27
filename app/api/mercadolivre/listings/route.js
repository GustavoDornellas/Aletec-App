import { getActiveMlAccount, syncAccountListings } from '@/lib/server/mlSync';
import {
  getSupabaseAdmin,
  isMissingRelationError,
  jsonError,
  jsonSuccess,
  requireAuthenticatedOperator,
} from '@/lib/server/supabaseAdmin';
import { UNIT_STATUS_ANNOUNCED, UNIT_STATUS_IN_STOCK } from '@/utils/produtoConstants';

export const dynamic = 'force-dynamic';

function mapListing(row) {
  return {
    id: row.id,
    mlItemId: row.ml_item_id,
    mlUserId: row.ml_user_id,
    productId: row.product_id,
    unitId: row.unit_id,
    title: row.title,
    price: Number(row.price) || 0,
    availableQuantity: Number(row.available_quantity) || 0,
    soldQuantity: Number(row.sold_quantity) || 0,
    status: row.status,
    permalink: row.permalink,
    thumbnail: row.thumbnail,
    sellerCustomField: row.seller_custom_field,
    lastSyncedAt: row.last_synced_at,
  };
}

export async function GET(request) {
  const { errorResponse } = await requireAuthenticatedOperator(request);

  if (errorResponse) {
    return errorResponse;
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const { data, error } = await supabaseAdmin
      .from('ml_listings')
      .select('*')
      .order('status', { ascending: true })
      .order('updated_at', { ascending: false });

    if (error) {
      if (isMissingRelationError(error)) {
        return jsonSuccess([]);
      }

      return jsonError('Não foi possível listar os anúncios.', 500, 'db_error');
    }

    return jsonSuccess((data || []).map(mapListing));
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : 'Erro ao consultar anúncios.',
      500,
      'internal_error'
    );
  }
}

export async function POST(request) {
  const { errorResponse } = await requireAuthenticatedOperator(request);

  if (errorResponse) {
    return errorResponse;
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const account = await getActiveMlAccount(supabaseAdmin);

    if (!account) {
      return jsonError('Conecte uma conta do Mercado Livre antes de sincronizar.', 400, 'not_connected');
    }

    const result = await syncAccountListings(supabaseAdmin, account);
    return jsonSuccess(result, `${result.synced} anúncio(s) sincronizado(s) com sucesso.`);
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : 'Não foi possível sincronizar os anúncios.',
      500,
      'sync_error'
    );
  }
}

export async function PATCH(request) {
  const { errorResponse } = await requireAuthenticatedOperator(request);

  if (errorResponse) {
    return errorResponse;
  }

  try {
    const body = await request.json().catch(() => ({}));
    const { listingId, productId = null, unitId = null } = body;

    if (!listingId) {
      return jsonError('Informe o anúncio a vincular.', 400, 'validation_error');
    }

    const supabaseAdmin = getSupabaseAdmin();
    const { data: previousListing } = await supabaseAdmin
      .from('ml_listings')
      .select('*')
      .eq('id', listingId)
      .maybeSingle();

    if (!previousListing) {
      return jsonError('Anúncio não encontrado.', 404, 'not_found');
    }

    let resolvedProductId = productId || null;

    if (unitId) {
      const { data: targetUnit } = await supabaseAdmin
        .from('units')
        .select('id, product_id, status')
        .eq('id', unitId)
        .maybeSingle();

      if (!targetUnit) {
        return jsonError('Unidade física não encontrada.', 404, 'unit_not_found');
      }

      resolvedProductId = targetUnit.product_id;

      if (
        previousListing.status === 'active' &&
        previousListing.available_quantity > 0 &&
        targetUnit.status === UNIT_STATUS_IN_STOCK
      ) {
        await supabaseAdmin
          .from('units')
          .update({ status: UNIT_STATUS_ANNOUNCED })
          .eq('id', targetUnit.id);
      }
    }

    // Se havia outra unidade vinculada apenas a este anuncio e foi desvinculada, retorna-a para Em estoque.
    if (previousListing.unit_id && previousListing.unit_id !== unitId) {
      await supabaseAdmin
        .from('units')
        .update({ status: UNIT_STATUS_IN_STOCK })
        .eq('id', previousListing.unit_id)
        .eq('status', UNIT_STATUS_ANNOUNCED);
    }

    const { data: updated, error } = await supabaseAdmin
      .from('ml_listings')
      .update({
        product_id: resolvedProductId,
        unit_id: unitId || null,
      })
      .eq('id', listingId)
      .select('*')
      .single();

    if (error) {
      return jsonError('Não foi possível salvar o vínculo do anúncio.', 500, 'db_error');
    }

    return jsonSuccess(
      mapListing(updated),
      unitId || resolvedProductId
        ? 'Anúncio vinculado ao estoque com sucesso.'
        : 'Vínculo removido do anúncio.'
    );
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : 'Erro ao atualizar vínculo do anúncio.',
      500,
      'internal_error'
    );
  }
}

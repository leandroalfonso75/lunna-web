type ApiFn = (path: string, options?: Record<string, unknown>) => Promise<any>

/** Conector Shopee (17/12/2026): lojas conectadas, conexão (OAuth) e anúncios lidos da Shopee. */
export interface ShopeeShop {
  id: string; shop_id: number; name: string; region: string | null; env: 'sandbox' | 'live'
  status: 'active' | 'reauth_required'; items: number; items_synced_at: string | null; last_error: string | null; connected_at: string
}
export interface ShopeeShopsResponse { configured: boolean; env: string; shops: ShopeeShop[] }
export interface ShopeeItem { item_id: number; name: string; sku: string | null; status: string; price: number | null; original_price: number | null; stock: number | null; category_id: number | null; image_url: string | null; has_model: boolean }
export interface ShopeeItemsResponse { shop: ShopeeShop; total: number; page: number; per_page: number; items: ShopeeItem[] }
export interface AdminShopee { shopee: { partner_id: string | null; key_hint: string | null; env: 'sandbox' | 'live'; configured: boolean; redirect_url: string; shops: number } }

export function createShopeeClient(api: ApiFn) {
  return {
    list(): Promise<ShopeeShopsResponse> { return api('/api/shopee_shops') },
    authorize(): Promise<{ url: string }> { return api('/api/shopee_shops/authorize', { method: 'POST' }) },
    connect(code: string, shopId: string, state: string): Promise<{ shop: ShopeeShop }> {
      return api('/api/shopee_shops/connect', { method: 'POST', body: { code, shop_id: shopId, state } })
    },
    sync(id: string): Promise<{ queued: boolean }> { return api(`/api/shopee_shops/${id}/sync`, { method: 'POST' }) },
    remove(id: string): Promise<void> { return api(`/api/shopee_shops/${id}`, { method: 'DELETE' }) },
    items(id: string, q = '', page = 1): Promise<ShopeeItemsResponse> { return api(`/api/shopee_shops/${id}/items`, { query: { q, page } }) },
    adminGet(): Promise<AdminShopee> { return api('/api/admin/shopee') },
    adminSave(body: { shopee_partner_id?: string; shopee_partner_key?: string; remove_shopee_partner_key?: boolean; shopee_env?: string }): Promise<AdminShopee> {
      return api('/api/admin/shopee', { method: 'PATCH', body })
    }
  }
}
export type ShopeeClient = ReturnType<typeof createShopeeClient>

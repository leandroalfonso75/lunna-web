/** Estoque no anúncio do Mercado Livre (GET/PATCH /api/stock_sync). source: quem manda no número (Lunna ou ERP). */
export interface StockPlanRow { item_id: string; variation_id: number | null; title: string; sku: string; current: number; target: number; source: 'lunna' | 'erp'; paused: boolean }
export interface StockLogRow { item_id: string; variation_id: number | null; sku: string | null; before: number | null; after: number; reason: string | null; ok: boolean; error: string | null; created_at: string }
export interface StockSyncPayload {
  enabled: boolean; erp: boolean; reactivate: boolean; simulated: boolean
  listings: number; erp_listings: number; plan: StockPlanRow[]
  erp_preview: StockPlanRow[] | null; reactivate_preview: StockPlanRow[] | null
  log: StockLogRow[]; updated?: number
}

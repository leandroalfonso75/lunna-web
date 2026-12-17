type ApiFn = (path: string, options?: Record<string, unknown>) => Promise<any>

/** Calculadora de Preços (menu Geral, 17/12/2026): leituras e cálculo na API (`/api/price_calculator`). */
export interface CalcChannel { key: string; label: string; account_id: string; nickname: string; tax_pct: number; fixed_expenses_pct: number; min_margin_pct: number | null; max_margin_pct: number | null }
export interface CalcContext { channels: CalcChannel[]; other_channels: { key: string; label: string; connected?: boolean; shops?: string[] }[]; listing_types: { value: string; label: string }[] }
export interface CalcCategory { id: string; name: string; path: string }
export interface CalcSearchResult { kind: 'anuncio' | 'produto'; id: string; title: string; sku: string | null; thumbnail: string | null; price: number | null }
export interface CalcPrefill { title: string; sku: string | null; item_id?: string; account_id?: string; price: number | null; listing_type: string | null; cost: number | null; category: CalcCategory | null; weight_kg: number | null; height: number | null; width: number | null; length: number | null }
export interface CalcPart { amount: number; source: string; missing?: boolean; pct?: number; fixed?: number; discount_pct?: number | null }
export interface CalcResult {
  price: number; fee: CalcPart; shipping: CalcPart; tax: number; fixed_expenses: number; cost: number
  profit_before_ads: number; margin_before_ads_pct: number; ads: number; profit_after_ads: number; margin_after_ads_pct: number; below_min: boolean; loss: boolean
}
export interface CalcQuoteChannel {
  key: string; label: string; account_id: string; nickname: string; listing_type: string; listing_label: string
  rates: { tax: number; fixed: number; ads: number; target: number; min: number | null }
  suggested_price: number | null; suggested_rounded: number | null; result: CalcResult | null; warnings: string[]
}
export interface CalcChannelInput { account_id: string; listing_type: string; shipping: 'auto' | 'manual'; shipping_cost: string; fee_pct: string; price: string }
export interface CalcInput {
  cost: string; units: string; weight_kg: string; height: string; width: string; length: string
  category_id: string; ads_pct: string; tax_pct: string; fixed_pct: string; target_margin_pct: string; round90: boolean
}

export function createPriceCalculatorClient(api: ApiFn) {
  return {
    context(): Promise<CalcContext> { return api('/api/price_calculator/context') },
    search(q: string): Promise<{ results: CalcSearchResult[] }> { return api('/api/price_calculator/search', { query: { q } }) },
    prefill(kind: string, id: string): Promise<CalcPrefill> { return api('/api/price_calculator/prefill', { query: { kind, id } }) },
    categories(q: string): Promise<{ results: CalcCategory[] }> { return api('/api/price_calculator/categories', { query: { q } }) },
    quote(input: CalcInput, channels: CalcChannelInput[]): Promise<{ channels: CalcQuoteChannel[]; at: string }> {
      return api('/api/price_calculator/quote', { method: 'POST', body: { ...input, channels } })
    }
  }
}
export type PriceCalculatorClient = ReturnType<typeof createPriceCalculatorClient>

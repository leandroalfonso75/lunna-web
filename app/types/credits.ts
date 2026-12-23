/** Créditos para imagens com IA (22/12/2026): GET /api/credits. */
export interface CreditPackage { credits: number; price: number }
export interface CreditPurchase {
  id: string; credits: number; amount: number; billing_type: 'PIX' | 'CREDIT_CARD'; status: 'pendente' | 'paga' | 'cancelada' | 'estornada'
  created_at: string; paid_at: string | null; invoice_url: string | null
  pix_payload?: string | null; pix_image?: string | null; pix_expires_at?: string | null
}
export interface CreditEntry { id: number; kind: 'entrada' | 'uso' | 'devolucao' | 'vencimento'; credits: number; description: string | null; at: string }
export interface CreditsPayload {
  balance: number; free: boolean; expiring: { date: string; credits: number }[]
  packages: CreditPackage[]; validity_months: number; monthly: number; annual: number; has_document: boolean
  purchases: CreditPurchase[]; entries: CreditEntry[]
}

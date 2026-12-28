import type { SaleRow } from '../types/sales'

/**
 * Seleção de vendas na barra de ações de Vendas (nota no ERP, DC-e, etiquetas). A venda pode ser marcada se servir para
 * pelo menos uma ação; cada botão é que libera ou não conforme as marcadas, com o motivo. Até 28/12/2026 a venda com
 * nota emitida no ERP não podia ser marcada (regra de quando só havia a nota), e isso travava Gerar etiquetas.
 */
export const hasErpInvoice = (row: SaleRow) => row.erp_invoice?.status === 'emitida'

export function canPick(row: SaleRow): boolean {
  if (row.status.key === 'cancelled' || row.stage?.key === 'cancelled') return false
  return !hasErpInvoice(row) || !!row.stage?.dce_ready || !!row.stage?.label_state
}

/** Por que a venda não pode ser marcada (null = pode). */
export function pickBlockReason(row: SaleRow): string | null {
  if (canPick(row)) return null
  if (row.status.key === 'cancelled' || row.stage?.key === 'cancelled') return 'Venda cancelada'
  return 'Nota fiscal já emitida no ERP e nada mais a fazer nesta venda agora'
}

/** Nota no ERP: as marcadas que já têm nota ficam de fora; se todas já têm, o botão fica desativado. */
export function erpInvoiceState(rows: SaleRow[]): { disabled: boolean; hint: string } {
  const done = rows.filter(hasErpInvoice).length
  if (!rows.length || !done) return { disabled: false, hint: '' }
  if (done === rows.length) {
    return { disabled: true, hint: rows.length === 1 ? 'A venda marcada já tem nota no ERP.' : 'Todas as vendas marcadas já têm nota no ERP.' }
  }
  return { disabled: false, hint: `${done} ${done === 1 ? 'venda marcada já tem' : 'vendas marcadas já têm'} nota no ERP e ${done === 1 ? 'fica' : 'ficam'} de fora da nota.` }
}

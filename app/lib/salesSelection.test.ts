import { describe, expect, it } from 'vitest'
import { canPick, erpInvoiceState, pickBlockReason } from './salesSelection'
import type { SaleRow } from '../types/sales'

function row(o: { status?: string; stage?: string; nf?: boolean; dce?: boolean; label?: 'ready' | 'reprint' | null }): SaleRow {
  return {
    order_id: 1, status: { key: o.status ?? 'paid', label: '', tone: 'ok' },
    erp_invoice: o.nf ? { status: 'emitida' } : null,
    stage: { key: o.stage ?? 'approved', dce_ready: !!o.dce, label_state: o.label ?? null }
  } as unknown as SaleRow
}

describe('seleção de vendas na barra de ações', () => {
  it('DC-e emitida e depois nota no ERP: a venda em Faturado/Declarado continua marcável para Gerar etiquetas', () => {
    expect(canPick(row({ stage: 'invoiced', nf: true, label: 'ready' }))).toBe(true)
  })

  it('nota no ERP primeiro e depois DC-e: com nota, ainda marcável para emitir a DC-e', () => {
    expect(canPick(row({ stage: 'approved', nf: true, dce: true }))).toBe(true)
  })

  it('conta CNPJ: NF-e emitida e venda em Faturado/Declarado, marcável para Gerar etiquetas; sem nota, marcável para a nota', () => {
    expect(canPick(row({ stage: 'invoiced', nf: true, label: 'ready' }))).toBe(true)
    expect(canPick(row({ stage: 'approved' }))).toBe(true)
  })

  it('não marca venda cancelada nem venda com nota e nada mais a fazer, dizendo o motivo', () => {
    expect(pickBlockReason(row({ status: 'cancelled' }))).toBe('Venda cancelada')
    expect(pickBlockReason(row({ stage: 'shipped', nf: true }))).toContain('já emitida no ERP')
  })

  it('botão da nota no ERP: desativado só quando todas as marcadas já têm nota; senão avisa quais ficam de fora', () => {
    expect(erpInvoiceState([row({ nf: true, label: 'ready' })])).toEqual({ disabled: true, hint: 'A venda marcada já tem nota no ERP.' })
    expect(erpInvoiceState([row({ nf: true, label: 'ready' }), row({})])).toEqual({ disabled: false, hint: '1 venda marcada já tem nota no ERP e fica de fora da nota.' })
    expect(erpInvoiceState([row({})]).disabled).toBe(false)
  })
})

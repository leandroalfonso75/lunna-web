import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useSessionStore } from '../../stores/session'
import AttentionStrip from './AttentionStrip.vue'
import KpiTile from './KpiTile.vue'
import MoneyFlow from './MoneyFlow.vue'

/** Novo layout (27/11/2026): cartões de indicador, "Precisa da sua atenção" e "Para onde vai cada R$ 100 vendido". */
vi.stubGlobal('resolveComponent', () => 'a')
const NuxtLink = { props: ['to'], template: '<a :href="to"><slot /></a>' }

describe('KpiTile', () => {
  it('mostra valor, variação com seta e texto (verde quando é bom) e o detalhe', () => {
    const w = mount(KpiTile, { props: { label: 'Faturamento', value: 'R$ 56.068,71', delta: { pct: 6.6, trend: 'up', good: true }, hint: 'vs. período anterior', spark: [1, 2, 3] } })
    expect(w.get('[data-test="kpi-valor"]').text()).toBe('R$ 56.068,71')
    expect(w.get('[data-test="kpi-variacao"]').text()).toBe('+6,6%')
    expect(w.get('[data-test="kpi-variacao"]').classes()).toContain('delta-up')
    expect(w.text()).toContain('vs. período anterior')
  })

  it('custo que sobe é ruim (vermelho) e "estável" fica neutro', () => {
    const up = mount(KpiTile, { props: { label: 'Ads', value: 'R$ 10', delta: { pct: 20, trend: 'up', good: false } } })
    expect(up.get('[data-test="kpi-variacao"]').classes()).toContain('delta-down')
    const flat = mount(KpiTile, { props: { label: 'X', value: '1', delta: { pct: 0.2, trend: 'flat', good: null } } })
    expect(flat.get('[data-test="kpi-variacao"]').classes()).toContain('delta-flat')
  })
})

describe('AttentionStrip', () => {
  const item = (i: number, over = {}) => ({ key: `k${i}`, label: `Item ${i}`, detail: 'porque', count: i, to: `/anuncios?alert=k${i}`, tone: 'warning' as const, ...over })
  const navigateTo = vi.fn()
  vi.stubGlobal('navigateTo', navigateTo)
  const accounts = [{ id: 'a1', seller_id: 1, nickname: 'LOJA_A', status: 'active' }, { id: 'a2', seller_id: 2, nickname: 'LOJA_B', status: 'active' }] as never
  beforeEach(() => { setActivePinia(createPinia()); navigateTo.mockClear() })

  it('sem pendências mostra "Tudo em dia"', () => {
    const w = mount(AttentionStrip, { props: { items: [] } })
    expect(w.get('[data-test="atencao-em-dia"]').text()).toContain('Tudo em dia')
  })

  it('sempre aberto: todos os cards, sem "Ver mais" (29/12/2026)', () => {
    const w = mount(AttentionStrip, { props: { items: [1, 2, 3, 4, 5, 6].map((i) => item(i)) } })
    expect(w.findAll('[data-test="atencao-item"]')).toHaveLength(6)
    expect(w.find('[data-test="atencao-mais"]').exists()).toBe(false)
  })

  it('em "Todas as contas" pergunta a conta (com o número de cada uma) e abre a página filtrada nela', async () => {
    const s = useSessionStore()
    s.setAccounts(accounts)
    const w = mount(AttentionStrip, { props: { items: [item(3, { byAccount: { a1: 1, a2: 2 } })] } })
    await w.get('[data-test="atencao-item"]').trigger('click')
    const dlg = w.get('[data-test="atencao-escolher-conta"]')
    expect(dlg.text()).toContain('Em qual conta você quer ver?')
    expect(w.get('[data-test="atencao-conta-LOJA_B"]').text()).toContain('2')
    await w.get('[data-test="atencao-conta-LOJA_B"]').trigger('click')
    expect(s.selectedAccountId).toBe('a2')
    expect(navigateTo).toHaveBeenCalledWith('/anuncios?alert=k3')
  })

  it('conta escolhida no filtro da Visão geral, ou só uma conta com o alerta: vai direto', async () => {
    const s = useSessionStore()
    s.setAccounts(accounts)
    const w = mount(AttentionStrip, { props: { items: [item(1, { byAccount: { a1: 0, a2: 1 } })] } })
    await w.get('[data-test="atencao-item"]').trigger('click')
    expect(w.find('[data-test="atencao-escolher-conta"]').exists()).toBe(false)
    expect(s.selectedAccountId).toBe('a2')
    s.setGeneralScope('a1')
    await w.get('[data-test="atencao-item"]').trigger('click')
    expect(s.selectedAccountId).toBe('a1')
    expect(navigateTo).toHaveBeenCalledTimes(2)
  })
})

describe('MoneyFlow', () => {
  it('lista as parcelas com % e R$, com o lucro em destaque', () => {
    const w = mount(MoneyFlow, { props: { revenue: 1000, rows: [{ key: 'cost', label: 'Custo dos produtos', value: 480, share: 48, kind: 'cost' }, { key: 'profit', label: 'Lucro pós Ads', value: 90, share: 9, kind: 'profit' }] } })
    expect(w.text().replace(/\s/g, '')).toContain('Custodosprodutos48,0%R$480,00')
    expect(w.text()).toContain('Lucro pós Ads')
  })
})

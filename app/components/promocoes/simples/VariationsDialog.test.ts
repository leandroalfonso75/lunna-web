import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import VariationsDialog from './VariationsDialog.vue'

/** Caixa "Só este / Aplicar a todas (N)" das ações por anúncio em Promoções (09/12/2026). */
describe('VariationsDialog', () => {
  it('com outras variações na mesma situação: lista e oferece aplicar a todas', async () => {
    const w = mount(VariationsDialog, { props: { title: 'Ciente', message: 'm', siblings: [{ item_id: 'MLB2', title: 'Cor B' }, { item_id: 'MLB3', title: 'Cor C' }] } })
    expect(w.text()).toContain('Outras 2 variações')
    expect(w.get('[data-test="aplicar-todas"]').text()).toContain('Aplicar a todas (3)')
    await w.get('[data-test="aplicar-todas"]').trigger('click')
    await w.get('[data-test="so-este"]').trigger('click')
    expect(w.emitted('choose')).toEqual([[true], [false]])
  })

  it('sem outras variações: só confirma, com o aviso quando houver', () => {
    const w = mount(VariationsDialog, { props: { title: 'Resolvido', message: 'm', warning: 'aguarde até 3 minutos', siblings: [] } })
    expect(w.find('[data-test="aplicar-todas"]').exists()).toBe(false)
    expect(w.get('[data-test="so-este"]').text()).toBe('Confirmar')
    expect(w.get('[data-test="aviso-caixa"]').text()).toContain('3 minutos')
  })

  it('pergunta e botões próprios (guia Sem promoção)', async () => {
    const w = mount(VariationsDialog, { props: { title: 'Aplicar melhor oferta', message: 'x', siblings: [{ item_id: 'MLB2', title: 'BR02' }, { item_id: 'MLB3', title: 'BR03' }],
      question: 'Aplicar às demais variações sem promoção deste anúncio?', onlyLabel: 'Só esta variação', allLabel: 'Sim, também às 2 sem promoção' } })
    expect(w.get('[data-test="pergunta-variacoes"]').text()).toBe('Aplicar às demais variações sem promoção deste anúncio?')
    expect(w.get('[data-test="so-este"]').text()).toBe('Só esta variação')
    await w.get('[data-test="aplicar-todas"]').trigger('click')
    expect(w.emitted('choose')?.[0]).toEqual([true])
  })
})

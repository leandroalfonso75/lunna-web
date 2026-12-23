import { describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { usePromotionPanel } from './usePromotionPanel'
import type { PromotionPanelProps } from './usePromotionPanel'

/** Onde os limites valem, escolhido ao salvar (22/12/2026): a escolha decide os marcadores enviados à API. */
function setup() {
  const props = reactive<PromotionPanelProps>({ detail: null, saving: false, saveError: '' })
  const emit = vi.fn()
  const panel = usePromotionPanel(props, emit as never)
  return { panel, emit }
}

describe('usePromotionPanel: onde os limites valem', () => {
  it.each([
    ['item', { only_this: true, apply_to_sku: false, apply_to_variations: false }],
    ['sku', { only_this: false, apply_to_sku: true, apply_to_variations: false }],
    ['variations', { only_this: false, apply_to_sku: true, apply_to_variations: true }]
  ] as const)('%s', (scope, flags) => {
    const { panel, emit } = setup()
    panel.form.scope = scope
    panel.form.apply_to_variations = true // valor antigo do anúncio não vale mais que a escolha
    panel.submitLimits()
    expect(emit).toHaveBeenCalledWith('save', expect.objectContaining({ scope, ...flags }))
  })

  it('sem escolha (painel antigo), os marcadores ficam como estão', () => {
    const { panel, emit } = setup()
    panel.form.apply_to_sku = true
    panel.submitLimits()
    expect(emit).toHaveBeenCalledWith('save', expect.objectContaining({ apply_to_sku: true, apply_to_variations: false }))
  })
})

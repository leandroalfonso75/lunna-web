import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ClaimDetailPanel from './ClaimDetailPanel.vue'

/** Detalhe da reclamação (21/12/2026): textos em português no lugar dos códigos do ML; negrito das mensagens. */
const claim = {
  claim_id: 5639866432, type_label: 'Reclamação', stage_label: 'Mediação', status_label: 'Aberta', reason: 'Não quero mais', reason_id: 'PDD9939',
  date_created: '2026-12-21T13:45:00Z', last_updated: '2026-12-21T13:53:00Z', affects_reputation: false, detailed: true, order: { order_id: 2000020132689240, total: 236.01, date_created: '2026-12-10T12:00:00Z', buyer_name: 'Myrella', buyer_nickname: 'MF', buyer_city: 'Goiânia/GO', item: null }, resource: 'order', resource_id: 1,
  resolution: { reason: 'Prazo encerrado', benefited: ['Comprador'], closed_by: 'Mercado Livre', date: null },
  messages: [{ sender_label: 'Mercado Livre', receiver_label: 'Você', date: '2026-12-21T13:45:00Z', text: 'O caso é sobre **Secador Gama**.', attachments: [] }],
  status_history: [{ date: '2026-12-21T13:45:00Z', stage: 'dispute', status: 'opened', change_by: 'complainant', text: 'Mediação aberta pelo comprador' }],
  actions_history: [{ date_created: '2026-12-21T13:45:00Z', action_name: 'generate_replace', player_role: 'complainant', claim_stage: 'dispute', claim_status: 'opened', action_reason_id: null, text: 'Comprador pediu a troca do produto' }],
  expected_resolutions: [{ label: 'Troca do produto', player_role: 'complainant', by_label: 'pelo comprador', status: 'accepted', status_label: 'aceita', date_created: '2026-12-21T13:45:00Z', details: [] }],
  evidences: [{ type: 'returns_evidence' }], evidences_text: ['Prova da devolução: sem anexos'],
  devolution: { id: 1, status: 'label_generated' }, devolution_summary: [{ label: 'Situação', value: 'Etiqueta gerada: aguardando o comprador postar' }],
  detail_errors: {}, detail: {}, players: [], changes: [], reputation: {}, reason_info: {}, resolution_raw: null, related_entities: [], raw: {}
}

describe('ClaimDetailPanel', () => {
  it('mostra os textos em português, o negrito e a devolução resumida (o JSON só nos dados completos)', () => {
    const w = mount(ClaimDetailPanel, { props: { claim: claim as never, loading: false } })
    const text = w.text()
    expect(text).toContain('Mediação aberta pelo comprador')
    expect(text).toContain('Comprador pediu a troca do produto')
    expect(text).toContain('Troca do produto · pedida pelo comprador · aceita')
    expect(text).toContain('Prova da devolução: sem anexos')
    expect(w.get('[data-test="devolucao-resumo"]').text()).toContain('Etiqueta gerada: aguardando o comprador postar')
    expect(w.get('[data-test="mensagem-texto"]').find('strong').text()).toBe('Secador Gama')
    expect(w.get('[data-test="reclamacao-venda"]').attributes()).toMatchObject({ href: '/vendas?venda=2000020132689240', target: '_blank' })
    expect(text).toContain('Goiânia/GO')
    for (const code of ['complainant', 'generate_replace', 'dispute /', 'accepted', 'PDD9939', '**']) expect(text.replace(/Dados completos[\s\S]*/, '')).not.toContain(code)
  })
})

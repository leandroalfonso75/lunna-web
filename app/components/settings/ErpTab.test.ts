import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import ErpTab from './ErpTab.vue'
import type { ErpProvider, SettingsClient } from '../../lib/settingsClient'

vi.mock('../../composables/useToast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }))

const soon = (key: string, name: string): ErpProvider => ({ key, name, available: false, description: 'Integração em desenvolvimento.', connection: null })

function olist(connection: ErpProvider['connection']): ErpProvider[] {
  return [
    { key: 'olist', name: 'Olist ERP (Tiny)', available: true, description: 'Produtos, estoque e custo.', connection },
    soon('bling', 'Bling'),
    soon('upseller', 'UpSeller')
  ]
}

function mountTab(providers: ErpProvider[], olistResult: string | null = null) {
  const settingsApi = {
    listErpProviders: vi.fn().mockResolvedValue({ providers }),
    authorizeOlist: vi.fn().mockResolvedValue({ url: 'https://accounts.tiny.com.br/auth?state=x' }),
    syncOlist: vi.fn().mockResolvedValue({ already_running: false }),
    disconnectOlist: vi.fn().mockResolvedValue(undefined),
    saveOlistApiV2Token: vi.fn().mockResolvedValue({ olist: {} }),
    testOlistApiV2Token: vi.fn().mockResolvedValue({ olist: {} }),
    removeOlistApiV2Token: vi.fn().mockResolvedValue(undefined)
  }
  const wrapper = mount(ErpTab, { props: { settingsApi: settingsApi as unknown as SettingsClient, olistResult } })
  return { wrapper, settingsApi }
}

describe('ErpTab', () => {
  it('mostra o Olist para conectar e Bling/UpSeller como em breve', async () => {
    const { wrapper } = mountTab(olist({ configured: true, connected: false }))
    await flushPromises()

    expect(wrapper.get('[data-test="erp-olist"]').text()).toContain('Não conectado')
    expect(wrapper.get('[data-test="conectar-olist"]').text()).toBe('Conectar')
    expect(wrapper.get('[data-test="erp-bling"]').text()).toContain('Em breve')
    expect(wrapper.get('[data-test="erp-upseller"]').text()).toContain('Em breve')
    expect(wrapper.find('[data-test="erp-bling"] button').exists()).toBe(false)
  })

  it('conectar leva para a autorização do Olist', async () => {
    const { wrapper, settingsApi } = mountTab(olist({ configured: true, connected: false }))
    await flushPromises()
    const original = window.location
    Object.defineProperty(window, 'location', { value: { href: '' }, writable: true })

    await wrapper.get('[data-test="conectar-olist"]').trigger('click')
    await flushPromises()

    expect(settingsApi.authorizeOlist).toHaveBeenCalled()
    expect(window.location.href).toContain('accounts.tiny.com.br')
    Object.defineProperty(window, 'location', { value: original, writable: true })
  })

  it('conectado: mostra os dados, atualiza e desconecta só depois de confirmar', async () => {
    const { wrapper, settingsApi } = mountTab(olist({
      configured: true, connected: true, status: 'active', connected_at: '2026-12-03T12:00:00Z', connected_by: 'Ana',
      products_count: 330, last_sync: { status: 'success', products_count: 330, error: null, started_at: '2026-12-08T13:48:00Z', finished_at: '2026-12-08T13:49:00Z' }
    }))
    await flushPromises()

    const card = wrapper.get('[data-test="erp-olist"]')
    expect(card.text()).toContain('Conectado')
    expect(card.text()).toContain('330 produtos')
    expect(card.text()).toContain('Ana')

    await wrapper.get('[data-test="atualizar-olist"]').trigger('click')
    expect(settingsApi.syncOlist).toHaveBeenCalled()

    await wrapper.get('[data-test="desconectar-olist"]').trigger('click')
    expect(settingsApi.disconnectOlist).not.toHaveBeenCalled()
    await wrapper.get('[data-test="confirmar-desconectar"]').trigger('click')
    await flushPromises()
    expect(settingsApi.disconnectOlist).toHaveBeenCalled()
    expect(settingsApi.listErpProviders).toHaveBeenCalledTimes(2)
  })

  it('conexão que caiu pede para reconectar e mostra o erro', async () => {
    const { wrapper } = mountTab(olist({ configured: true, connected: false, status: 'reauth_required', error: 'Falha ao renovar o acesso ao Olist ERP. Conecte de novo.' }))
    await flushPromises()

    expect(wrapper.text()).toContain('Reconexão necessária')
    expect(wrapper.text()).toContain('Falha ao renovar')
    expect(wrapper.get('[data-test="conectar-olist"]').text()).toBe('Reconectar')
  })

  it('mostra o resultado do retorno do Olist', async () => {
    const { wrapper } = mountTab(olist({ configured: true, connected: true, status: 'active' }), 'conectado')
    await flushPromises()

    expect(wrapper.get('[data-test="erp-banner"]').text()).toContain('Olist ERP conectado')
  })
  it('token da API v2: campo protegido, testar e salvar; depois só os 4 últimos caracteres', async () => {
    const { wrapper, settingsApi } = mountTab(olist({ configured: true, connected: true, status: 'active', api_v2: { saved: false, hint: null, status: null, account: null, checked_at: null } }))
    await flushPromises()
    const campo = wrapper.get('[data-test="olist-api-v2-campo"]')
    expect(campo.attributes('type')).toBe('password')
    expect(wrapper.find('[data-test="olist-api-v2-salvo"]').exists()).toBe(false)
    await campo.setValue('abcd1234wxyz')
    await wrapper.get('[data-test="olist-api-v2"] form').trigger('submit')
    await flushPromises()
    expect(settingsApi.saveOlistApiV2Token).toHaveBeenCalledWith('abcd1234wxyz')
    expect((wrapper.get('[data-test="olist-api-v2-campo"]').element as HTMLInputElement).value).toBe('')

    const saved = mountTab(olist({ configured: true, connected: true, status: 'active', api_v2: { saved: true, hint: 'wxyz', status: 'ok', account: 'Loja Teste', checked_at: '2026-12-22T04:20:00Z' } }))
    await flushPromises()
    expect(saved.wrapper.get('[data-test="olist-api-v2-salvo"]').text()).toContain('••••wxyz · Loja Teste')
    await saved.wrapper.get('[data-test="olist-api-v2-testar"]').trigger('click')
    expect(saved.settingsApi.testOlistApiV2Token).toHaveBeenCalled()
  })
})

import { describe, expect, it } from 'vitest'
import { queuedBlob } from './thumbQueue'

describe('queuedBlob', () => {
  it('baixa no máximo 4 por vez, não repete pedido e uma falha não trava a fila', async () => {
    let active = 0
    let peak = 0
    const asked: number[] = []
    const fetcher = async (id: number) => {
      asked.push(id)
      peak = Math.max(peak, ++active)
      await new Promise((r) => setTimeout(r, 1))
      active--
      if (id === 3) throw new Error('falhou')
      return new Blob([String(id)])
    }
    const ids = Array.from({ length: 80 }, (_, i) => i)
    const got = await Promise.all([...ids, 5, 79].map((id) => queuedBlob(id, fetcher)))
    expect(peak).toBe(4)
    expect(asked).toHaveLength(80)
    expect(got.filter((b) => b === null)).toHaveLength(1)
  })
})

/**
 * Fila das miniaturas (18/12/2026): um produto pode ter 80 fotos de referência; pedir todas de uma vez ocuparia o
 * servidor e travaria o resto da tela. Baixa 4 por vez, e dois pedidos da mesma foto ao mesmo tempo viram um só.
 */
const LIMIT = 4
const waiting: (() => void)[] = []
const pending = new Map<number, Promise<Blob | null>>()
let active = 0

export function queuedBlob(id: number, fetcher: (id: number) => Promise<Blob>): Promise<Blob | null> {
  const same = pending.get(id)
  if (same) return same
  const job = new Promise<Blob | null>((resolve) => {
    const run = () => {
      active++
      fetcher(id).catch(() => null).then((blob) => {
        active--
        pending.delete(id)
        resolve(blob)
        waiting.shift()?.()
      })
    }
    if (active < LIMIT) run()
    else waiting.push(run)
  })
  pending.set(id, job)
  return job
}

/**
 * Reduz a foto anexada antes de enviar (13/12/2026): fotos de celular passam de 3 MB cada e o pedido inteiro era
 * barrado pelo servidor (413) sem chegar ao Lunna. Lado maior até `maxSide`, JPEG com `quality`; PNG/WEBP pequenos
 * e o que o navegador não conseguir ler seguem como estão.
 */
export async function shrinkImage(file: Blob, maxSide = 1600, quality = 0.85): Promise<string> {
  const original = await readAsDataUrl(file)
  if (file.size <= 600_000) return original
  try {
    const img = await loadImage(original)
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * scale)
    canvas.height = Math.round(img.naturalHeight * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) return original
    ctx.fillStyle = '#ffffff' // PNG com transparência vira JPEG com fundo branco
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    const out = canvas.toDataURL('image/jpeg', quality)
    return out.length < original.length ? out : original
  } catch {
    return original
  }
}

export function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

/**
 * Anexos das mensagens de pós-venda (21/12/2026). O Mercado Livre não publica a lista para mensagens (a página da
 * documentação não abre fora do navegador deles); vale a mesma regra das reclamações, que é a que vemos aceita nas
 * conversas: JPG, PNG e PDF até 5 MB. Se o ML recusar um arquivo, a tela mostra o motivo que ele devolver.
 */
export const ATTACH_TYPES: Record<string, string> = { 'image/jpeg': 'JPG', 'image/png': 'PNG', 'application/pdf': 'PDF' }
export const MAX_ATTACH_BYTES = 5 * 1024 * 1024
export const MAX_ATTACHMENTS = 5
export const ATTACH_HINT = 'Anexos aceitos pelo Mercado Livre: JPG, PNG ou PDF, até 5 MB cada, até 5 por mensagem. Não envie telefone, e-mail ou links nos arquivos (regra do Mercado Livre).'

/** null = pode anexar; senão o motivo */
export function attachProblem(file: { name: string; type: string; size: number }, current: number): string | null {
  if (current >= MAX_ATTACHMENTS) return `No máximo ${MAX_ATTACHMENTS} anexos por mensagem.`
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  if (!ATTACH_TYPES[file.type] && !['jpg', 'jpeg', 'png', 'pdf'].includes(ext)) return `${file.name}: tipo não aceito. Use JPG, PNG ou PDF.`
  if (file.size > MAX_ATTACH_BYTES) return `${file.name}: maior que 5 MB.`
  return null
}

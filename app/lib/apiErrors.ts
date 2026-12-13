/**
 * Um jeito só de ler o erro que o `$api` (ofetch) rejeita. O ofetch expõe o
 * status em lugares diferentes dependendo de onde o erro nasce (`FetchError`
 * vs. a `Response` crua), então quem lê precisa aceitar os dois.
 */

interface MaybeFetchError {
  status?: unknown
  statusCode?: unknown
  response?: { status?: unknown }
  data?: { errors?: unknown; code?: unknown }
}

/** HTTP status do erro, quando dá para saber. */
export function apiErrorStatus(err: unknown): number | undefined {
  const candidate = err as MaybeFetchError | null | undefined
  const raw = candidate?.status ?? candidate?.statusCode ?? candidate?.response?.status
  return typeof raw === 'number' ? raw : undefined
}

/** Primeira mensagem de `{ errors: [...] }` da API, ou o texto padrão da tela. */
export function apiErrorMessage(err: unknown, fallback: string): string {
  // 413 vem do servidor de entrada, antes do Lunna (sem mensagem nossa): explica o motivo
  const status = (err as { status?: number; statusCode?: number; response?: { status?: number } } | null | undefined)
  if ((status?.status ?? status?.statusCode ?? status?.response?.status) === 413) {
    return 'Os arquivos enviados passaram do tamanho aceito. Envie menos anexos ou fotos menores e tente de novo.'
  }
  const errors = (err as MaybeFetchError | null | undefined)?.data?.errors
  if (Array.isArray(errors)) {
    const first = errors.find((message) => typeof message === 'string' && message.trim())
    if (typeof first === 'string') return first
  }
  return fallback
}

/** `code` de `{ errors: [...], code: "..." }` — usado pelo fluxo de conexão do ML (lib/mlCallback.ts). */
export function apiErrorCode(err: unknown): string | undefined {
  const code = (err as MaybeFetchError | null | undefined)?.data?.code
  return typeof code === 'string' ? code : undefined
}

/** Todas as mensagens de `{ errors: [...] }` — formulários que listam uma por linha. */
export function apiErrorMessages(err: unknown, fallback: string): string[] {
  const errors = (err as MaybeFetchError | null | undefined)?.data?.errors
  if (Array.isArray(errors)) {
    const texts = errors.filter((message): message is string => typeof message === 'string' && !!message.trim())
    if (texts.length) return texts
  }
  return [fallback]
}

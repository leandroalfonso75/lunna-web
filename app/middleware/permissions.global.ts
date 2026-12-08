import { canOpenPath, firstAllowedPath } from '../lib/permissions'
import { useSessionStore } from '../stores/session'

/**
 * Roda depois de `auth.global` (ordem alfabética): quem não pode ver a seção da página vai para a primeira que pode.
 * A API também recusa (403); isto só evita abrir uma tela vazia.
 */
export default defineNuxtRouteMiddleware((to) => {
  const session = useSessionStore()
  if (!session.user || canOpenPath(session.user, to.path)) return
  return navigateTo(firstAllowedPath(session.user))
})

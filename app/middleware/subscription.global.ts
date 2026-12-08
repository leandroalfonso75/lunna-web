import { subscriptionRedirect } from '../lib/subscription'
import { useSessionStore } from '../stores/session'

/**
 * Roda depois de `auth.global` e `permissions.global` (ordem alfabética). Assinatura inativa: só a tela de assinatura
 * (e o painel do Lunna, para quem é administrador do Lunna). Painel do Lunna: só administradores do Lunna.
 */
export default defineNuxtRouteMiddleware((to) => {
  const session = useSessionStore()
  if (!session.user) return
  const target = subscriptionRedirect(to.path, { hasAccess: session.hasAccess, isPlatformAdmin: session.isPlatformAdmin })
  if (target) return navigateTo(target)
})

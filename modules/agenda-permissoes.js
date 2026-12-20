import { hasVerifiedGlobalAdmin } from "./global-admin-session.mjs?v=20261220-global-admin";
// Visibilidade local; as permissoes no servidor exigem validacao independente.
export function canViewAgendaFinance(role, state = null) {
  return role === 'super_admin' || hasVerifiedGlobalAdmin(state);
}

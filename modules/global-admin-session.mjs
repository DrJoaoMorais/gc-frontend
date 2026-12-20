/* Independent, server-verified capability. UI hints only; all mutations require RLS/RPC authorization. */
const empty = userId => ({userId: userId ?? null, verified: false, allowed: false});
export const resetGlobalAdmin = state => {
  state.globalAdminCapability = empty(state.sessionUser?.id);
  state.globalAdminCheckToken = Symbol("reset");
  state.globalAgendaViewAll = false;
};
export const hasVerifiedGlobalAdmin = state => {
  const c = state?.globalAdminCapability;
  return !!state?.sessionUser?.id && c?.userId === state.sessionUser.id && c.verified === true && c.allowed === true;
};
export const hasSuperAdminUI = state => String(state?.role ?? '').toLowerCase() === 'super_admin' || hasVerifiedGlobalAdmin(state);
export const hasManagementUI = state => String(state?.role ?? '').toLowerCase() === 'admin' || hasSuperAdminUI(state);
export const canSeeOtherProviders = (state,explicit=false) =>
  ["super_admin","admin","administrativo"].includes(String(state?.role ?? "").toLowerCase()) ||
  (explicit === true && state?.globalAgendaViewAll === true && hasVerifiedGlobalAdmin(state));
export async function refreshGlobalAdmin(state,sb,{timeoutMs=1200}={}) {
  const userId = state.sessionUser?.id;
  const previous = hasVerifiedGlobalAdmin(state) && state.globalAgendaViewAll === true;
  // Do not briefly disable previously verified controls during routine rechecks.
  // Identity mismatch and missing RPC still fail closed.
  if (!hasVerifiedGlobalAdmin(state)) state.globalAdminCapability = empty(userId);
  const marker = state.globalAdminCheckToken = Symbol("check");
  if (!userId || !sb || typeof sb.rpc !== 'function') {
    state.globalAdminCapability = empty(userId); state.globalAgendaViewAll=false; return false;
  }
  // Old sessions and concurrent calls cannot overwrite a newer capability.
  let timer;
  try {
    const reply = await Promise.race([
      Promise.resolve().then(()=>sb.rpc('gc_my_global_admin')),
      new Promise(resolve=>{timer=setTimeout(()=>resolve(null),timeoutMs);})
    ]);
    if (state.globalAdminCheckToken!==marker || state.sessionUser?.id!==userId) return false;
    if (reply && !reply.error && typeof reply.data==='boolean') {
      state.globalAdminCapability={userId,verified:true,allowed:reply.data};
      state.globalAgendaViewAll=reply.data && previous;
      return reply.data;
    }
  } catch { /* Missing/unavailable RPC: retain existing privileges, fail closed for the new capability. */ }
  finally {clearTimeout(timer);}
  if (state.globalAdminCheckToken===marker && state.sessionUser?.id===userId) {
    state.globalAdminCapability = empty(userId);
    state.globalAgendaViewAll=false;
  }
  return false;
}

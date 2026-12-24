let activeSession = null;
const legacyPrefix = "gc_neuro_";

function removeLegacyDrafts() {
  try {
    for (let index = localStorage.length - 1; index >= 0; index--) {
      const key = localStorage.key(index);
      if (key?.startsWith(legacyPrefix)) localStorage.removeItem(key);
    }
  } catch {
    // O navegador pode ter bloqueado o acesso ao armazenamento.
  }
}

export function endNeurologicalDraftSession() {
  const session = activeSession;
  activeSession = null;
  session?.drafts.clear();
  session?.lifetime.abort();
  removeLegacyDrafts();
}

export function beginNeurologicalDraftSession(userId) {
  if (activeSession?.userId === userId) return;
  endNeurologicalDraftSession();
  if (userId) {
    activeSession = { userId, drafts: new Map(), lifetime: new AbortController() };
  }
}

export function neurologicalDraft(patientId) {
  const session = activeSession;
  if (!session) return null;
  return {
    signal: session.lifetime.signal,
    read: () => session.drafts.get(patientId),
    save(content) {
      if (session !== activeSession) return false;
      session.drafts.set(patientId, content);
      return true;
    }
  };
}

if (typeof window !== "undefined") {
  removeLegacyDrafts();
  window.addEventListener("pagehide", endNeurologicalDraftSession);
}

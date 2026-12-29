// Tratamentos livres pertencem ao plano privado da consulta, não ao catálogo global.
// A RPC permanece reservada aos identificadores reais do catálogo.
const catalogId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const freeId = /^custom_[a-z0-9-]+$/i;

function parsePlan(value) {
  try {
    const plan = typeof value === 'string' ? JSON.parse(value) : value;
    return plan && typeof plan === 'object' && !Array.isArray(plan) ? plan : {};
  } catch (_) { return {}; }
}

export function newFreeTreatmentId() {
  return 'custom_' + crypto.randomUUID();
}

export function splitTreatmentPlan(items, defaultQty = 1) {
  const catalog = [], free = [], order = [], seen = new Set();
  for (const input of items || []) {
    const id = String(input?.id || '');
    const qty = Number(input?.qty ?? defaultQty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 2147483647) {
      throw new Error('Quantidade de tratamento inválida.');
    }
    if (seen.has(id)) throw new Error('Tratamento duplicado.');
    seen.add(id);
    if (catalogId.test(id)) catalog.push({ id, qty });
    else if (freeId.test(id) && typeof input.label === 'string' && input.label.trim()) {
      free.push({ id, label: input.label.trim(), qty });
    } else throw new Error('Tratamento inválido. Volta a seleccioná-lo.');
    order.push(id);
  }
  return { catalog, plan: { treat_order: order, free_treatments: free } };
}

export function readFreeTreatments(planText) {
  const plan = parsePlan(planText);
  const items = Array.isArray(plan.free_treatments) ? plan.free_treatments : [];
  const seen = new Set();
  return items.filter(t =>
    t && typeof t.id === 'string' && freeId.test(t.id) &&
    typeof t.label === 'string' && t.label.trim() &&
    Number.isInteger(t.qty) && t.qty > 0 && !seen.has(t.id) && seen.add(t.id)
  ).map(t => ({ id: t.id, code: '', label: t.label, qty: t.qty }));
}

export function mergeTreatmentPlan(catalog, planText) {
  const plan = parsePlan(planText);
  const order = Array.isArray(plan.treat_order) ? plan.treat_order.map(String) : [];
  const pos = new Map(order.map((id, i) => [id, i]));
  return [...(catalog || []), ...readFreeTreatments(planText)].sort(
    (a, b) => (pos.get(String(a.id)) ?? Infinity) - (pos.get(String(b.id)) ?? Infinity)
  );
}

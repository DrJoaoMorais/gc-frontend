/**
 * Metadata only. Not a patient intake configuration.
 * These IDs are deliberately not registered with the intake motor.
 * Do not enable until permission, exact European Portuguese forms,
 * digital validation, official scoring verification and clinical approval.
 */
const pendingStatus = 'A aguardar autorização e validação da versão portuguesa';
export const WHODAS_PREPARATION = Object.freeze([
  Object.freeze({id:'whodas_12', title:'WHODAS 2.0 — 12 itens', purpose:'Avaliação funcional global breve', category:'functional', available:false, status:pendingStatus, itemCount:12}),
  Object.freeze({id:'whodas_36', title:'WHODAS 2.0 — 36 itens', purpose:'Avaliação funcional detalhada por domínio', category:'functional', available:false, status:pendingStatus, itemCount:36})
]);

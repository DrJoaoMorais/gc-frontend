import { SCALE_CATALOG, questionnaireType, reumaTitle } from '../../../intake/configs/reumatologia-v2.js?v=20261218-reuma-v2';

import { WHODAS_PREPARATION } from '../../../intake/whodas-preparation.js?v=20261219-whodas-prep';

const TYPES = { pre_consulta: 'Pré-consulta', pre_consulta_v2: 'Pré-consulta (V2)' };
export const PRE = 'pre_consulta_v2';
export const CATALOG = [{ id: PRE, title: 'Questionário de pré-consulta', purpose: 'Recolha de informação clínica antes da consulta', category: 'pre' }, ...SCALE_CATALOG.map(s => ({ ...s, category:'reuma' })), ...WHODAS_PREPARATION];
export const CATEGORIES = { pre:'Pré-consulta', functional:'Incapacidade funcional global', reuma:'Reumatologia / Doença inflamatória' };
export const isSelectableInstrument = id => CATALOG.some(item => item.id === id && item.available !== false);
export const matchesInstrument = (item, query='', category='all') => (category==='all'||item.category===category)&&normalized([item.title,item.purpose,CATEGORIES[item.category],item.status].filter(Boolean).join(' ')).includes(normalized(query));
export const normalized = s => String(s ?? '').toLocaleLowerCase('pt-PT').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const intakeLabel = type => TYPES[type] || reumaTitle(type) || type || 'Questionário';
export function intakeState(row, now = new Date()) {
  if (row.status === 'completed') return { key:'complete', label:'Concluído' };
  if (row.status === 'expired' || (row.expires_at && new Date(row.expires_at) < now)) return { key:'expired', label:'Expirado' };
  if (row.status === 'in_progress') return { key:'progress', label:'Em curso' };
  return { key:'wait', label:'Aguarda RGPD' };
}
export function toggleIntakeSelection(current, id, checked) {
  const next = new Set(current);
  if (!checked) { next.delete(id); return next; }
  if (!isSelectableInstrument(id)) return next;
  if (id === PRE) next.clear();
  else next.delete(PRE);
  next.add(id);
  return next;
}
export function selectedQuestionnaireType(selection) {
  const ids = [...selection];
  if (!ids.length || ids.some(id => !isSelectableInstrument(id))) return null;
  if (ids.includes(PRE)) return ids.length === 1 ? PRE : null;
  return questionnaireType(ids);
}
export function defaultExpiry(now = new Date(), days = 15) {
  const date = new Date(now); date.setDate(date.getDate() + days);
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');
}
export function activeIntakes(rows, clinicId, now = new Date()) {
  return rows.filter(r => r.clinic_id === clinicId && ['pending_rgpd','in_progress'].includes(r.status) && new Date(r.expires_at) > now);
}

import { SCALE_CATALOG, questionnaireType, reumaTitle } from '../../../intake/configs/reumatologia-v2.js?v=20261218-reuma-v2';

import { WHODAS_TYPES, isWhodas, whodasLabel } from '../../../intake/whodas.js?v=20261222-whodas';

import {TYPE as URINARY,TITLE as URINARY_TITLE} from '../../../intake/configs/urinary_symptoms_v1.js';
const TYPES = { [URINARY]:URINARY_TITLE, pre_consulta: 'Pré-consulta', pre_consulta_v2: 'Pré-consulta (V2)' };
export const PRE = 'pre_consulta_v2';
export const CATALOG = [{ id: PRE, title: 'Questionário de pré-consulta', purpose: 'Recolha de informação clínica antes da consulta', category: 'pre' }, ...SCALE_CATALOG.map(s => ({ ...s, category:'reuma' })), ...WHODAS_TYPES.map((id,i)=>({id,title:whodasLabel(id),purpose:i?'Avaliação funcional detalhada · 6 domínios':'Avaliação funcional breve',category:'whodas'})), {id:URINARY,title:URINARY_TITLE,purpose:'História e impacto dos sintomas urinários · registo clínico não validado',category:'pelvic'}];
export const normalized = s => String(s ?? '').toLocaleLowerCase('pt-PT').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const intakeLabel = type => TYPES[type] || reumaTitle(type) || whodasLabel(type) || type || 'Questionário';
export function intakeState(row, now = new Date()) {
  if (row.status === 'completed') return { key:'complete', label:'Concluído' };
  if (row.status === 'expired' || (row.expires_at && new Date(row.expires_at) < now)) return { key:'expired', label:'Expirado' };
  if (row.status === 'in_progress') return { key:'progress', label:'Em curso' };
  return { key:'wait', label:'Aguarda RGPD' };
}
export function toggleIntakeSelection(current, id, checked) {
  const next = new Set(current);
  if (!CATALOG.some(item => item.id === id)) return next;
  if (!checked) next.delete(id);
  else {
    if (id === PRE || id===URINARY || isWhodas(id)) next.clear();
    else { next.delete(PRE); next.delete(URINARY); for(const type of WHODAS_TYPES) next.delete(type); }
    next.add(id);
  }
  return next;
}
export function selectedQuestionnaireType(selection) {
  const ids = [...selection];
  if (!ids.length) return null;
  if(ids.includes(URINARY)) return ids.length===1 ? URINARY : null;
  if(ids.some(isWhodas)) return ids.length===1 && isWhodas(ids[0]) ? ids[0] : null;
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

/* Revised scoring rules for the existing GC clinical recording forms.
 * Not a licensed or validated digital version of a PROM. Keep historic versions
 * separate; never infer that an omitted response is zero.
 */
export const SCALE_REVIEW_VERSION = '2026-12-22-r1';
export const ADAPTED_NOTE = 'Registo clínico adaptado; não é a versão digital validada do instrumento. Não equivale a incapacidade médico-legal.';
export const HISTORIC_NOTE = 'Registo anterior à revisão; pontuação original preservada, não verificada. Não comparar com a versão revista.';
export const NO_SCORE_NOTE = 'Instrumento indisponível para nova pontuação; utilizar o formulário oficial.';
const sum = a => a.reduce((s,v)=>s+v,0);
const round = v => Math.round((v+Number.EPSILON)*100)/100;
const int = (v,min,max) => Number.isInteger(v)&&v>=min&&v<=max;
export function choiceValues(e,i){
  return e.choices?.[i]?.map(c=>c.value) || Array.from({length:e.optMax-e.optMin+1},(_,k)=>e.optMin+k);
}
export function scopeFor(e){
  if(e.score==='dash')return 'blocked';
  if(e.score==='hb'||e.score==='sunnybrook')return 'professional';
  if(e.score==='iciq')return 'transcription';
  return 'adapted';
}
export function isAnswered(e,v,i){return choiceValues(e,i).includes(v);}
export function countAnswers(e,values){return values.filter((v,i)=>isAnswered(e,v,i)).length;}
export function scoreScale(e,values,extra={}){
  if(!Array.isArray(values)||values.length!==e.itens.length||scopeFor(e)==='blocked'||e.score==='sunnybrook')return null;
  if(values.some((v,i)=>!isAnswered(e,v,i)))return null;
  const total=sum(values);
  switch(e.score){
    case 'ases': {
      const pain=extra.eva;
      if(values.length!==10||!Number.isFinite(pain)||pain<0||pain>10)return null;
      return round((10-pain)*5+total/30*50);
    }
    case 'prwe': return values.length===15?round(sum(values.slice(0,5))+sum(values.slice(5))/2):null;
    case 'hoos': return values.length?round(100-total/(values.length*4)*100):null;
    case 'faam': return values.length?round(total/(values.length*4)*100):null;
    case 'odi': return values.length===10?round(total/50*100):null;
    case 'soma': return values.length?total:null;
    case 'hb': return values.length===1?values[0]:null;
    case 'iciq': return values.length===3&&int(values[0],0,5)&&[0,2,4,6].includes(values[1])&&int(values[2],0,10)?total:null;
    default: return null;
  }
}
export function scoreSunnybrook(rest,voluntary,synkinesis){
  if(!Array.isArray(rest)||rest.length!==3||!rest.every((v,i)=>int(v,0,i===1?2:1)))return null;
  if(!Array.isArray(voluntary)||voluntary.length!==5||!voluntary.every(v=>int(v,1,5)))return null;
  if(!Array.isArray(synkinesis)||synkinesis.length!==5||!synkinesis.every(v=>int(v,0,3)))return null;
  const r=sum(rest),v=sum(voluntary),s=sum(synkinesis);
  return {rest:r,voluntary:v,synkinesis:s,composite:Math.max(0,Math.min(100,v*4-r*5-s))};
}
export function scaleText(e,n){
  if(n===null||n===undefined||!Number.isFinite(n))return '—';
  if(e.score==='hb')return ['','I','II','III','IV','V','VI'][n]||'—';
  if(e.score==='odi')return n+'%';
  if(e.score==='soma')return n+'/'+(e.optMax*e.itens.length);
  if(e.score==='iciq')return n+'/21';
  if(e.id==='pfp_repouso')return n+'/4';
  if(e.id==='pfp_voluntarios')return n+'/25';
  if(e.id==='pfp_sincinesias')return n+'/15';
  return n+'/100';
}
export function hasStoredScale(e,stored,meta){
  return Boolean(meta||e.evaInput&&stored?.[e.evaInput.id]!=null||stored?.[e.id+'_score']!=null&&stored[e.id+'_score']!=='—'||Array.isArray(stored?.[e.id+'_items'])&&stored[e.id+'_items'].some(v=>v!=null));
}
export function isLegacyScale(e,stored,meta){
  return hasStoredScale(e,stored,meta)&&meta?.version!==SCALE_REVIEW_VERSION;
}

/* Source register, not permission to embed the questionnaires. The source
 * language evidence is distinct from the adapted form implemented in GC. */
const reference = (group, evidence, access, source, study=null) => Object.freeze({group,evidence,access,source,study});
const patient = 'doente', clinician = 'profissional';
const mapi = 'Solicitar versão e autorização digital ao Mapi Research Trust.';
const oxford = 'Solicitar licença e versão PT-PT à Oxford University Innovation.';
const confirm = 'Confirmar condições de utilização e integração digital com os titulares.';
export const SCALE_REFERENCES = Object.freeze({
  quickdash: reference(patient,'Versão PT-PT disponibilizada pelo IWH.','Utilização clínica nas condições do IWH; confirmar autorização para integração no GC. Não alterar o instrumento.','https://dash.iwh.on.ca/translations','https://dash.iwh.on.ca/download'),
  dash: reference(patient,'Versão PT-PT disponibilizada pelo IWH.','Utilização clínica nas condições do IWH; confirmar autorização para integração no GC. Não alterar o instrumento.','https://dash.iwh.on.ca/translations','https://dash.iwh.on.ca/download'),
  ases: reference(patient,'Estudo de tradução, validade e fiabilidade PT-PT, 2015.',confirm,'https://www.scielo.pt/scielo.php?pid=S1646-21222015000400002&script=sci_arttext'),
  oss: reference(patient,'Validação PT-PT publicada em 2018.',oxford,'https://innovation.ox.ac.uk/licence-details/oxford-shoulder-score-oss','https://pubmed.ncbi.nlm.nih.gov/30091954/'),
  oes: reference(patient,'Estudo português de validação apresentado em congresso; evidência publicada limitada.',oxford,'https://innovation.ox.ac.uk/licence-details/oxford-elbow-score-oes','https://www.cnft.pt/uploads/files/CNFt17-LivroDeResumos-QR.pdf#page=24'),
  prwe: reference(patient,'Validação PT-PT apresentada em congresso, 2017.',confirm,'https://www.sralab.org/rehabilitation-measures/patient-rated-wrist-evaluation','https://world.physio/congress-proceeding/cross-cultural-adaptation-and-validation-patient-rated-wrist-evaluation-score'),
  koos: reference(patient,'Versão portuguesa de 42 itens documentada no RIMAS.',mapi,'https://rimas.uc.pt/instrumentos/46/','https://koos.nu/'),
  hoos: reference(patient,'Versão portuguesa LK 2.0 documentada no RIMAS.',mapi,'https://rimas.uc.pt/instrumentos/35/','https://koos.nu/'),
  faam: reference(patient,'Validação PT-PT apresentada em congresso, 2017.',confirm,'https://www.aaos.org/globalassets/quality-and-practice-resources/patient-reported-outcome-measures/lower-extremities/foot-and-ankle-ability-measure.pdf','https://world.physio/congress-proceeding/cross-cultural-adaptation-and-validation-foot-and-ankle-ability-measure-faam'),
  ndi: reference(patient,'Versão portuguesa documentada no RIMAS.',mapi,'https://rimas.uc.pt/instrumentos/109/'),
  odi: reference(patient,'Versão portuguesa 2.0 documentada no RIMAS.',mapi,'https://rimas.uc.pt/instrumentos/57/'),
  oks: reference(patient,'Estudo de validação PT-PT publicado em 2012.',oxford,'https://innovation.ox.ac.uk/licence-details/oxford-knee-score-oks','https://pubmed.ncbi.nlm.nih.gov/21592799/'),
  iciq: reference(patient,'Português europeu disponível no catálogo ICIQ.','Obter módulo e confirmar licença aplicável; os valores no GC são transcritos da ficha preenchida.','https://iciq.net/iciq-ui-sf'),
  hb: reference(clinician,'Classificação clínica; confirmar critérios de graduação.',confirm,'https://iowaprotocols.medicine.uiowa.edu/protocols/house-brackmann-facial-paralysis-scale'),
  sunnybrook: reference(clinician,'Ficha de referência do Sunnybrook; não se confirma validação linguística PT-PT do GC.',confirm,'https://sunnybrook.ca/uploads/FacialGradingSystem.pdf'),
  constant: reference(clinician,'Protocolo de referência; o GC transcreve apenas as componentes.',confirm,'https://www.sralab.org/rehabilitation-measures/constant-murley-score'),
  barthel: reference(clinician,'Índice de desempenho habitual; confirmar versão e critérios padronizados.',confirm,'https://www.sralab.org/rehabilitation-measures/barthel-index'),
  womac: reference(patient,'Dissertação portuguesa de validação registada em 2025; confirmar versão e resultados completos.','Solicitar versão e autorização digital ao titular.','https://www.womac.com/contact/','https://sigarra.up.pt/ffup/pt/pub_geral.pub_view?pi_pub_base_id=727124'),
  fim: reference(clinician,'Instrumento proprietário; versão portuguesa e protocolo do GC não confirmados.','Confirmar licença e requisitos de formação antes de utilizar.','https://cde-fe.ninds.nih.gov/ninds/noc-report/F1313/Functional%20Independence%20Measure%20%28FIM%29'),
  haq_di: reference(patient,'Referência original HAQ-DI; validar a versão europeia portuguesa antes de a implementar.',confirm,'https://techfinder.stanford.edu/technology/health-assessment-questionnaire-haq','https://pmc.ncbi.nlm.nih.gov/articles/PMC165587/'),
  basfi: reference(patient,'Validação PT-PT publicada em 2012.','RIMAS indica utilização livre; confirmar versão e formato digital.','https://rimas.uc.pt/instrumentos/6/'),
  basdai: reference(patient,'Validação PT-PT publicada em 2012.','RIMAS indica utilização livre; confirmar versão e formato digital.','https://rimas.uc.pt/instrumentos/3/')
});
export function referenceForRegion(e,region){
  let key=e.id;
  if(e.score==='dash')key='quickdash';
  else if(e.score==='hoos')key=region==='joelho'||e.titulo?.startsWith('KOOS')?'koos':'hoos';
  else if(e.score==='faam')key='faam';
  else if(['hb','sunnybrook','iciq'].includes(e.score))key=e.score;
  return SCALE_REFERENCES[key]||null;
}
export function referenceForStandalone(id){return SCALE_REFERENCES[id==='oswestry'?'odi':id]||null;}

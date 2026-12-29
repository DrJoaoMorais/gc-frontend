const CONSENT_CONTENT = {
      rgpd: {
        title: 'Declaração de Consentimento — RGPD',
        body: `
          <p>Nos termos do Regulamento Geral sobre a Proteção de Dados (RGPD — Regulamento UE 2016/679), 
          o/a doente abaixo identificado/a presta o seguinte consentimento para o tratamento dos seus 
          dados pessoais e de saúde.</p>
          <p>O responsável pelo tratamento é o médico assistente, no âmbito da prestação de cuidados de 
          saúde. Os dados serão tratados exclusivamente para as finalidades indicadas e não serão 
          cedidos a terceiros sem consentimento expresso.</p>
          <p>Assiste-lhe o direito de acesso, rectificação, apagamento, portabilidade e oposição, 
          exercíveis por escrito junto do médico assistente.</p>
        `
      },
      prp: {
        title: 'Consentimento Informado — PRP (Plasma Rico em Plaquetas)',
        body: `
          <p><strong>O que é o PRP?</strong> O Plasma Rico em Plaquetas é preparado a partir do próprio 
          sangue do doente. Envolve uma colheita venosa, centrifugação para concentrar as plaquetas 
          e posterior injecção na zona a tratar.</p>
          <p><strong>Objectivo terapêutico:</strong> Promover a regeneração tecidular e reduzir a inflamação 
          crónica em patologias músculo-esqueléticas.</p>
          <p><strong>Riscos e complicações possíveis:</strong></p>
          <ul>
            <li>Dor local transitória no local de injecção (24–72h)</li>
            <li>Hematoma ou equimose local</li>
            <li>Infecção (risco muito baixo — procedimento asséptico)</li>
            <li>Reacção vasovagal durante ou após a colheita</li>
            <li>Ausência de resposta clínica (o PRP não garante resultado em todos os doentes)</li>
          </ul>
          <p><strong>Alternativas terapêuticas:</strong> Fisioterapia, infiltração corticosteróide, 
          viscossuplementação, tratamento cirúrgico.</p>
          <p>Declaro que fui informado/a sobre o procedimento, os seus riscos e as alternativas disponíveis, 
          e que tive oportunidade de colocar as minhas dúvidas ao médico assistente.</p>
        `
      },
      acido_hialuronico: {
        title: 'Consentimento Informado — Viscossuplementação (Ácido Hialurónico)',
        body: `
          <p><strong>O que é a viscossuplementação?</strong> A injecção intra-articular de ácido hialurónico 
          tem como objectivo restaurar as propriedades viscoelásticas do líquido sinovial, reduzindo 
          a dor e melhorando a função articular.</p>
          <p><strong>Indicações principais:</strong> Osteoartrose do joelho, ombro, anca e outras articulações.</p>
          <p><strong>Riscos e complicações possíveis:</strong></p>
          <ul>
            <li>Dor e tumefacção local transitória (24–72h)</li>
            <li>Reacção inflamatória articular aguda (pseudo-séptica) — rara</li>
            <li>Infecção articular — risco muito baixo</li>
            <li>Hematoma peri-articular</li>
            <li>Ausência de resposta clínica</li>
          </ul>
          <p><strong>Alternativas terapêuticas:</strong> Fisioterapia, analgésicos, infiltração corticosteróide, 
          PRP, tratamento cirúrgico.</p>
          <p>Declaro que fui informado/a sobre o procedimento, os seus riscos e as alternativas disponíveis, 
          e que tive oportunidade de colocar as minhas dúvidas ao médico assistente.</p>
        `
      },
      corticoide: {
        title: 'Consentimento Informado — Infiltração de Corticosteróide',
        body: `
          <p><strong>O que é uma infiltração de corticosteróide?</strong> Consiste na injecção de um 
          corticosteróide (anti-inflamatório) na região a tratar — articulação, bursa, tendão ou 
          tecidos peri-articulares — com o objectivo de reduzir a inflamação e a dor.</p>
          <p><strong>Riscos e complicações possíveis:</strong></p>
          <ul>
            <li>Dor e tumefacção local transitória após a injecção (24–48h)</li>
            <li>Rubor facial transitório (flush)</li>
            <li>Aumento transitório da glicemia em doentes diabéticos</li>
            <li>Atrofia cutânea ou hipopigmentação local (injecções superficiais repetidas)</li>
            <li>Lesão tendinosa com infiltrações repetidas no mesmo local</li>
            <li>Infecção — risco muito baixo</li>
            <li>Ausência de resposta clínica</li>
          </ul>
          <p><strong>Alternativas terapêuticas:</strong> Fisioterapia, AINEs, viscossuplementação, 
          PRP, tratamento cirúrgico.</p>
          <p>Declaro que fui informado/a sobre o procedimento, os seus riscos e as alternativas disponíveis, 
          e que tive oportunidade de colocar as minhas dúvidas ao médico assistente.</p>
        `
      }
    };
const RGPD_FIELDS = [
        { id: 'rgpd_health_care',       label: 'Tratamento de dados de saúde para prestação de cuidados médicos', sub: 'Necessário para o funcionamento do processo clínico' },
        { id: 'rgpd_contact',           label: 'Contacto para marcações e comunicações clínicas', sub: 'Chamadas, SMS ou e-mail relacionados com a sua saúde' },
        { id: 'rgpd_billing',           label: 'Tratamento de dados para fins de faturação', sub: 'Emissão de recibos e gestão administrativa' },
        { id: 'rgpd_digital_storage',   label: 'Armazenamento digital do processo clínico', sub: 'Consultas, exames e relatórios em sistema seguro' },
        { id: 'rgpd_digital_sign',      label: 'Assinatura digital de documentos clínicos', sub: 'Consentimentos, relatórios e declarações' },
        { id: 'rgpd_reminders',         label: 'Envio de lembretes de consulta', sub: 'Notificações automáticas antes das marcações' },
        { id: 'rgpd_communications',    label: 'Comunicações sobre saúde e bem-estar', sub: 'Informações relevantes para o seu estado clínico' },
        { id: 'rgpd_research',          label: 'Utilização de dados anonimizados para investigação científica', sub: 'Sem identificação pessoal, para fins académicos' },
      ];
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export function renderArchiveHtml(data) {
  const document = CONSENT_CONTENT[data.document_type];
  if (!document || !data.token_id || !data.signature_id || typeof data.signature_png !== 'string' || data.signature_png.length > 300000 || !/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(data.signature_png)) throw new Error('invalid-evidence');
  const date = new Intl.DateTimeFormat('pt-PT',{dateStyle:'long',timeStyle:'short',timeZone:'Europe/Lisbon'}).format(new Date(data.signed_at));
  let answers;
  if (data.document_type==='rgpd') {
    answers=RGPD_FIELDS.map(f=>{
      if(typeof data[f.id]!=='boolean') throw new Error('invalid-response');
      return '<tr><td>'+escapeHtml(f.label)+'</td><td class="answer">'+(data[f.id]?'Sim':'Não')+'</td></tr>';
    }).join('');
  } else {
    answers='<tr><td>Articulação / local</td><td>'+escapeHtml(data.joint_treated)+'</td></tr>';
    if(data.document_type==='prp') answers+='<tr><td>Técnica</td><td>'+escapeHtml(({anatomica:'Anatómica',ecoguiada:'Ecoguiada'})[data.technique]||data.technique)+'</td></tr>';
    answers+='<tr><td>Questões ou observações</td><td>'+escapeHtml(data.patient_questions||'Sem observações')+'</td></tr>';
  }
  return '<!doctype html><html lang="pt"><head><meta charset="utf-8"><style>@page{size:A4;margin:13mm}body{font:10.5pt Arial,sans-serif;color:#14243a}h1{font-size:15pt;color:#0f2d52;margin:10pt 0}h2{font-size:11pt;color:#0f2d52;margin:12pt 0 5pt}.meta{border-bottom:2px solid #0f2d52;padding-bottom:8pt}p,li{line-height:1.35}table{width:100%;border-collapse:collapse;font-size:9pt}td{border-bottom:1px solid #ddd;padding:5pt;vertical-align:top;white-space:pre-wrap;overflow-wrap:anywhere}.answer{font-weight:bold;width:48pt}.sig{break-inside:avoid;border-top:1px solid #aaa;margin-top:12pt;padding-top:6pt}img{display:block;width:220px;max-height:100px;object-fit:contain;object-position:left center}.ref{font-size:8pt;color:#475569;overflow-wrap:anywhere}</style></head><body>'+
    '<div class="meta"><strong>Gestão Clínica — '+escapeHtml(data.clinic_name||'Consulta médica')+'</strong></div><h1>'+escapeHtml(document.title)+'</h1>'+
    '<h2>Identificação</h2><p>Nome: '+escapeHtml(data.patient_name_typed)+'<br>Data e hora da assinatura: '+escapeHtml(date)+'</p><h2>Conteúdo do consentimento</h2>'+document.body+
    '<h2>'+ (data.document_type==='rgpd'?'Respostas individuais':'Dados do procedimento')+'</h2><table>'+answers+'</table>'+
    '<div class="sig"><h2>Assinatura manuscrita captada no ecrã</h2><img alt="Assinatura do doente" src="'+escapeHtml(data.signature_png)+'"><p class="ref">Referência do consentimento: '+escapeHtml(data.token_id)+'<br>Referência da assinatura: '+escapeHtml(data.signature_id)+'</p></div></body></html>';
}

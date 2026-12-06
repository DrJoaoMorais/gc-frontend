const assets = '/assets/agenda-ocr';
const conventionFor = value => conventions.find(([,pattern])=>pattern.test(clean(value)))?.[0];
const clean = value => String(value).normalize('NFD').replace(/\p{Diacritic}/gu,'').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim();
const conventions = [
  ['ADV Tranquilidade',/ADV.*TRANQUILIDADE|TRANQUILIDADE.*ADV/],
  ['Tranquilidade',/TRANQUILIDADE/],
  ['Médis CTT',/MEDIS.*CTT/],
  ['Médis',/MEDIS/],
  ['ADSE',/\bADSE\b/], ['IASFA (ADM)',/\bIASFA\b/], ['PSP',/\bPSP\b/], ['SAD/GNR',/SAD GNR/],
  ['Serviços Sociais CGD',/CAIXA GERAL DE DEPOSITOS/], ['ADV Lusitânia',/LUSITANIA/],
  ['ADV MGEN',/\bMGEN\b/], ['ADV Montepio Geral',/MONTEPIO GERAL/],
  ['ADV SBST',/\bSBST\b|MAIS SINDICATO/], ['ADV UNA',/\bUNA SEGUROS\b/],
  ['ADV Planicare',/PLANICARE/], ['SNQTB Saúde',/SNQTB/], ['Multicare',/MULTICARE/],
  ['Victoria',/VICTORIA/], ['RNA',/\bRNA\b|REDE NACIONAL DE ASSISTENCIA/],
  ['Câmara Municipal de Sintra',/CAMARA MUNICIPAL DE SINTRA/], ['SMAS de Sintra',/MUNICIPALIZADOS.*SINTRA/],
  ['Medicare',/MEDICARE/], ['Fidelidade',/FIDELIDADE/],
];

export function agendaProposal(records,rates) {
  const unique = new Map();
  for (const row of records) {
    const key = [row.date,row.time,row.code,conventionFor(row.organism) || clean(row.organism)].join('|');
    if (!unique.has(key) || unique.get(key).organism.length<row.organism.length) unique.set(key,row);
  }
  const byPatient = new Map();
  const candidates = [...unique.values()].sort((a,b)=>a.time.localeCompare(b.time));
  for (const row of candidates) {
    const key = `${row.date}|${row.code}`;
    byPatient.set(key,(byPatient.get(key) || 0)+1);
  }
  const review = candidates.map(row=>{
    const convention = conventionFor(row.organism);
    const label = clean(convention ?? '');
    const exact = rates.map(([name,,,,id=name])=>({name,id})).filter(({name,id})=>[name,id]
      .some(text=>clean(text)===label || clean(text).startsWith(label+' ')));
    const full = exact.filter(({name,id})=>[name,id].some(text=>clean(text).startsWith(label+' CONSULTA') || clean(text).startsWith(label+' 1 A CONSULTA')));
    const matched = full.length===1 ? full[0] : exact.length===1 ? exact[0] : null;
    const repeated = byPatient.get(`${row.date}|${row.code}`)>1;
    return {time:row.time,organism:row.organism,convention,repeated,
      service:convention && !repeated && matched ? matched.name : '',
      reason:repeated?'Mais de um registo no mesmo dia':!convention?'Serviço por identificar':!matched?'Confirma o serviço correspondente':''};
  });
  return {review,uniqueCount:candidates.length,patientCount:byPatient.size,duplicateCount:records.length-candidates.length};
}

function loadReader() {
  if (globalThis.Tesseract) return Promise.resolve(globalThis.Tesseract);
  return new Promise((resolve,reject)=>{
    const script = document.createElement('script');
    script.src = `${assets}/tesseract.min.js`;
    script.onload = ()=>resolve(globalThis.Tesseract);
    script.onerror = ()=>{script.remove();reject(new Error('Não foi possível iniciar a leitura local.'));};
    document.head.append(script);
  });
}

function extractData(tsv,width,height) {
  const words = tsv.split('\n').slice(1).map(line=>line.split('\t')).filter(c=>c[0]==='5' && c[11]?.trim())
    .map(c=>({x:Number(c[6])/width,y:(Number(c[7])+Number(c[9])/2)/height,text:c[11].trim()}));
  const records = [];
  const anchors = words.filter(w=>w.x<.11 && /\d{2}\/\d{2}\/\d{4}/.test(w.text));
  for (const anchor of anchors) {
    const line = words.filter(w=>Math.abs(w.y-anchor.y)<.016).sort((a,b)=>a.x-b.x);
    const time = line.filter(w=>w.x>.068 && w.x<.15).map(w=>w.text).join('').match(/([01]\d|2[0-3]):[0-5]\d/)?.[0];
    const code = line.find(w=>w.x>.14 && w.x<.23 && /^\d{2,8}$/.test(w.text.replace(/[.,]/g,'')))?.text.replace(/[.,]/g,'');
    const organism = line.filter(w=>w.x>.60).map(w=>w.text).join(' ');
    const date=anchor.text.match(/\d{2}\/\d{2}\/\d{4}/)[0];
    if (time && code && organism) records.push({date,time,code,organism});
  }
  const header = words.map(w=>w.text).join(' ').match(/Encontrados\s+(\d+)\s+registos/i);
  return {records,expected:header ? Number(header[1]) : null};
}

async function makeAgendaCrop(file) {
  const image = await createImageBitmap(file);
  const x = Math.round(image.width*.38);
  const y = Math.round(image.height*.232);
  const width = Math.round(image.width*.56);
  const height = Math.round(image.height*.664);
  const canvas = document.createElement('canvas');
  canvas.width=width; canvas.height=height;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(image,x,y,width,height,0,0,width,height);
  const header = document.createElement('canvas');
  header.width=Math.round(image.width*.24);
  header.height=Math.round(image.height*.06);
  header.getContext('2d').drawImage(image,Math.round(image.width*.52),Math.round(image.height*.277),
    header.width,header.height,0,0,header.width,header.height);
  image.close();
  const pixels=ctx.getImageData(0,0,width,height);
  for (let row=0;row<height;row++) {
    const sample=(row*width+Math.floor(width*.008))*4;
    const selected=pixels.data[sample+1]-pixels.data[sample]>40
      && pixels.data[sample+2]-pixels.data[sample]>30;
    if (!selected) continue;
    for (let col=0;col<width;col++) {
      const i=(row*width+col)*4;
      const light=(pixels.data[i]+pixels.data[i+1]+pixels.data[i+2])/3;
      const shade=light>145?0:255;
      pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=shade;
    }
  }
  ctx.putImageData(pixels,0,0);
  // Patient names occupy their own column in the full Clicloud screenshot.
  ctx.fillStyle='#fff';
  ctx.fillRect(Math.floor(width*.24),0,Math.floor(width*.38),height);
  return {canvas,header};
}

export async function readClicloudAgenda(files,day,onProgress) {
  const {createWorker}=await loadReader();
  const absolute = path => new URL(path,location.origin).href;
  const worker=await createWorker('por',1,{
    workerPath:absolute(`${assets}/worker.min.js`),
    corePath:absolute(`${assets}/tesseract-core-lstm.wasm.js`),
    langPath:absolute(assets),workerBlobURL:false,cacheMethod:'none'
  });
  const result={records:[],expected:null,otherDates:0,unreadableImages:0};
  try {
    await worker.setParameters({tessedit_pageseg_mode:11});
    for (const [index,file] of files.entries()) {
      onProgress(index+1,files.length);
      const {canvas,header}=await makeAgendaCrop(file);
      const {data}=await worker.recognize(canvas,{}, {tsv:true,text:false});
      const {records,expected}=extractData(data.tsv,canvas.width,canvas.height);
      if (!records.length) result.unreadableImages++;
      result.records.push(...records.filter(row=>!day || row.date===day));
      result.otherDates+=day ? records.filter(row=>row.date!==day).length : 0;
      result.expected ??= expected;
      if (result.expected==null) {
        const {data:heading}=await worker.recognize(header);
        const total=heading.text.match(/Encontrad[oa]s?\s+(\d+)\s+registos/i);
        if (total) result.expected=Number(total[1]);
      }
    }
  } finally {await worker.terminate();}
  return result;
}

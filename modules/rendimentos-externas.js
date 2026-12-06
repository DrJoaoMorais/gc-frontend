const cintramedicaRates = [
  ['Fidelidade · consulta',1500,0,1500],['Médis CTT · consulta',2500,625,1875],
  ['Infiltração de partes moles',5000,2500,2500],['ADSE · consulta MFR',3500,875,2625],
  ['IASFA (ADM) · consulta MFR',3500,875,2625],['PSP · consulta MFR',3500,875,2625],
  ['SAD/GNR · consulta MFR',3500,875,2625],['ADV Lusitânia · 1.ª consulta',3600,900,2700],
  ['ADV MGEN · consulta seguinte',3600,900,2700],['ADV Montepio Geral · 1.ª consulta',3600,900,2700],
  ['ADV SBST · consulta seguinte',3600,900,2700],['ADV UNA · consulta seguinte',3600,900,2700],
  ['ADV Planicare · consulta seguinte',3600,900,2700],['ADV Tranquilidade · 1.ª consulta',3600,900,2700],
  ['Serviços Sociais CGD · consulta seguinte',3600,900,2700],['Médis · consulta',3700,925,2775],
  ['Tranquilidade · consulta',3750,938,2813],['SNQTB Saúde · consulta',3800,950,2850],
  ['Multicare · consulta',3850,963,2888],['Victoria · consulta',3850,963,2888],
  ['RNA · consulta',3900,975,2925],['Câmara Municipal de Sintra · consulta',4000,1000,3000],
  ['SMAS de Sintra · consulta',4000,1000,3000],['Relatório clínico · avaliação médica de Fisiatria',5000,1250,3750],
  ['Medicare · consulta',5500,1375,4125],['Consulta particular de Fisiatria',9500,2375,7125],
  ['Plasma rico em plaquetas (músculo-esquelético)',25000,10000,15000]
];

const bucket = 'gc-agendas-externas';
const allowedImages = new Set(['image/png','image/jpeg','image/webp','image/heic','image/heif']);
const money = new Intl.NumberFormat('pt-PT',{style:'currency',currency:'EUR'});
const cents = value => value == null || value === '' ? null : Math.round(Number(value)*100);
const searchKey = value => value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
const amount = value => value == null ? '—' : money.format(value/100);

export function mergeClinicRates(entity,rows) {
  const values = rows.map(row=>[row.subsistema,cents(row.valor_cobrado),cents(row.valor_clinica),cents(row.preco)]);
  if (entity==='Cintramédica') {
    const keys = new Set(values.map(row=>searchKey(row[0])));
    values.push(...cintramedicaRates.filter(row=>!keys.has(searchKey(row[0]))));
  }
  if (entity==='Fisicontrol' && !values.some(row=>searchKey(row[0])===searchKey('Consulta de Reabilitação Metabólica'))) {
    values.push(['Consulta de Reabilitação Metabólica',null,null,null]);
  }
  return values;
}

export function clinicDayTotals(rates,counts) {
  const snapshot = [];
  let total = 0;
  rates.forEach(([subsistema,cobrado,clinica,medico],i)=>{
    const n = Number(counts[i] || 0);
    if (!Number.isSafeInteger(n) || n<0) throw new Error('Revê as quantidades.');
    if (!n) return;
    if (medico==null) throw new Error(`Define os honorários de ${subsistema}.`);
    const subtotal = n*medico;
    total += subtotal;
    snapshot.push({subsistema,n,preco:medico/100,subtotal:subtotal/100,
      valor_cobrado:cobrado==null?null:cobrado/100,valor_clinica:clinica==null?null:clinica/100});
  });
  return {total,snapshot};
}

export async function bindExternalClinic(host,{sb,entity,save,onSaved,escape}) {
  const {data,error} = await sb.from('entidade_subsistemas')
    .select('subsistema,preco,valor_cobrado,valor_clinica').eq('entidade_id',entity.id).eq('ativo',true).order('subsistema');
  if (!host.isConnected) return;
  if (error) {
    host.textContent = 'Não foi possível carregar os valores por serviço.';
    return;
  }
  let rates = mergeClinicRates(entity.nome,data || []);
  let files = [];
  const status = text => {host.querySelector('[data-status]').textContent=text;};
  host.innerHTML = `
    <div class="rd-external-grid">
      <form data-day-form class="rd-external-card">
        <h4>Registo do dia</h4>
        <label>Data das consultas<input type="date" name="date" required></label>
        <label>Honorários do dia (€)<input type="number" step=".01" min=".01" name="amount" required></label>
        <label class="rd-image-drop">Anexar ou arrastar imagens da agenda<input type="file" accept="image/png,image/jpeg,image/webp,image/heic,image/heif" multiple></label>
        <span data-file-count></span>
        <button type="submit" class="gc-btn">Registar dia</button>
      </form>
      <section class="rd-external-card">
        <h4>Valores por serviço</h4>
        <input type="search" placeholder="Pesquisar serviço ou convenção" aria-label="Pesquisar serviço ou convenção" data-search>
        <div class="rd-external-scroll"><table><thead><tr><th>Serviço / convenção</th><th>Cobrado</th><th>Clínica</th><th>Honorários</th><th>Quantidade</th></tr></thead><tbody></tbody></table></div>
        <button type="button" class="gc-btn" data-calculate>Usar honorários calculados</button>
        <form data-rate-form class="rd-rate-form">
          <h4>Adicionar ou atualizar serviço</h4>
          <label>Serviço ou convenção<input name="name" maxlength="120" required></label>
          <label>Cobrado (€)<input name="charged" type="number" min="0" step=".01"></label>
          <label>Clínica (€)<input name="clinic" type="number" min="0" step=".01"></label>
          <label>Honorários (€)<input name="doctor" type="number" min="0" step=".01" required></label>
          <button type="submit" class="gc-btn">Guardar serviço</button>
        </form>
      </section>
    </div><p role="status" data-status></p>`;
  const day = host.querySelector('[data-day-form]');
  const config = host.querySelector('[data-rate-form]');
  const search = host.querySelector('[data-search]');
  const body = host.querySelector('tbody');
  const fileInput = day.querySelector('[type=file]');
  const quantities = new Map();
  function drawRates() {
    const term = searchKey(search.value.trim());
    body.innerHTML = rates.map(([name,charged,clinic,doctor],i)=>`<tr ${searchKey(name).includes(term)?'':'hidden'}>
      <th scope="row"><button type="button" data-edit-rate="${i}">${escape(name)}</button></th>
      <td>${amount(charged)}</td><td>${amount(clinic)}</td><td>${amount(doctor)}</td>
      <td><input aria-label="Quantidade · ${escape(name)}" data-quantity="${i}" type="number" min="0" step="1" value="${Number(quantities.get(name) || 0)}"></td></tr>`).join('');
  }
  const calculate = () => clinicDayTotals(rates,rates.map(([name])=>quantities.get(name)));
  const addFiles = incoming => {
    for (const file of incoming) {
      if (!allowedImages.has(file.type) || file.size>10485760) { status('Usa imagens PNG, JPEG, WebP ou HEIC até 10 MB.'); continue; }
      if (!files.some(f=>f.name===file.name && f.size===file.size && f.lastModified===file.lastModified)) files.push(file);
    }
    host.querySelector('[data-file-count]').textContent = files.length ? `${files.length} imagem(ns)` : '';
  };
  fileInput.onchange=()=>{ addFiles(fileInput.files); fileInput.value=''; };
  const drop = fileInput.closest('label');
  drop.ondragover=event=>event.preventDefault();
  drop.ondrop=event=>{event.preventDefault();addFiles(event.dataTransfer.files);};
  body.oninput=event=>{
    if (event.target.dataset.quantity==null) return;
    quantities.set(rates[Number(event.target.dataset.quantity)][0],event.target.value);
  };
  search.oninput=drawRates;
  body.onclick=event=>{
    const button=event.target.closest('[data-edit-rate]');
    if (!button) return;
    const [name,charged,clinic,doctor]=rates[Number(button.dataset.editRate)];
    config.elements.name.value=name;
    for (const [field,value] of [['charged',charged],['clinic',clinic],['doctor',doctor]]) config.elements[field].value=value==null?'':value/100;
    config.elements.name.focus();
  };
  host.querySelector('[data-calculate]').onclick=()=>{
    try {
      const {total}=calculate();
      if (!total) {status('Indica a quantidade e os honorários dos serviços.');return;}
      day.elements.amount.value=(total/100).toFixed(2);
      status(`Honorários calculados: ${amount(total)}.`);
    } catch (e) {status(e.message);}
  };
  config.onsubmit=async event=>{
    event.preventDefault();
    const name=config.elements.name.value.trim();
    if (!name) return;
    const button=config.querySelector('button');
    button.disabled=true;
    const [charged,clinic,doctor]=['charged','clinic','doctor'].map(key=>cents(config.elements[key].value));
    try {
      const key=rates.find(rate=>searchKey(rate[0])===searchKey(name))?.[0] || name;
      const {error}=await sb.from('entidade_subsistemas').upsert({entidade_id:entity.id,subsistema:key,
        valor_cobrado:charged==null?null:charged/100,valor_clinica:clinic==null?null:clinic/100,preco:doctor/100,ativo:true},
        {onConflict:'entidade_id,subsistema'});
      if (error) throw error;
      rates=[...rates.filter(rate=>rate[0]!==key),[key,charged,clinic,doctor]];
      config.reset();
      drawRates();
      status('Serviço guardado.');
    } catch (error) {console.error(error);status('Não foi possível guardar o serviço.');}
    finally {button.disabled=false;}
  };
  day.onsubmit=async event=>{
    event.preventDefault();
    const date=day.elements.date.value;
    const total=Number(day.elements.amount.value);
    const button=day.querySelector('button');
    let snapshot;
    try {({snapshot}=calculate());} catch (error) {status(error.message);return;}
    const uploaded=[];
    button.disabled=true;
    let saved=false;
    try {
      if (files.length) {
        const {data,error}=await sb.auth.getUser();
        if (error || !data?.user?.id) throw error || new Error('Sessão indisponível');
        for (const file of files) {
          const key=`${data.user.id}/${crypto.randomUUID()}`;
          const {error: uploadError}=await sb.storage.from(bucket).upload(key,file,{contentType:file.type,upsert:false});
          if (uploadError) throw uploadError;
          uploaded.push(key);
        }
      }
      await save({entidade_id:entity.id,data_inicio:date,data_fim:date,tipo:'dia',valor_dia:0,
        descricao:'Consultas e atos clínicos',valor_calculado:total,valor_manual:total,
        subsistemas:snapshot.length?snapshot:null,imagens_agenda:uploaded});
      saved=true;
      status('Dia registado.');
      await onSaved(date);
    } catch (error) {
      console.error(error);
      if (!saved && uploaded.length) await sb.storage.from(bucket).remove(uploaded);
      status(saved?'Dia registado. Atualiza a lista para o consultar.':'Não foi possível guardar o dia.');
    } finally {button.disabled=false;}
  };
  drawRates();
}

export async function openExternalAgendaImages(host,sb,keys) {
  host.replaceChildren();
  for (const key of keys) {
    const {data,error}=await sb.storage.from(bucket).createSignedUrl(key,60);
    if (error || !data?.signedUrl) continue;
    const link=document.createElement('a');
    link.href=data.signedUrl;
    link.target='_blank';
    link.rel='noopener noreferrer';
    link.textContent=`Abrir imagem ${host.children.length+1}`;
    host.append(link);
  }
  if (!host.children.length) host.textContent='Sem imagens disponíveis para esta sessão.';
}

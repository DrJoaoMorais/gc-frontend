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
const imageExtensions = {png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',heic:'image/heic',heif:'image/heif'};
const money = new Intl.NumberFormat('pt-PT',{style:'currency',currency:'EUR'});
const cents = value => value == null || value === '' ? null : Math.round(Number(value)*100);
const searchKey = value => value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
const amount = value => value == null ? '—' : money.format(value/100);

const serviceOrder = new Intl.Collator('pt-PT',{sensitivity:'base',numeric:true});
const sortServices = (left,right) => serviceOrder.compare(left[0],right[0]);

export function mergeClinicRates(entity,rows) {
  const values = rows.filter(row=>row.ativo!==false).map(row=>[row.nome_visivel || row.subsistema,cents(row.valor_cobrado),cents(row.valor_clinica),row.honorarios_por_definir?null:cents(row.preco),row.subsistema]);
  const keys = new Set(rows.map(row=>searchKey(row.subsistema)));
  for (const row of cintramedicaRates) {
    if (!keys.has(searchKey(row[0]))) values.push(entity==='Cintramédica' ? row : [row[0],null,null,null]);
  }
  if (entity==='Fisicontrol' && !keys.has(searchKey('Consulta de Reabilitação Metabólica'))) {
    values.push(['Consulta de Reabilitação Metabólica',null,null,null]);
  }
  return values.sort(sortServices);
}

export function clinicDayTotals(rates,counts) {
  const snapshot = [];
  let total = 0;
  rates.forEach(([nome,cobrado,clinica,medico,subsistema=nome],i)=>{
    const n = Number(counts[i] || 0);
    if (!Number.isSafeInteger(n) || n<0) throw new Error('Revê as quantidades.');
    if (!n) return;
    if (medico==null) throw new Error(`Define os honorários de ${nome}.`);
    const subtotal = n*medico;
    total += subtotal;
    snapshot.push({subsistema,nome_servico:nome,n,preco:medico/100,subtotal:subtotal/100,
      valor_cobrado:cobrado==null?null:cobrado/100,valor_clinica:clinica==null?null:clinica/100});
  });
  return {total,snapshot};
}

export async function bindExternalClinic(host,{sb,entity,save,onSaved,escape}) {
  const {data,error} = await sb.from('entidade_subsistemas')
    .select('subsistema,preco,valor_cobrado,valor_clinica,ativo,nome_visivel,honorarios_por_definir').eq('entidade_id',entity.id).order('subsistema');
  if (!host.isConnected) return;
  if (error) {
    host.textContent = 'Não foi possível carregar os valores por serviço.';
    return;
  }
  let rates = mergeClinicRates(entity.nome,data || []);
  const storedNames = new Map((data || []).map(row=>[searchKey(row.subsistema),row.subsistema]));
  let files = [];
  const status = text => {host.querySelector('[data-status]').textContent=text;};
  host.innerHTML = `
    <div class="rd-external-grid">
      <form data-day-form class="rd-external-card">
        <h4>Registo do dia</h4>
        <label>Data das consultas<input type="date" name="date" required></label>
        <label>Honorários do dia (€)<input type="number" step=".01" min=".01" name="amount" required></label>
        <div class="rd-image-drop" tabindex="0" aria-label="Imagens da agenda. Arrasta ou cola aqui.">
          <strong>Imagens da agenda</strong>
          <div class="rd-image-actions">
            <label class="gc-btn rd-image-select">Escolher imagens<input type="file" accept="image/png,image/jpeg,image/webp,image/heic,image/heif,.heic,.heif" multiple></label>
            <span>ou arrasta ou cola aqui com ⌘V</span>
          </div>
          <div data-file-count role="status">Ainda sem imagens.</div>
          <ul data-file-list hidden></ul>
          <small data-file-error role="alert"></small>
        </div>
        ${entity.nome==='Cintramédica' ? '<div class="rd-image-read"><button type="button" class="gc-btn" data-read-agenda disabled>Ler imagens do Clicloud</button><small>Usa capturas completas de «Consultas Efetuadas».</small></div>' : ''}
        <button type="submit" class="gc-btn">Registar dia</button>
      </form>
      <section class="rd-external-card">
        <div class="rd-services-heading">
          <h4>Valores por serviço</h4>
          <button type="button" class="gc-btn" data-new-rate>+ Novo serviço</button>
        </div>
        <input type="search" placeholder="Pesquisar serviço ou convenção" aria-label="Pesquisar serviço ou convenção" data-search>
        <div data-rate-home>
          <form data-rate-form class="rd-rate-form" hidden>
            <h4 data-rate-title>Novo serviço</h4>
            <div class="rd-rate-fields">
              <label data-rate-name>Serviço ou convenção<input name="name" maxlength="120" required></label>
              <label>Cobrado (€)<input name="charged" type="number" min="0" step=".01"></label>
              <label>Clínica (€)<input name="clinic" type="number" min="0" step=".01"></label>
              <label>Honorários (€)<input name="doctor" type="number" min="0" step=".01"></label>
            </div>
            <div class="rd-rate-actions"><button type="submit" class="gc-btn">Guardar alterações</button>
              <button type="button" class="gc-btn" data-cancel-rate>Cancelar</button>
              <button type="button" class="gc-btn rd-remove-rate" data-remove-rate hidden>Retirar da lista</button></div>
          </form>
        </div>
        <div class="rd-external-scroll"><table><thead><tr><th>Serviço / convenção</th><th>Cobrado</th><th>Clínica</th><th>Honorários</th><th>Qtd.</th><th aria-label="Editar"></th></tr></thead><tbody></tbody></table></div>
        <div class="rd-services-total"><button type="button" class="gc-btn" data-calculate>Usar honorários calculados</button></div>
      </section>
    </div><p role="status" data-status></p><section data-agenda-review class="rd-agenda-review" hidden></section>`;
  const day = host.querySelector('[data-day-form]');
  const config = host.querySelector('[data-rate-form]');
  const search = host.querySelector('[data-search]');
  const body = host.querySelector('tbody');
  const fileInput = day.querySelector('[type=file]');
  const quantities = new Map();
  let calculatedAmount = null;
  function invalidateCalculatedAmount() {
    if (calculatedAmount!=null && day.elements.amount.value===calculatedAmount) {
      day.elements.amount.value='';
    }
    calculatedAmount=null;
  }
  day.elements.amount.oninput=()=>{calculatedAmount=null;};
  const configHome = host.querySelector('[data-rate-home]');
  let editingIndex = null;
  let editorOpen = false;
  function placeEditor() {
    configHome.append(config);
    config.hidden = !editorOpen;
    if (!editorOpen || editingIndex==null) return;
    const selected = body.querySelector(`tr[data-rate-row="${editingIndex}"]`);
    if (!selected || selected.hidden) return;
    const editorRow = body.insertRow(selected.rowIndex);
    editorRow.className = 'rd-rate-editor-row';
    const cell = editorRow.insertCell();
    cell.colSpan = 6;
    cell.append(config);
  }
  function drawRates() {
    configHome.append(config);
    const term = searchKey(search.value.trim());
    body.innerHTML = rates.map(([name,charged,clinic,doctor],i)=>`<tr data-rate-row="${i}" class="${editorOpen&&editingIndex===i?'rd-rate-selected':''}" ${searchKey(name).includes(term)?'':'hidden'}>
      <th scope="row">${escape(name)}</th>
      <td>${amount(charged)}</td><td>${amount(clinic)}</td><td class="rd-doctor-value">${amount(doctor)}</td>
      <td><input aria-label="Quantidade · ${escape(name)}" data-quantity="${i}" type="number" min="0" step="1" value="${Number(quantities.get(name) || 0)}"></td>
      <td><button class="rd-edit-rate" type="button" data-edit-rate="${i}" aria-expanded="${editorOpen&&editingIndex===i}" aria-label="Editar serviço · ${escape(name)}">Editar serviço</button></td></tr>`).join('');
    placeEditor();
  }
  const calculate = () => clinicDayTotals(rates,rates.map(([name])=>quantities.get(name)));
  const drop = fileInput.closest('.rd-image-drop');
  const fileList = drop.querySelector('[data-file-list]');
  let readingAgenda=false;
  function refreshImages() {
    drop.querySelector('[data-file-count]').textContent = files.length
      ? `${files.length} ${files.length===1?'imagem pronta':'imagens prontas'}.`
      : 'Ainda sem imagens.';
    fileList.hidden = files.length===0;
    fileList.innerHTML = files.map((file,index)=>`<li><span>${escape(file.name)}</span><button type="button" data-remove-file="${index}" aria-label="Remover ${escape(file.name)}">Remover</button></li>`).join('');
    const button = host.querySelector('[data-read-agenda]');
    if (button) button.disabled = !files.length || readingAgenda;
    host.querySelector('[data-agenda-review]').hidden=true;
  }
  function addFiles(incoming) {
    let rejected=0;
    for (const file of incoming) {
      const extension=file.name.split('.').at(-1).toLowerCase();
      const type=allowedImages.has(file.type) ? file.type : imageExtensions[extension];
      if (!type || !file.size || file.size>10485760) {rejected++; continue;}
      if (files.some(f=>f.name===file.name && f.size===file.size && f.lastModified===file.lastModified)) continue;
      files.push(type===file.type ? file : new File([file],file.name,{type,lastModified:file.lastModified}));
    }
    drop.querySelector('[data-file-error]').textContent = rejected
      ? 'Alguns ficheiros não foram aceites. Usa PNG, JPEG, WebP ou HEIC até 10 MB por imagem.' : '';
    refreshImages();
  }
  fileInput.onchange=()=>{ addFiles(fileInput.files); fileInput.value=''; };
  drop.ondragover=event=>{event.preventDefault();drop.classList.add('rd-image-hover');};
  drop.ondragleave=event=>{if (!drop.contains(event.relatedTarget)) drop.classList.remove('rd-image-hover');};
  drop.ondrop=event=>{event.preventDefault();drop.classList.remove('rd-image-hover');addFiles(event.dataTransfer.files);};
  host.addEventListener('paste',event=>{
    const incoming=[...(event.clipboardData?.files ?? [])];
    if (!incoming.length) return;
    event.preventDefault();
    addFiles(incoming);
  });
  fileList.onclick=event=>{
    const button=event.target.closest('[data-remove-file]');
    if (!button) return;
    files.splice(Number(button.dataset.removeFile),1);
    refreshImages();
    drop.focus();
  };
  body.oninput=event=>{
    if (event.target.dataset.quantity==null) return;
    invalidateCalculatedAmount();
    quantities.set(rates[Number(event.target.dataset.quantity)][0],event.target.value);
  };
  search.oninput=drawRates;
  function openEditor(index=null) {
    if (config.querySelector('[type=submit]').disabled) return;
    config.reset();
    editingIndex=index;
    editorOpen=true;
    const existing = index==null ? null : rates[index];
    config.querySelector('[data-rate-title]').textContent = existing ? `Editar serviço · ${existing[0]}` : 'Novo serviço';
    config.elements.name.value=existing?.[0] || '';
    config.querySelector('[data-remove-rate]').hidden=!existing;
    if (existing) {
      for (const [i,field] of ['charged','clinic','doctor'].entries()) {
        config.elements[field].value=existing[i+1]==null?'':existing[i+1]/100;
      }
    }
    drawRates();
    config.elements.name.focus();
  }
  host.querySelector('[data-new-rate]').onclick=()=>openEditor();
  config.querySelector('[data-cancel-rate]').onclick=()=>{
    editorOpen=false; drawRates();
    (editingIndex==null ? host.querySelector('[data-new-rate]') : body.querySelector(`[data-edit-rate="${editingIndex}"]`))?.focus();
  };
  config.querySelector('[data-remove-rate]').onclick=async()=>{
    if (editingIndex==null) return;
    const [name,charged,clinic,doctor,original=name] = rates[editingIndex];
    if (!window.confirm(`Retirar «${name}» da lista desta clínica? Os dias já registados conservam os seus valores.`)) return;
    const buttons = [...config.querySelectorAll('button')];
    buttons.forEach(button=>{button.disabled=true;});
    try {
      const knownName = storedNames.get(searchKey(original));
      let error;
      if (knownName) {
        const response = await sb.from('entidade_subsistemas').update({ativo:false})
          .eq('entidade_id',entity.id).eq('subsistema',knownName).select('subsistema').single();
        error = response.error;
      } else {
        const response = await sb.from('entidade_subsistemas').upsert({entidade_id:entity.id,subsistema:original,
          preco:(doctor ?? 0)/100,valor_cobrado:charged==null?null:charged/100,valor_clinica:clinic==null?null:clinic/100,ativo:false},
          {onConflict:'entidade_id,subsistema'});
        error = response.error;
      }
      if (error) throw error;
      storedNames.set(searchKey(original),knownName || original);
      invalidateCalculatedAmount();
      quantities.delete(name);
      rates.splice(editingIndex,1);
      editorOpen=false;
      editingIndex=null;
      drawRates();
      search.focus();
      status('Serviço retirado da lista desta clínica.');
    } catch (error) {console.error(error);status('Não foi possível retirar o serviço.');}
    finally {buttons.forEach(button=>{button.disabled=false;});}
  };
  body.onclick=event=>{
    const button=event.target.closest('[data-edit-rate]');
    if (button) openEditor(Number(button.dataset.editRate));
  };
  host.querySelector('[data-calculate]').onclick=()=>{
    try {
      const {total}=calculate();
      if (!total) {status('Indica a quantidade e os honorários dos serviços.');return;}
      calculatedAmount=(total/100).toFixed(2);
      day.elements.amount.value=calculatedAmount;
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
      if (rates.some((rate,index)=>index!==editingIndex && (searchKey(rate[0])===searchKey(name) || searchKey(rate[4] ?? rate[0])===searchKey(name)))) {
        status('Já existe um serviço com esse nome nesta clínica.');
        return;
      }
      const previous = editingIndex==null ? null : rates[editingIndex];
      const key = previous ? previous[4] ?? previous[0] : storedNames.get(searchKey(name)) || name;
      const {error}=await sb.from('entidade_subsistemas').upsert({entidade_id:entity.id,subsistema:key,
        valor_cobrado:charged==null?null:charged/100,valor_clinica:clinic==null?null:clinic/100,preco:(doctor ?? 0)/100,ativo:true,
        nome_visivel:name===key?null:name,honorarios_por_definir:doctor==null},
        {onConflict:'entidade_id,subsistema'});
      if (error) throw error;
      storedNames.set(searchKey(key),key);
      invalidateCalculatedAmount();
      if (previous && previous[0]!==name && quantities.has(previous[0])) {
        quantities.set(name,quantities.get(previous[0]));
        quantities.delete(previous[0]);
      }
      const updated = [name,charged,clinic,doctor,key];
      if (editingIndex==null) rates.push(updated);
      else rates[editingIndex]=updated;
      rates.sort(sortServices);
      const focusIndex = rates.indexOf(updated);
      editorOpen=false;
      if (!searchKey(name).includes(searchKey(search.value.trim()))) search.value = "";
      drawRates();
      body.querySelector(`[data-edit-rate="${focusIndex}"]`)?.focus();
      status('Valores guardados. Os dias já registados mantêm os valores anteriores.');
    } catch (error) {console.error(error);status('Não foi possível guardar o serviço.');}
    finally {button.disabled=false;}
  };
  const readButton = host.querySelector('[data-read-agenda]');
  const review = host.querySelector('[data-agenda-review]');
  if (readButton) readButton.onclick=async()=>{
    readingAgenda=true;
    readButton.disabled=true;
    review.hidden=true;
    try {
      const {agendaProposal,readClicloudAgenda} = await import('./rendimentos-agenda-ocr.js');
      const date=day.elements.date.value.split('-').reverse().join('/');
      const sourceFiles=[...files];
      const result=await readClicloudAgenda(sourceFiles,date,(index,total)=>status(`A ler imagem ${index} de ${total}…`));
      if (!host.isConnected) return;
      if (files.length!==sourceFiles.length || files.some((file,i)=>file!==sourceFiles[i])) {status('A seleção de imagens mudou. Volta a ler a agenda.');return;}
      if (!result.records.length) {status('Não foram lidas linhas para este dia. Confirma a data e usa capturas completas do Clicloud.');return;}
      const dates=[...new Set(result.records.map(record=>record.date))];
      if (dates.length!==1) {status('As imagens incluem várias datas. Escolhe a data das consultas e volta a ler.');return;}
      const reviewedDate=dates[0].split('/').reverse().join('-');
      if (!date) day.elements.date.value=reviewedDate;
      const proposal=agendaProposal(result.records,rates);
      const pending=proposal.review.filter(row=>!row.service);
      const selections=new Map(proposal.review.filter(row=>row.service).map(row=>[row,row.service]));
      const notes=[
        result.expected!=null ? `Clicloud: ${result.expected} registos.` : '',
        result.expected!=null && result.expected!==proposal.uniqueCount ? 'O total lido difere do Clicloud. Confere a lista original e completa as quantidades em falta.' : result.expected==null ? 'Confirma que as capturas cobrem toda a lista.' : '',
        result.otherDates || result.unreadableImages ? 'Algumas imagens ou linhas ficaram de fora da leitura do dia.' : '',
      ].filter(Boolean).join(' ');
      review.innerHTML=`
        <h4>Conferir leitura da agenda</h4>
        <p>${proposal.uniqueCount} registos lidos · ${proposal.patientCount} utentes distintos · ${proposal.duplicateCount} repetições entre capturas removidas.</p>
        <p>${notes}</p><p data-agenda-count></p><div data-agenda-totals></div>
        ${pending.length ? `<details><summary>${pending.length} registo(s) para classificar</summary>
          ${pending.map((row,index)=>`<div class="rd-agenda-pending">
            <div><strong>${escape(row.time)} · ${escape(row.organism)}</strong><small>${escape(row.reason)}</small></div>
            <input type="search" aria-label="Pesquisar serviço para ${escape(row.time)}" placeholder="Pesquisar serviço" data-review-search="${index}">
            <div data-review-matches></div>
          </div>`).join('')}</details>` : ''}
        <button type="button" class="gc-btn" data-apply-agenda>Preencher quantidades conferidas</button>`;
      const counts=()=>{
        const totals=new Map();
        for (const service of selections.values()) totals.set(service,(totals.get(service) || 0)+1);
        return totals;
      };
      const drawTotals=()=>{
        const total=[...selections].filter(([row,service])=>{
          const rate=rates.find(rate=>rate[0]===service);
          const isConsultation = /consulta/i.test(rate?.[4] ?? service);
          return isConsultation || (row.service===service && !!row.convention && !row.repeated);
        }).length;
        const other=selections.size-total;
        review.querySelector('[data-agenda-count]').textContent = `${total} consultas propostas · ${other} ${other===1?'outro ato classificado':'outros atos classificados'} · ${proposal.review.length-selections.size} por classificar.`;
        review.querySelector('[data-agenda-totals]').textContent=[...counts()]
          .sort(([a],[b])=>serviceOrder.compare(a,b)).map(([name,n])=>`${name}: ${n}`).join(' · ');
      };
      review.oninput=event=>{
        const field=event.target.closest('[data-review-search]');
        if (!field) return;
        const row=pending[Number(field.dataset.reviewSearch)];
        selections.delete(row);
        const matches=field.closest('.rd-agenda-pending').querySelector('[data-review-matches]');
        const term=searchKey(field.value.trim());
        matches.innerHTML=term ? rates.map(([name],index)=>({name,index})).filter(({name})=>searchKey(name).includes(term)).slice(0,5)
          .map(({name,index})=>`<button type="button" class="gc-btn" data-review-rate="${index}">${escape(name)}</button>`).join(''):'';
        drawTotals();
      };
      review.onclick=event=>{
        const choice=event.target.closest('[data-review-rate]');
        if (choice) {
          const field=choice.closest('.rd-agenda-pending').querySelector('[data-review-search]');
          const name=rates[Number(choice.dataset.reviewRate)][0];
          selections.set(pending[Number(field.dataset.reviewSearch)],name);
          field.value=name;
          choice.parentElement.replaceChildren();
          drawTotals();
        }
        if (event.target.closest('[data-apply-agenda]')) {
          if (day.elements.date.value!==reviewedDate) {status('A data mudou. Volta a ler as imagens para esse dia.');return;}
          const proposed=counts();
          if (!proposed.size || [...proposed.keys()].some(name=>!rates.some(rate=>rate[0]===name))) {status('Revê os serviços e volta a ler a agenda.');return;}
          if ([...proposed.keys()].some(name=>Number(quantities.get(name) || 0)>0) &&
              !window.confirm('Substituir as quantidades já introduzidas para os serviços desta proposta?')) return;
          invalidateCalculatedAmount();
          for (const [name,n] of proposed) quantities.set(name,String(n));
          search.value='';
          drawRates();
          host.querySelector('[data-calculate]').click();
          if (selections.size<proposal.review.length) status('Quantidades reconhecidas preenchidas. Confere os registos restantes antes de guardar o dia.');
        }
      };
      drawTotals();
      review.hidden=false;
      review.scrollIntoView({block:'nearest'});
      status('Revê a proposta antes de a aplicar.');
    } catch (error) {
      console.error('Falha na leitura local da agenda.',error);
      status('Não foi possível ler estas imagens. Podes continuar a introduzir as quantidades manualmente.');
    } finally {readingAgenda=false;readButton.disabled=!files.length;}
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
      review.hidden=true;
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

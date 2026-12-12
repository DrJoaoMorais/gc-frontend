const PROGRAMA = 'lombalgia-desportista';
const dateLabel = date => new Intl.DateTimeFormat('pt-PT', {
  weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC',
}).format(new Date(date + 'T12:00:00Z'));

function semana(date) {
  const d = new Date(date + 'T12:00:00Z');
  if (!Number.isFinite(d.getTime())) return null;
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
  return d.toISOString().slice(0, 10);
}

export function sessoesLombalgiaDaSemana(plan, date, today) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { sessoes: [], pt: [], destinos: [], porMarcar: false };
  const segunda = semana(date);
  if (!segunda) return { sessoes: [], pt: [], destinos: [], porMarcar: false };
  const sessoes = (plan?.sessions || [])
    .filter(s => s.training_block?.category === PROGRAMA && semana(s.date) === segunda)
    .sort((a, b) => a.date.localeCompare(b.date));
  const letra = s => s.training_block.id;
  const pt = sessoes.filter(s => letra(s) === 'C');
  const destinos = sessoes.filter(s => ['A', 'B'].includes(letra(s)) && s.date >= today);
  return {
    sessoes, pt, destinos,
    porMarcar: pt.length < 2 && sessoes.some(s => s.training_block.pt_template?.length),
  };
}

function elemento(tag, texto) {
  const e = document.createElement(tag);
  if (texto) e.textContent = texto;
  return e;
}

export function mostrarLombalgia(host, { plan, date, today, iniciar, atualizar }) {
  const { sessoes, pt, destinos, porMarcar } = sessoesLombalgiaDaSemana(plan, date, today);
  host.replaceChildren();
  host.hidden = sessoes.length === 0;
  if (host.hidden) return;
  const nome = s => s.training_block.name;
  const dia = sessoes.find(s => s.date === date);
  const titulo = date === today ? 'Hoje' : 'Neste dia';
  host.append(elemento('h2', dia ? titulo + ' · ' + nome(dia) : 'Lombalgia · ' + titulo));
  if (dia) {
    const start = elemento('button', 'Começar circuito');
    start.type = 'button';
    start.onclick = () => iniciar(dia);
    host.append(start);
  }
  const semanas = elemento('details');
  semanas.append(elemento('summary', 'Esta semana'));
  const lista = elemento('ul');
  sessoes.forEach(s => lista.append(elemento('li', dateLabel(s.date) + ' · ' + nome(s))));
  semanas.append(lista);
  host.append(semanas);

  const moviveis = pt.filter(s => s.date >= today);
  if (!moviveis.length && !porMarcar) return;
  const ajustes = elemento('details');
  ajustes.append(elemento('summary', 'Dias de ginásio / PT'));
  if (porMarcar) ajustes.append(elemento('p', 'Ginásio / PT por confirmar. Siga os circuitos A e B nos dias por marcar.'));
  const status = elemento('p');
  status.setAttribute('role', 'status');
  ajustes.append(status);
  if (destinos.length) {
    const form = elemento('form');
    const origem = elemento('select');
    if (porMarcar) {
      const option = elemento('option', 'Marcar sessão com PT');
      option.value = '';
      origem.append(option);
    }
    moviveis.forEach(s => {
      const option = elemento('option', 'Alterar dia · ' + dateLabel(s.date));
      option.value = s.session_id;
      origem.append(option);
    });
    const origemLabel = elemento('label', 'Sessão de ginásio / PT');
    origemLabel.append(origem);
    const destino = elemento('select');
    const escolha = elemento('option', 'Escolha o dia');
    escolha.value = '';
    destino.append(escolha);
    const destinoLabel = elemento('label', 'Novo dia');
    destinoLabel.append(destino);
    const preview = elemento('p');
    preview.setAttribute('aria-live', 'polite');
    const guardar = elemento('button', 'Confirmar dia');
    guardar.disabled = true;
    function atual() {
      return [moviveis.find(s => s.session_id === origem.value), destinos.find(s => s.session_id === destino.value)];
    }
    function rever() {
      const [de, para] = atual();
      guardar.disabled = !para;
      preview.textContent = !para ? '' : (de ? dateLabel(de.date) + ' · ' + nome(para) + ' | ' : '') +
        dateLabel(para.date) + ' · Circuito C';
      status.textContent = '';
    }
    function atualizarDestinos() {
      const selecionado = destino.value;
      const letrasUsadas = new Set(pt.map(s => s.training_block.home_letter));
      destino.replaceChildren(escolha);
      destinos.filter(s => origem.value || !letrasUsadas.has(s.training_block.id)).forEach(s => {
        const option = elemento('option', dateLabel(s.date) + ' · ' + nome(s));
        option.value = s.session_id;
        destino.append(option);
      });
      destino.value = [...destino.options].some(o => o.value === selecionado) ? selecionado : '';
    }
    form.onchange = () => { atualizarDestinos(); rever(); };
    atualizarDestinos();
    form.onsubmit = async e => {
      e.preventDefault();
      if (guardar.disabled) return;
      const [de, para] = atual();
      guardar.disabled = origem.disabled = destino.disabled = true;
      status.textContent = 'A atualizar o calendário…';
      try {
        await atualizar(de, para);
      } catch (error) {
        status.textContent = error.message || 'Não foi possível atualizar o calendário.';
        guardar.disabled = origem.disabled = destino.disabled = false;
      }
    };
    form.append(origemLabel, destinoLabel, preview, guardar);
    ajustes.append(form);
  }
  host.append(ajustes);
}

/* =========================================================================
   ATIVIDADES DO DIA — o roteiro de cada cargo ao longo do dia, com horário.
   Todos os perfis veem a própria lista; Dono e Gerente acompanham e editam
   a lista de qualquer cargo. As marcações valem para o dia e recomeçam no
   dia seguinte. Fica salvo junto com os demais dados (Store / Sync).
   ========================================================================= */

const ATIV_PERIODOS = [['abertura', 'Abertura', 'sun'], ['pre', 'Antes do serviço', 'clock'], ['servico', 'Durante o serviço', 'utensils'], ['fechamento', 'Fechamento', 'moon']];

App.ativ = { role: null };
const ativHoje = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const ativAgora = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const ativMin = h => { const [a, b] = String(h || '0:0').split(':').map(Number); return a * 60 + (b || 0); };
const ativPodeEditar = () => ['dono', 'gerente'].includes(App.state.role);
function ativVirarDia() {
  if (ATIVIDADES.dia !== ativHoje()) { ATIVIDADES.dia = ativHoje(); ATIVIDADES.feitas = {}; }
  if (!ATIVIDADES.feitas) ATIVIDADES.feitas = {};
  if (!ATIVIDADES.modelos) ATIVIDADES.modelos = {};
}
const ativLista = role => (ATIVIDADES.modelos[role] || []).slice().sort((a, b) => ativMin(a.h) - ativMin(b.h));
const ativFeita = (role, id) => (ATIVIDADES.feitas[role] || {})[id];
function ativStatus(role, a) {
  const f = ativFeita(role, a.id); if (f) return ['pos', `feita · ${f.quem.split(' ')[0]} ${f.hora}`];
  const agora = ativMin(ativAgora()), m = ativMin(a.h);
  if (agora > m + 30) return ['warn', 'atrasada'];
  if (agora >= m - 30) return ['info', 'agora'];
  return ['', 'mais tarde'];
}
function ativResumo(role) {
  const l = ativLista(role), feitas = l.filter(a => ativFeita(role, a.id)).length;
  const atrasadas = l.filter(a => ativStatus(role, a)[1] === 'atrasada').length;
  const prox = l.find(a => !ativFeita(role, a.id));
  return { total: l.length, feitas, atrasadas, prox };
}

App.register({
  id: 'atividades', title: 'Atividades do dia', icon: 'clock', desc: 'O que fazer ao longo do dia, com horário, para cada cargo',
  badge: () => { ativVirarDia(); return ativResumo(App.state.role).atrasadas; },
  render() {
    ativVirarDia();
    const editar = ativPodeEditar();
    const role = editar && App.ativ.role && ROLES[App.ativ.role] ? App.ativ.role : App.state.role;
    const lista = ativLista(role), r = ativResumo(role), pct = r.total ? r.feitas / r.total : 0;
    const chips = editar ? `<div class="row" style="gap:6px;flex-wrap:wrap;margin:-4px 0 16px">${Object.keys(ROLES).map(k => { const rk = ativResumo(k); return `<button class="btn sm ${k === role ? 'primary' : ''}" data-action="ativRole" data-id="${k}">${ROLES[k].name} <span class="muted num" style="margin-left:4px">${rk.feitas}/${rk.total}</span></button>`; }).join('')}</div>` : '';
    return `${UI.head({
      eyebrow: `${ic('calendar')} Hoje · ${new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}`,
      title: role === App.state.role ? 'Suas atividades <em>do dia</em>' : `Atividades do dia · <em>${ROLES[role].name}</em>`,
      sub: 'O roteiro do dia em ordem de horário. Marque cada atividade ao concluir: a marcação mostra quem fez e a que horas, e a lista recomeça no dia seguinte.',
      actions: editar ? `<button class="btn" data-action="ativPadrao" data-id="${role}">${ic('refresh')} Restaurar lista padrão</button><button class="btn primary" data-action="ativNova" data-id="${role}">${ic('plus')} Nova atividade</button>` : '',
    })}
    ${chips}
    <div class="grid">
      <div class="c-3">${UI.kpi({ label: 'Concluídas hoje', icon: 'check', value: `${r.feitas}/${r.total}`, foot: `<div class="bar" style="margin-top:8px"><i style="width:${Math.round(pct * 100)}%;background:var(--pos)"></i></div>` })}</div>
      <div class="c-3">${UI.kpi({ label: 'Próxima atividade', icon: 'clock', value: r.prox ? r.prox.h : '—', foot: r.prox ? esc(r.prox.t) : 'tudo feito por hoje' })}</div>
      <div class="c-3">${UI.kpi({ label: 'Atrasadas', icon: 'alert', value: r.atrasadas, foot: r.atrasadas ? '<span class="neg">passaram do horário</span>' : 'nenhuma no momento' })}</div>
      <div class="c-3">${UI.kpi({ label: 'Agora', icon: 'sun', value: ativAgora(), foot: ROLES[role].name })}</div>
      ${ATIV_PERIODOS.map(([p, nome, icone]) => { const itens = lista.filter(a => a.p === p); return `<div class="c-6 glass card"><div class="card-h"><h3>${ic(icone)} ${nome}</h3><span class="muted num">${itens.filter(a => ativFeita(role, a.id)).length}/${itens.length}</span></div>
        ${itens.map(a => { const [cls, txt] = ativStatus(role, a), on = !!ativFeita(role, a.id); return `<div class="row" style="gap:6px;align-items:center">
          <div class="check ${on ? 'on' : ''}" style="flex:1" data-action="ativMarcar" data-id="${role}:${a.id}"><span class="mono" style="font-size:12px;min-width:42px;color:var(--ink-3)">${a.h}</span><span class="cb">${ic('check')}</span><span class="ck-t" style="font-size:13.5px;flex:1">${esc(a.t)}</span><span class="tag ${cls}">${txt}</span></div>
          ${editar ? `<button class="btn sm ghost" title="Remover atividade" data-action="ativDel" data-id="${role}:${a.id}">${ic('x')}</button>` : ''}</div>`; }).join('') || '<div class="muted" style="font-size:12.5px;padding:8px 4px">Nenhuma atividade neste período.</div>'}</div>`; }).join('')}
    </div>`;
  },
});

Object.assign(App.actions, {
  ativRole: (el, id) => { App.ativ.role = id; App.rerender(); },
  ativMarcar: (el, ids) => {
    const [role, id] = ids.split(':'); ativVirarDia();
    const f = ATIVIDADES.feitas[role] = ATIVIDADES.feitas[role] || {};
    const a = (ATIVIDADES.modelos[role] || []).find(x => x.id === id); if (!a) return;
    if (f[id]) { delete f[id]; App.toast('Marcação desfeita', a.t, 'info', 'refresh'); }
    else { f[id] = { quem: App.user().name, hora: ativAgora() }; App.toast('Atividade concluída', a.t, 'pos', 'check'); }
    App.rerender(); App.dock();
  },
  ativDel: (el, ids) => {
    const [role, id] = ids.split(':'); const l = ATIVIDADES.modelos[role] || []; const i = l.findIndex(x => x.id === id); if (i < 0) return;
    const [a] = l.splice(i, 1); App.toast('Atividade removida', `${ROLES[role].name} · ${a.t}`, 'warn', 'x'); App.rerender(); App.dock();
  },
  ativPadrao: (el, role) => {
    ATIVIDADES.modelos[role] = JSON.parse(JSON.stringify(ATIVIDADES_PADRAO[role] || []));
    if (ATIVIDADES.feitas) delete ATIVIDADES.feitas[role];
    App.toast('Lista padrão restaurada', ROLES[role].name, 'info', 'refresh'); App.rerender(); App.dock();
  },
  ativNova: (el, role) => App.modal({ title: `Nova atividade · ${ROLES[role].name}`, size: 'narrow', body: `<div class="stack">
      <div class="field"><label>O que precisa ser feito</label><input class="input" id="avT" placeholder="Ex.: conferir as reservas da noite"></div>
      <div class="row"><div class="field" style="flex:1"><label>Horário</label><input class="input" id="avH" type="time" value="${ativAgora()}"></div>
      <div class="field" style="flex:1"><label>Período</label><select class="select" id="avP">${ATIV_PERIODOS.map(([p, n]) => `<option value="${p}">${n}</option>`).join('')}</select></div></div>
      <p class="muted" style="font-size:12px;margin:0">A atividade entra na lista de todos com o cargo ${ROLES[role].name}, todos os dias.</p></div>`,
    foot: `<button class="btn ghost" data-action="close">Cancelar</button><button class="btn primary" id="avOk">Adicionar</button>`,
    onMount: m => { $('#avT', m).focus(); $('#avOk', m).onclick = () => {
      const t = $('#avT', m).value.trim(); if (!t) { App.toast('Descreva a atividade', '', 'warn', 'alert'); return; }
      (ATIVIDADES.modelos[role] = ATIVIDADES.modelos[role] || []).push({ id: 'a' + Date.now().toString(36), h: $('#avH', m).value || '12:00', t, p: $('#avP', m).value });
      App.closeOverlay(); App.toast('Atividade adicionada', `${ROLES[role].name} · ${t}`, 'pos', 'plus'); Store.touch(); if (App.current === 'atividades') App.rerender(); App.dock(); }; } }),
});

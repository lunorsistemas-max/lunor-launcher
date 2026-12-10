/* =========================================================================
   Operação: Início do dono · Modo turno · Salão · PDV · Cozinha (KDS)
   ========================================================================= */

function channelEconomics(c) {
  const t = c.ticket;
  const cmv = t * TODAY.cmv;
  const fee = t * c.fee, pay = t * c.pay, disc = t * c.discount;
  const contrib = t - cmv - fee - pay - disc - c.pack - c.delivery;
  return { t, cmv, fee, pay, disc, pack: c.pack, delivery: c.delivery, contrib, margin: contrib / t };
}

function orderAge(o) { return (Date.now() - o.createdAt) / 60000; }
function orderState(o) { const a = orderAge(o); return a > o.promise ? 'late' : a > o.promise * .75 ? 'warnt' : ''; }

/* ---------------- INÍCIO (Dashboard do proprietário) ---------------- */
App.register({
  id: 'hoje', title: 'Início', icon: 'home', desc: 'Lucro, caixa, vendas, riscos e decisões pendentes',
  badge: () => 0,
  render() {
    const vsYesterday = TODAY.revenue / TODAY.revenueYesterdaySameHour - 1;
    const decisions = window.__LUNOR_MARCA__ ? [] : [
      { icon: 'truck', kind: 'warn', t: 'Aprovar compra sugerida — polvo 12 kg', s: 'Estoque cobre 2,6 dias · fornecedor alternativo 7% mais barato', a: 'approvePO' },
      { icon: 'percent', kind: 'neg', t: 'Margem do polvo grelhado caiu para 52%', s: 'Abaixo do piso de 55% · simular novo preço', a: 'goSim' },
      { icon: 'users', kind: 'info', t: 'Sábado sem cobertura na praça fria', s: 'Previsão: 412 couverts (±10%) · sugerir escala extra', a: 'goTeam' },
    ];
    const s = App.liveStats();
    const hrs = FORECAST.map(f => f.h + 'h');
    const nowH = new Date().getHours() + new Date().getMinutes() / 60;
    const nowIdx = Math.max(0, Math.min(FORECAST.length - 1, nowH - FORECAST[0].h));
    const real = FORECAST.map((f, i) => i <= nowIdx ? f.real : null);
    const phases = [['Almoço', 4], ['Entre turnos', 3], ['Jantar', 5], ['Fech.', 1]];
    const ph = App.phase().name;
    const proj = CASHFLOW.filter(d => !d.real);
    const minBal = proj.reduce((m, d) => d.bal < m.bal ? d : m, proj[0]);
    const present = STAFF.filter(x => x.present).length;
    const atRisk = CUSTOMERS.filter(c => c.risk === 'alto').length;

    return `
    ${UI.head({
      eyebrow: `${ic('calendar')} ${UI.today()} · ${CONFIG.restaurant}`,
      title: `${UI.greet()}, <em>${esc(App.user().name.split(' ')[0])}</em>.`,
      sub: `Vendas <b>${fmt.pct(Math.abs(vsYesterday), 0)} ${vsYesterday >= 0 ? 'acima' : 'abaixo'}</b> de ontem no mesmo horário. ${s.late ? `${s.late} pedido(s) atrasado(s) na cozinha.` : 'Cozinha dentro do tempo.'} ${decisions.length} decisões aguardam você.`,
      actions: `${UI.seg([['d', 'Hoje'], ['w', 'Semana'], ['m', 'Mês']], 'd', 'noop')}<button class="btn primary" data-go="copiloto">${ic('sparkles')} Perguntar ao copiloto</button>`,
    })}
    <div class="quick">${[['pdv', 'receipt', 'Novo pedido'], ['salao', 'table', 'Salão'], ['delivery', 'bike', 'Delivery'], ['caixa', 'cash', 'Caixa'], ['reservas', 'calendar', 'Reservas'], ['estoque', 'box', 'Estoque'], ['financeiro', 'wallet', 'Financeiro'], ['equipe', 'users', 'Equipe'], ['qualidade', 'thermo', 'Temperaturas'], ['avaliacoes', 'star', 'Avaliações'], ['chat', 'msg', 'Mensagens'], ['cadastros', 'file', 'Cadastros'], ['config', 'sliders', 'Ajustes']].filter(q => App.can(q[0])).map(([id, i, l]) => { const b = App.views[id] && App.views[id].badge ? App.views[id].badge() : 0; return `<button class="q-btn" data-go="${id}"><span class="q-ic">${ic(i)}${b ? `<em>${b}</em>` : ''}</span><span>${l}</span></button>`; }).join('')}</div>
    <div class="grid">
      <div class="c-3">${UI.kpi({ label: 'Vendas hoje', icon: 'receipt', value: fmt.k(TODAY.revenue).replace('R$ ', ''), unit: 'R$', foot: `${delta(vsYesterday)} vs ontem`, spark: TODAY.spark.revenue, color: 'var(--pos)' })}</div>
      <div class="c-3">${UI.kpi({ label: 'Lucro operacional · mês', icon: 'wallet', value: fmt.k(TODAY.profitMonth).replace('R$ ', ''), unit: 'R$', foot: `${delta(TODAY.profitMonth / TODAY.profitPrev - 1)} vs mês anterior`, spark: [70, 74, 72, 79, 81, 84, 83, 88, 90, 93, 94, 96], color: 'var(--pos)' })}</div>
      <div class="c-3">${UI.kpi({ label: 'CMV real', icon: 'percent', value: fmt.pct(TODAY.cmv), foot: `meta ${fmt.pct(CONFIG.targetCMV, 0)} · <span class="warn">+${fmt.pct(TODAY.cmv - CONFIG.targetCMV)}</span>`, spark: TODAY.spark.cmv, color: 'var(--warn)' })}</div>
      <div class="c-3">${UI.kpi({ label: 'Ticket médio', icon: 'users', value: fmt.brl(TODAY.ticket).replace('R$ ', ''), unit: 'R$', foot: `${TODAY.covers} couverts · ${TODAY.orders} pedidos`, spark: TODAY.spark.ticket, color: 'var(--info)' })}</div>

      <div class="c-8 glass pulse-day">
        <div class="card-h"><h3>${ic('trend')} Pulso do dia <span class="sub">vendas por hora · realizado × previsto</span></h3>
          <div class="legend"><span><i style="background:var(--ink)"></i>Realizado</span><span><i style="background:var(--ink-4)"></i>Previsto</span><span><i style="background:var(--ink);opacity:.15"></i>Faixa de incerteza</span></div></div>
        ${charts.line({ h: 200, labels: hrs, nowIndex: nowIdx, tipLabels: FORECAST.map(f => `${f.h}h–${f.h + 1}h`),
          band: { lo: FORECAST.map(f => f.lo), hi: FORECAST.map(f => f.hi) },
          series: [{ name: 'Previsto', values: FORECAST.map(f => f.f), color: 'var(--ink-4)', dash: true }, { name: 'Realizado', values: real, color: 'var(--ink)', fill: true, width: 2.2 }] })}
        <div class="pd-phases">${phases.map(([n, w]) => `<div style="--w:${w}" class="${ph.startsWith(n.slice(0, 4)) ? 'now' : ''}">${n}</div>`).join('')}</div>
      </div>

      <div class="c-4 glass card">
        <div class="card-h"><h3>${ic('checkSq')} Decisões pendentes</h3><span class="tag">${decisions.length}</span></div>
        <div class="list">${decisions.map(d => `<div class="li"><span class="li-ic ${d.kind}">${ic(d.icon)}</span><div class="li-main"><div class="li-t" style="white-space:normal">${d.t}</div><div class="li-s">${d.s}</div></div><button class="btn sm" data-action="${d.a}">Ver</button></div>`).join('')}</div>
      </div>

      <div class="c-6 glass card">
        <div class="card-h"><h3>${ic('layers')} Lucro por canal <span class="sub">margem de contribuição por pedido</span></h3><button class="btn sm ghost" data-go="financeiro">Detalhar ${ic('chevR')}</button></div>
        <div class="list">${CHANNELS.map(c => { const e = channelEconomics(c); return `<div class="li"><div class="li-main"><div class="row between"><span class="li-t">${c.name}</span><span class="num"><b>${fmt.brl(e.contrib)}</b> <span class="muted">/ pedido</span></span></div>
          <div class="row" style="margin-top:6px"><div class="bar ${e.margin < .35 ? 'warn' : 'pos'}" style="flex:1"><i style="width:${e.margin * 100 / .6}%"></i></div><span class="num" style="width:52px;text-align:right">${fmt.pct(e.margin, 0)}</span></div>
          <div class="li-s">${fmt.pct(c.share, 0)} das vendas · ticket ${fmt.brl0(c.ticket)}${c.fee ? ` · comissão ${fmt.pct(c.fee, 0)}` : ''}</div></div></div>`; }).join('')}</div>
      </div>

      <div class="c-6 glass card">
        <div class="card-h"><h3>${ic('radar')} Riscos detectados <span class="sub">radar de anomalias</span></h3><button class="btn sm ghost" data-go="radar">Ver todos ${ic('chevR')}</button></div>
        <div class="list">${ANOMALIES.slice(0, 4).map(a => `<div class="li clickable" data-go="radar"><span class="li-ic ${a.sev === 'crit' ? 'neg' : a.sev === 'high' ? 'warn' : 'info'}">${ic('alert')}</span><div class="li-main"><div class="li-t">${a.title}</div><div class="li-s">${a.area} · confiança ${fmt.pct(a.conf, 0)}</div></div><span class="num neg">−${fmt.brl0(a.impact)}</span></div>`).join('')}</div>
      </div>

      <div class="c-4 glass card">
        <div class="card-h"><h3>${ic('wallet')} Caixa projetado <span class="sub">21 dias</span></h3></div>
        <div class="serif num" style="font-size:36px;line-height:1">${fmt.brl0(TODAY.cash)}</div>
        <div class="muted" style="font-size:12px;margin:2px 0 10px">saldo hoje · menor saldo previsto ${fmt.brl0(minBal.bal)} em ${minBal.date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}</div>
        ${charts.line({ h: 110, pad: [6, 4, 18, 4], labels: CASHFLOW.map(d => ''), yfmt: () => '', nowIndex: 6, band: { lo: CASHFLOW.map(d => d.lo), hi: CASHFLOW.map(d => d.hi) }, series: [{ values: CASHFLOW.map(d => d.bal), color: 'var(--info)', fill: true }] })}
      </div>

      <div class="c-4 glass card">
        <div class="card-h"><h3>${ic('users')} Pessoas</h3><button class="btn sm ghost" data-go="equipe">${ic('chevR')}</button></div>
        <div class="row" style="gap:18px">${charts.ring(present / STAFF.length, { size: 108, label: `${present}/${STAFF.length}`, sub: 'presentes', color: 'var(--pos)' })}
          <div class="stack" style="gap:8px;flex:1;font-size:13px">
            <div class="row between"><span class="muted">Ausência</span><span class="neg">${STAFF.filter(x => !x.present).map(x => x.name.split(' ')[0] + (x.absent ? ' · ' + x.absent.toLowerCase() : '')).join(', ') || 'nenhuma'}</span></div>
            <div class="row between"><span class="muted">Horas extras (sem.)</span><span class="warn num">${window.__LUNOR_MARCA__ ? '—' : '+18%'}</span></div>
            <div class="row between"><span class="muted">Custo de pessoal</span><span class="num">${fmt.pct(TODAY.labor)}</span></div>
            <div class="row between"><span class="muted">Onboarding</span><span>1 em andamento</span></div>
          </div></div>
      </div>

      <div class="c-4 glass card">
        <div class="card-h"><h3>${ic('heart')} Clientes</h3><button class="btn sm ghost" data-go="clientes">${ic('chevR')}</button></div>
        <div class="row" style="gap:18px">${charts.ring(TODAY.nps / 100, { size: 108, label: TODAY.nps, sub: 'NPS', color: 'var(--violet)' })}
          <div class="stack" style="gap:8px;flex:1;font-size:13px">
            <div class="row between"><span class="muted">Recompra 30d</span><span class="num">38%</span></div>
            <div class="row between"><span class="muted">Membros do clube</span><span class="num">${fmt.n(TIERS.reduce((s, t) => s + t.members, 0))}</span></div>
            <div class="row between"><span class="muted">Em risco de abandono</span><span class="warn num">${atRisk} VIPs</span></div>
            <div class="row between"><span class="muted">Reclamação aberta</span><span class="neg">1</span></div>
          </div></div>
      </div>
    </div>`;
  },
});
Object.assign(App.actions, {
  noop: (el) => { $$('button', el.parentElement).forEach(b => b.classList.toggle('on', b === el)); },
  approvePO: () => App.confirm({ title: 'Aprovar compra', text: 'Pedido de 12 kg de polvo para <b>Oceano Frutos do Mar</b> a R$ 109,50/kg + R$ 35 de frete (total R$ 1.349,00). Economia estimada de R$ 66,00 vs. fornecedor atual. A aprovação fica registrada na auditoria.', ok: 'Aprovar pedido', onOk: () => { AUDIT.unshift({ t: fmt.time(new Date()), who: 'Gabriel (Dono)', what: 'Aprovação de compra', obj: 'Polvo 12 kg', why: 'Sugestão automática', before: '—', after: 'R$ 1.349,00', ok: '—' }); App.toast('Pedido de compra aprovado', 'Enviado ao fornecedor · entrega prevista amanhã', 'pos', 'truck'); } }),
  goSim: () => { App.simPreset = 'p5'; App.go('simulador'); },
  goTeam: () => App.go('equipe'),
});

/* ---------------- MODO TURNO (Central do gerente) ---------------- */
App.doneQueue = App.doneQueue || new Set();
function shiftQueue() {
  const q = [];
  ORDERS.filter(o => o.status !== 'pronto' && orderState(o) === 'late').forEach(o => q.push({ id: 'late-' + o.id, lvl: 'crit', score: 95, icon: 'clock', t: `Pedido ${o.code} atrasado — ${o.ref}`, s: [`${o.origin}`, `${Math.round(orderAge(o))} min (previsto ${o.promise})`], act: ['Ver na cozinha', 'kds'] }));
  TABLES.filter(t => t.status === 'atencao').forEach(t => q.push({ id: 'tbl-' + t.id, lvl: 'crit', score: 92, icon: 'table', t: `Mesa ${t.num} sem atendimento há ${t.lastService} min`, s: [`${t.guests} pessoas`, `Garçom: ${t.waiter}`, `Conta ${fmt.brl0(t.total)}`], act: ['Enviar garçom', 'sendWaiter', t.id] }));
  INVENTORY.filter(i => i.qty / i.daily < 1.2 && i.qty > 0).forEach(i => q.push({ id: 'stk-' + i.id, lvl: 'high', score: 78, icon: 'box', t: `${i.name} pode faltar neste turno`, s: [`${fmt.n(i.qty, 1)} ${i.unit} em estoque`, `consumo ~${fmt.n(i.daily, 1)}/dia`], act: ['Pausar ou substituir', 'estoque'] }));
  STAFF.filter(s => !s.present).forEach(s => q.push({ id: 'abs-' + s.id, lvl: 'high', score: 74, icon: 'users', t: `${s.name} ausente (${s.absent})`, s: [`${s.role} · ${s.team}`, 'Praça B sem cobertura'], act: ['Redistribuir mesas', 'redistribute'] }));
  q.push({ id: 'cmp-1', lvl: 'high', score: 70, icon: 'msg', t: 'Reclamação aberta — Gustavo Reis (NPS 4)', s: ['Delivery · pedido atrasado', 'há 2 dias sem resposta'], act: ['Registrar contato', 'resolveQ'] });
  if (!window.__LUNOR_MARCA__) q.push({ id: 'cx-1', lvl: 'med', score: 55, icon: 'cash', t: 'Divergência de caixa de ontem: R$ 42,30', s: ['Caixa 01 · Sérgio B.', 'requer justificativa'], act: ['Solicitar justificativa', 'resolveQ'] });
  q.push({ id: 'res-1', lvl: 'med', score: 50, icon: 'calendar', t: 'Grupo Atlas (10 pessoas) chega às 21h', s: ['Sala privativa', 'menu fechado · sinal pago'], act: ['Conferir sala', 'resolveQ'] });
  q.push({ id: 'pz-1', lvl: 'low', score: 30, icon: 'utensils', t: 'Arroz negro pausado — orientar equipe', s: ['Sugerir paella marinera'], act: ['Avisar equipe', 'resolveQ'] });
  return q.sort((a, b) => b.score - a.score);
}

App.register({
  id: 'turno', title: 'Modo turno', icon: 'zap', live: true, desc: 'Fila priorizada do que precisa de atenção agora',
  badge: () => shiftQueue().filter(x => !App.doneQueue.has(x.id) && x.lvl === 'crit').length,
  render() {
    const q = shiftQueue();
    const open = q.filter(x => !App.doneQueue.has(x.id));
    const s = App.liveStats();
    const late = ORDERS.filter(o => o.status !== 'pronto').sort((a, b) => orderAge(b) - orderAge(a)).slice(0, 5);
    return `
    ${UI.head({
      eyebrow: `${ic('zap')} ${App.phase().name} · gerente de turno`,
      title: `${open.length} coisas pedem <em>atenção agora</em>`,
      sub: 'Ordenadas por impacto e urgência. Resolva de cima para baixo — cada ação fica registrada com responsável e horário.',
      actions: `<button class="btn" data-action="focus">${ic('focus')} Modo foco <span class="kb">F</span></button>${App.can('salao') ? `<button class="btn primary" data-go="salao">${ic('table')} Ver salão</button>` : ''}`,
    })}
    <div class="grid">
      <div class="c-8 stack">
        <div class="prio">${q.map(x => `<div class="prio-item ${x.lvl} ${App.doneQueue.has(x.id) ? 'done' : ''}">
          <span class="pr-bar"></span>
          <div class="row" style="gap:14px;min-width:0"><span class="li-ic ${x.lvl === 'crit' ? 'neg' : x.lvl === 'high' ? 'warn' : x.lvl === 'med' ? 'info' : ''}">${ic(x.icon)}</span>
            <div style="min-width:0"><div class="pr-t">${x.t}</div><div class="pr-s">${x.s.map(z => `<span>${z}</span>`).join('<span>·</span>')}</div></div></div>
          <div class="row">${App.doneQueue.has(x.id) ? '<span class="tag pos">Resolvido</span>' : `
            ${App.views[x.act[1]] ? `<button class="btn sm" data-go="${x.act[1]}">${x.act[0]}</button>` : `<button class="btn sm" data-action="${x.act[1]}" data-id="${x.act[2] || x.id}" data-q="${x.id}">${x.act[0]}</button>`}
            <button class="btn sm icon pos" title="Marcar resolvido" data-action="qDone" data-id="${x.id}">${ic('check')}</button>`}</div>
        </div>`).join('')}</div>
      </div>
      <div class="c-4 stack">
        <div class="glass card">
          <div class="card-h"><h3>${ic('flame')} Cozinha agora</h3><button class="btn sm ghost" data-go="kds">KDS ${ic('chevR')}</button></div>
          <div class="list">${late.map(o => { const st = orderState(o); return `<div class="li"><div class="li-main"><div class="li-t">${o.code} · ${o.ref}</div><div class="li-s">${o.origin} · ${o.items.length} itens</div></div><span class="mono ${st === 'late' ? 'neg' : st ? 'warn' : 'muted'}" data-age="${o.createdAt}">${fmt.mmss(Date.now() - o.createdAt)}</span></div>`; }).join('')}</div>
        </div>
        <div class="glass card">
          <div class="card-h"><h3>${ic('users')} Equipe no turno</h3><span class="tag">${STAFF.filter(x => x.present).length} presentes</span></div>
          <div class="list">${STAFF.filter(x => ['Salão', 'Cozinha', 'Bar'].includes(x.team)).slice(0, 8).map(p => `<div class="li"><span class="avatar" style="width:30px;height:30px;font-size:11px">${p.avatar}</span><div class="li-main"><div class="li-t">${p.name}</div><div class="li-s">${p.role}</div></div>${p.present ? '<span class="tag pos"><span class="dotc"></span>No turno</span>' : '<span class="tag neg">Ausente</span>'}</div>`).join('')}</div>
        </div>
        <div class="glass card">
          <div class="card-h"><h3>${ic('checkSq')} Checklist do turno</h3><span class="sub">${CHECKLISTS.turno.filter(c => c.done).length}/${CHECKLISTS.turno.length}</span></div>
          ${CHECKLISTS.turno.map((c, i) => `<div class="check ${c.done ? 'on' : ''}" data-action="checkItem" data-id="turno:${i}"><span class="cb">${ic('check')}</span><span class="ck-t">${c.t}</span></div>`).join('')}
        </div>
      </div>
    </div>`;
  },
  mount(el) {
    App.tickers.push(() => $$('[data-age]', el).forEach(x => x.textContent = fmt.mmss(Date.now() - +x.dataset.age)));
  },
});
Object.assign(App.actions, {
  qDone: (el, id) => { App.doneQueue.add(id); feed('check', 'Item do turno resolvido'); App.toast('Resolvido', 'Registrado com seu nome e horário.', 'pos'); App.rerender(); App.dock(); },
  resolveQ: (el, id) => { App.actions.qDone(el, el.dataset.q || id); },
  sendWaiter: (el, tid) => { const t = TABLES.find(x => x.id === tid); t.status = 'ocupada'; t.lastService = 0; App.doneQueue.add(el.dataset.q); feed('utensils', `Garçom enviado à mesa ${t.num}`); App.toast(`Notificação enviada a ${t.waiter}`, `Mesa ${t.num} · atendimento solicitado`, 'pos', 'send'); App.rerender(); },
  redistribute: (el) => { App.doneQueue.add(el.dataset.q); App.toast('Mesas redistribuídas', 'Praça B dividida entre Lucas e Bianca. Ambos notificados.', 'pos', 'users'); App.rerender(); },
  checkItem: (el, id) => { const [k, i] = id.split(':'); CHECKLISTS[k][+i].done = !CHECKLISTS[k][+i].done; el.classList.toggle('on'); const sub = el.parentElement.querySelector('.sub'); if (sub) sub.textContent = `${CHECKLISTS[k].filter(c => c.done).length}/${CHECKLISTS[k].length}`; },
});

/* ---------------- SALÃO ---------------- */
App.register({
  id: 'salao', title: 'Salão', icon: 'table', live: true, desc: 'Mapa de mesas, fila de espera e reservas',
  badge: () => TABLES.filter(t => t.status === 'atencao' || t.status === 'conta').length,
  render() {
    const by = st => TABLES.filter(t => t.status === st).length;
    const occ = TABLES.filter(t => ['ocupada', 'conta', 'atencao'].includes(t.status));
    const seats = occ.reduce((s, t) => s + t.guests, 0);
    const avgMin = Math.round(occ.reduce((s, t) => s + t.minutes, 0) / Math.max(1, occ.length));
    const role = App.state.role;
    const mine = role === 'garcom';
    const tbl = t => `<button class="tbl ${t.status} ${t.round ? 'round' : ''} ${mine && t.waiter !== 'Lucas' ? '' : ''}" data-action="openTable" data-id="${t.id}" title="Mesa ${t.num}" style="${mine && t.waiter !== 'Lucas' && t.status !== 'livre' ? 'opacity:.55' : ''}">
        <span class="t-guests">${t.guests ? `${ic('user')}${t.guests}` : `${t.seats}p`}</span>
        <b>${t.num}</b>
        <small>${t.status === 'livre' ? 'Livre' : t.status === 'reservada' ? t.reservation : t.status === 'limpeza' ? 'Limpeza' : t.status === 'conta' ? 'Conta' : t.status === 'atencao' ? `${t.lastService} min!` : `${t.minutes} min`}</small>
      </button>`;
    return `
    ${UI.head({
      eyebrow: `${ic('table')} ${App.phase().name} · ${seats} pessoas no salão`,
      title: mine ? 'Suas <em>mesas</em>' : 'Mapa do <em>salão</em>',
      sub: mine ? 'Mesas da sua praça em destaque. Toque para lançar pedido, pedir conta ou chamar ajuda.' : `Ocupação ${fmt.pct(occ.length / TABLES.length, 0)} · permanência média ${avgMin} min · ${WAITLIST.length} grupos aguardando.`,
      actions: `<button class="btn" data-action="addWait">${ic('plus')} Fila de espera</button>${UI.manageBtn('mesas', 'Editar mesas').replace('btn sm ghost', 'btn')}<button class="btn primary" data-go="pdv">${ic('receipt')} Novo pedido <span class="kb">N</span></button>`,
    })}
    <div class="row wrap" style="margin-bottom:14px;gap:8px">
      <span class="tag"><span class="dotc" style="color:var(--ink-3)"></span>Livre ${by('livre')}</span>
      <span class="tag info"><span class="dotc"></span>Ocupada ${by('ocupada')}</span>
      <span class="tag warn"><span class="dotc"></span>Pediu conta ${by('conta')}</span>
      <span class="tag neg"><span class="dotc"></span>Precisa de atenção ${by('atencao')}</span>
      <span class="tag violet"><span class="dotc"></span>Reservada ${by('reservada')}</span>
      <span class="tag"><span class="dotc"></span>Limpeza ${by('limpeza')}</span>
    </div>
    <div class="grid">
      <div class="c-8 glass floor">
        <div class="floor-zones">
          ${AREAS.map(a => `<div class="zone" style="${a.id === 'salao' ? 'grid-row:span 2' : ''}"><div class="zone-lbl"><span>${a.name}</span><span>${TABLES.filter(t => t.area === a.id && t.status !== 'livre').length}/${TABLES.filter(t => t.area === a.id).length}</span></div>
            <div class="zone-tables">${TABLES.filter(t => t.area === a.id).map(tbl).join('')}</div></div>`).join('')}
        </div>
      </div>
      <div class="c-4 stack">
        <div class="glass card">
          <div class="card-h"><h3>${ic('clock')} Fila de espera</h3><button class="btn sm" data-action="addWait">${ic('plus')}</button></div>
          <div class="list">${WAITLIST.map(w => { const free = TABLES.find(t => t.status === 'livre' && t.seats >= w.size); return `<div class="li"><span class="li-ic">${w.size}</span><div class="li-main"><div class="li-t">${esc(w.name)}</div><div class="li-s">${w.since} min esperando · prev. ${Math.max(3, 18 - w.since)} min · ${w.pref}${w.note ? ' · ' + w.note : ''}</div></div>
            ${free ? `<button class="btn sm pos" data-action="seatWait" data-id="${w.id}">Mesa ${free.num}</button>` : `<button class="btn sm" data-action="notifyWait" data-id="${w.id}">${ic('phone')}</button>`}</div>`; }).join('') || '<div class="empty">Ninguém na fila</div>'}</div>
        </div>
        <div class="glass card">
          <div class="card-h"><h3>${ic('calendar')} Reservas de hoje</h3><span class="tag">${RESERVATIONS.length}</span></div>
          <div class="list">${RESERVATIONS.map(r => `<div class="li"><span class="mono" style="width:44px">${r.time}</span><div class="li-main"><div class="li-t">${esc(r.name)}</div><div class="li-s" style="white-space:normal">${r.tier ? `<b class="${r.tier === 'Platina' ? 'violet' : r.tier === 'Ouro' ? 'warn' : 'info'}" style="font-weight:600">${r.tier}</b> · ` : ''}${r.size} pessoas${r.note ? ' · ' + esc(r.note) : ''}</div></div>
            <span class="tag ${r.status === 'pendente' ? 'warn' : 'pos'}">${r.status}</span></div>`).join('')}</div>
        </div>
      </div>
    </div>`;
  },
});
Object.assign(App.actions, {
  openTable: (el, id) => {
    const t = TABLES.find(x => x.id === id);
    const area = AREAS.find(a => a.id === t.area).name;
    const items = t.total ? [['p2', 1], ['p6', 2], ['p21', 2], ['p13', 1]].slice(0, Math.max(1, Math.round(t.total / 150))) : [];
    const busy = ['ocupada', 'conta', 'atencao'].includes(t.status);
    App.modal({
      title: `Mesa ${t.num}`,
      body: `<div class="row wrap" style="gap:8px;margin-bottom:14px"><span class="tag">${area}</span><span class="tag">${t.seats} lugares</span><span class="tag">${ic('user')} ${t.waiter}</span>${busy ? `<span class="tag info">${t.guests} pessoas · ${t.minutes} min</span>` : ''}${t.note ? `<span class="tag neg">${t.note}</span>` : ''}</div>
        ${busy ? `<div class="list">${items.map(([pid, q]) => { const p = PRODUCTS.find(x => x.id === pid); return `<div class="li"><span class="li-ic">${q}×</span><div class="li-main"><div class="li-t">${p.name}</div></div><span class="num">${fmt.brl(p.price * q)}</span></div>`; }).join('')}</div>
        <div class="row between" style="margin-top:12px;padding-top:12px;border-top:1px solid var(--line)"><span class="muted">Consumo parcial</span><span class="serif num" style="font-size:30px">${fmt.brl(t.total)}</span></div>` :
        `<div class="empty"><span class="serif">${t.status === 'reservada' ? 'Reservada para ' + t.reservation : t.status === 'limpeza' ? 'Aguardando limpeza' : 'Mesa livre'}</span>${t.status === 'livre' ? 'Abra um pedido ou sente alguém da fila.' : ''}</div>`}`,
      foot: busy ? `<button class="btn ghost neg-t" data-action="tblRelease" data-id="${t.id}">${ic('logout')} Liberar mesa</button><span class="spacer"></span><button class="btn ghost" data-action="tblTransfer" data-id="${t.id}">${ic('split')} Transferir</button>${t.status === 'conta' ? '' : `<button class="btn" data-action="tblBill" data-id="${t.id}">${ic('receipt')} Pedir conta</button>`}<button class="btn primary" data-action="tblOrder" data-id="${t.id}">${ic('plus')} Lançar pedido</button>`
        : t.status === 'limpeza' ? `<button class="btn primary" data-action="tblFree" data-id="${t.id}">${ic('check')} Marcar como limpa (liberar)</button>`
        : t.status === 'reservada' ? `<button class="btn ghost neg-t" data-action="tblFree" data-id="${t.id}">${ic('x')} Cancelar reserva e liberar</button><button class="btn primary" data-action="tblOrder" data-id="${t.id}">${ic('plus')} Cliente chegou · abrir mesa</button>`
        : `<button class="btn primary" data-action="tblOrder" data-id="${t.id}">${ic('plus')} Abrir mesa</button>`,
    });
  },
  tblOrder: (el, id) => { const t = TABLES.find(x => x.id === id); App.pos.mode = 'mesa'; App.pos.table = t.num; App.closeOverlay(); App.go('pdv'); },
  tblBill: (el, id) => { const t = TABLES.find(x => x.id === id); t.status = 'conta'; feed('receipt', `Mesa ${t.num} pediu a conta`); App.closeOverlay(); App.toast(`Conta da mesa ${t.num}`, `Pré-conta enviada à impressora do caixa · ${fmt.brl(t.total * 1.1)} com serviço`, 'pos', 'receipt'); App.rerender(); },
  tblFree: (el, id) => { const t = TABLES.find(x => x.id === id); const was = t.status; Object.assign(t, { status: 'livre', guests: 0, minutes: 0, total: 0, lastService: 0, note: '', reservation: '' }); AUDIT.unshift({ t: fmt.time(new Date()), who: App.user().name, what: 'Mesa liberada', obj: `Mesa ${t.num}`, why: was === 'reservada' ? 'Reserva cancelada' : was === 'limpeza' ? 'Limpeza concluída' : 'Liberação manual', before: was, after: 'livre', ok: '—' }); feed('table', `Mesa ${t.num} livre`); App.closeOverlay(); App.toast(`Mesa ${t.num} livre`, 'Disponível para a fila de espera e reservas', 'pos', 'check'); App.rerender(); App.paintIsland(); App.dock(); },
  tblRelease: (el, id) => {
    const t = TABLES.find(x => x.id === id);
    App.modal({ title: `Liberar mesa ${t.num}`, size: 'narrow', body: `
      ${t.total && t.status !== 'conta' ? `<p class="warn" style="margin-top:0;font-size:13px">${ic('alert').replace('class="ic', 'style="width:14px;height:14px;display:inline;vertical-align:-2px" class="ic')} A mesa tem consumo de ${fmt.brl(t.total)} e ainda não pediu a conta. Confirme que foi paga antes de liberar.</p>` : `<p class="dim" style="margin-top:0;font-size:13px">Conta de ${fmt.brl(t.total)} encerrada. Escolha como a mesa volta para o salão:</p>`}
      <div class="stack" style="gap:8px">
        <button class="btn lg" style="justify-content:flex-start" data-action="tblToClean" data-id="${t.id}">${ic('refresh')} Enviar para limpeza <span class="muted" style="font-size:12px;margin-left:auto">recomendado</span></button>
        <button class="btn lg primary" style="justify-content:flex-start" data-action="tblFree" data-id="${t.id}">${ic('check')} Liberar agora (já está limpa)</button>
      </div>` });
  },
  tblToClean: (el, id) => { const t = TABLES.find(x => x.id === id); Object.assign(t, { status: 'limpeza', guests: 0, minutes: 0, total: 0, lastService: 0, note: '' }); AUDIT.unshift({ t: fmt.time(new Date()), who: App.user().name, what: 'Mesa encerrada', obj: `Mesa ${t.num}`, why: 'Enviada para limpeza', before: 'ocupada', after: 'limpeza', ok: '—' }); feed('table', `Mesa ${t.num} em limpeza`); App.closeOverlay(); App.toast(`Mesa ${t.num} em limpeza`, 'Toque nela e em “Marcar como limpa” para liberar', 'info', 'refresh'); App.rerender(); App.paintIsland(); },
  tblTransfer: (el, id) => { const t = TABLES.find(x => x.id === id); const free = TABLES.filter(x => x.status === 'livre' && x.seats >= t.guests);
    App.modal({ title: `Transferir mesa ${t.num}`, size: 'narrow', body: `<p class="dim" style="margin-top:0">Escolha a mesa de destino. Pedidos, consumo e histórico vão juntos.</p><div class="zone-tables">${free.map(f => `<button class="tbl ${f.round ? 'round' : ''}" data-action="tblDoTransfer" data-id="${t.id}:${f.id}"><b>${f.num}</b><small>${f.seats}p</small></button>`).join('') || '<div class="empty">Nenhuma mesa livre compatível</div>'}</div>` }); },
  tblDoTransfer: (el, ids) => { const [a, b] = ids.split(':').map(i => TABLES.find(x => x.id === i)); Object.assign(b, { status: a.status, guests: a.guests, minutes: a.minutes, total: a.total, waiter: a.waiter, lastService: a.lastService }); Object.assign(a, { status: 'limpeza', guests: 0, minutes: 0, total: 0 }); App.closeOverlay(); feed('split', `Mesa ${a.num} transferida para ${b.num}`); App.toast('Mesa transferida', `${a.num} → ${b.num} · auditoria registrada`, 'pos', 'split'); App.rerender(); },
  addWait: () => App.modal({ title: 'Fila de espera', size: 'narrow',
    body: `<div class="stack"><div class="field"><label>Nome</label><input class="input" id="wName" placeholder="Nome do cliente"></div>
      <div class="row"><div class="field" style="flex:1"><label>Pessoas</label><input class="input" id="wSize" type="number" value="2" min="1"></div><div class="field" style="flex:1"><label>Preferência</label><select class="select" id="wPref"><option>Qualquer</option><option>Salão</option><option>Varanda</option><option>Bar</option></select></div></div>
      <div class="field"><label>Celular (para avisar quando a mesa ficar pronta)</label><input class="input" id="wPhone" placeholder="(11) 9…"></div>
      <p class="muted" style="font-size:12px;margin:0">O número é usado só para o aviso e descartado ao final do dia (LGPD).</p></div>`,
    foot: `<button class="btn ghost" data-action="close">Cancelar</button><button class="btn primary" id="wOk">Adicionar</button>`,
    onMount: el => { $('#wName', el).focus(); $('#wOk', el).onclick = () => { const n = $('#wName', el).value.trim() || 'Cliente'; WAITLIST.push({ id: 'w' + Date.now(), name: n, size: +$('#wSize', el).value || 2, since: 0, phone: '••••', pref: $('#wPref', el).value }); App.closeOverlay(); App.toast('Adicionado à fila', `${n} · previsão ~18 min`, 'pos', 'clock'); if (App.current === 'salao') App.rerender(); }; } }),
  seatWait: (el, id) => { const i = WAITLIST.findIndex(w => w.id === id); const w = WAITLIST[i]; const t = TABLES.find(t => t.status === 'livre' && t.seats >= w.size); Object.assign(t, { status: 'ocupada', guests: w.size, minutes: 0, total: 0, lastService: 0 }); WAITLIST.splice(i, 1); feed('table', `${w.name} sentou na mesa ${t.num}`); App.toast(`${w.name} → mesa ${t.num}`, 'Cliente avisado por mensagem', 'pos', 'table'); App.rerender(); },
  notifyWait: (el, id) => { const w = WAITLIST.find(x => x.id === id); App.toast('Aviso enviado', `${w.name}: “Sua mesa fica pronta em instantes”`, 'info', 'phone'); },
});

/* ---------------- PDV ---------------- */
App.pos = { mode: 'mesa', table: 12, cat: 'all', lines: [], discount: 0, q: '' };
function posTotals() {
  const sub = App.pos.lines.reduce((s, l) => s + PRODUCTS.find(p => p.id === l.pid).price * l.q, 0);
  const service = App.pos.mode === 'mesa' ? sub * CONFIG.serviceFee : 0;
  const disc = sub * App.pos.discount;
  return { sub, service, disc, total: sub + service - disc };
}
App.register({
  id: 'pdv', title: 'PDV', icon: 'receipt', desc: 'Venda por mesa, balcão, retirada e delivery',
  render() {
    const P = App.pos;
    const prods = PRODUCTS.filter(p => (P.cat === 'all' || p.cat === P.cat) && (!P.q || p.name.toLowerCase().includes(P.q.toLowerCase())));
    const t = posTotals();
    const modes = [['mesa', 'Mesa'], ['balcao', 'Balcão'], ['retirada', 'Retirada'], ['delivery', 'Delivery']];
    return `
    ${UI.head({
      eyebrow: `${ic('receipt')} ${CASH.open ? 'Caixa aberto' + (CASH.opener ? ' · ' + esc(CASH.opener) : '') : 'Caixa fechado'} · <span class="net"><i></i>online</span>`,
      title: 'Ponto de <em>venda</em>',
      actions: `${UI.seg(modes, P.mode, 'posMode')}`,
    })}
    <div class="pos-wrap">
      <div>
        <div class="row wrap" style="margin-bottom:12px;gap:8px">
          <div style="position:relative;flex:1;min-width:200px"><input class="input" id="posQ" placeholder="Buscar produto…" value="${esc(P.q)}" style="padding-left:40px"><span style="position:absolute;left:14px;top:11px;color:var(--ink-3)">${ic('search')}</span></div>
        </div>
        <div class="pos-cats">
          <button class="btn sm ${P.cat === 'all' ? 'primary' : ''}" data-action="posCat" data-id="all">Todos</button>
          ${CATEGORIES.map(c => `<button class="btn sm ${P.cat === c.id ? 'primary' : ''}" data-action="posCat" data-id="${c.id}">${c.name}</button>`).join('')}
        </div>
        <div class="pos-grid">${prods.map(p => { const c = CATEGORIES.find(x => x.id === p.cat); return `<button class="prod ${p.on ? '' : 'off'}" data-action="posAdd" data-id="${p.id}">
          ${p.key ? `<kbd class="p-key">${p.key}</kbd>` : ''}
          <span class="p-emoji" style="background:linear-gradient(145deg, ${c.color}, color-mix(in oklab, ${c.color} 50%, #000))">${ic(c.icon)}</span>
          <span class="p-n">${p.name}</span>
          <span class="p-p"><b>${fmt.brl(p.price)}</b><span class="muted" style="font-size:11px">${p.prep}′</span></span></button>`; }).join('')}</div>
      </div>
      <div class="glass card ticket">
        <div class="card-h"><h3>${ic('receipt')} ${P.mode === 'mesa' ? `Mesa <select class="select" id="posTable" style="width:auto;height:30px;padding:0 8px;display:inline-block">${TABLES.map(x => `<option ${x.num === P.table ? 'selected' : ''}>${x.num}</option>`).join('')}</select>` : modes.find(m => m[0] === P.mode)[1]}</h3>
          <button class="btn sm ghost" data-action="posClear" ${P.lines.length ? '' : 'disabled'}>Limpar</button></div>
        <div class="ticket-items">${P.lines.length ? P.lines.map((l, i) => { const p = PRODUCTS.find(x => x.id === l.pid); return `<div class="t-line">
          <span class="t-qty"><button data-action="posQty" data-id="${i}:-1">${ic('minus')}</button><span>${l.q}</span><button data-action="posQty" data-id="${i}:1">${ic('plus')}</button></span>
          <span class="t-name">${p.name}<small>${l.note ? esc(l.note) : `<a href="#" data-action="posNote" data-id="${i}" style="color:var(--ink-4)">+ observação</a>`}</small></span>
          <span class="num">${fmt.brl(p.price * l.q)}</span></div>`; }).join('') : `<div class="empty"><span class="serif">Comanda vazia</span>Toque nos produtos ou use as teclas 0–9.</div>`}</div>
        <div class="t-total">
          <div class="row"><span class="muted">Subtotal</span><span class="num">${fmt.brl(t.sub)}</span></div>
          ${P.mode === 'mesa' ? `<div class="row"><span class="muted">Serviço (10%)</span><span class="num">${fmt.brl(t.service)}</span></div>` : ''}
          ${t.disc ? `<div class="row"><span class="muted">Desconto ${fmt.pct(P.discount, 0)}</span><span class="num neg">−${fmt.brl(t.disc)}</span></div>` : ''}
          <div class="row" style="align-items:flex-end;margin-top:6px"><span class="muted">Total</span><span class="grand num">${fmt.brl(t.total)}</span></div>
        </div>
        <div class="row" style="margin-top:14px;gap:6px">
          <button class="btn" data-action="posDiscount" ${P.lines.length ? '' : 'disabled'} title="Desconto">${ic('percent')}</button>
          <button class="btn" data-action="posSplit" ${P.lines.length ? '' : 'disabled'} title="Dividir (D)">${ic('split')}</button>
          <button class="btn" style="flex:1" data-action="posSend" ${P.lines.length ? '' : 'disabled'}>${ic('flame')} Enviar à cozinha</button>
        </div>
        <button class="btn primary lg" style="margin-top:8px;width:100%" data-action="posPay" ${P.lines.length ? '' : 'disabled'}>Cobrar ${fmt.brl(t.total)} <span class="kb">Enter</span></button>
      </div>
    </div>
    ${P.lines.length ? `<button class="pos-fab" data-action="posShowTicket"><span>${ic('receipt')}</span><span>Ver comanda · ${P.lines.reduce((s, l) => s + l.q, 0)} ${P.lines.reduce((s, l) => s + l.q, 0) === 1 ? 'item' : 'itens'}</span><span class="num">${fmt.brl(t.total)}</span></button>` : ''}`;
  },
  mount(el) {
    const q = $('#posQ', el);
    q.oninput = () => { App.pos.q = q.value; App.rerender(); };
    const sel = $('#posTable', el); if (sel) sel.onchange = () => { App.pos.table = +sel.value; };
    el.classList.toggle('has-fab', App.pos.lines.length > 0);
    if (App.pos.scrollTicket) { App.pos.scrollTicket = false; $('.ticket', el).scrollIntoView({ block: 'start' }); window.scrollBy(0, -80); }
    App.viewKeys = e => {
      if (e.type !== 'keydown') return;
      const p = PRODUCTS.find(x => x.key === e.key);
      if (p) { App.actions.posAdd(null, p.id); return true; }
      if (e.key === 'Enter' && App.pos.lines.length) { App.actions.posPay(); return true; }
      if (e.key === 'Backspace' && App.pos.lines.length) { const l = App.pos.lines[App.pos.lines.length - 1]; l.q--; if (!l.q) App.pos.lines.pop(); App.rerender(); return true; }
      if (e.key.toLowerCase() === 'd' && App.pos.lines.length) { App.actions.posSplit(); return true; }
    };
  },
});
Object.assign(App.actions, {
  posMode: (el, id) => { App.pos.mode = id; App.rerender(); },
  posShowTicket: () => { const t = $('.ticket'); if (t) { t.scrollIntoView({ block: 'start', behavior: 'smooth' }); setTimeout(() => window.scrollBy({ top: -80, behavior: 'smooth' }), 350); } },
  posCat: (el, id) => { App.pos.cat = id; App.rerender(); },
  posAdd: (el, id) => { const p = PRODUCTS.find(x => x.id === id); if (!p.on) return; const l = App.pos.lines.find(x => x.pid === id && !x.note); l ? l.q++ : App.pos.lines.push({ pid: id, q: 1, note: '' }); App.rerender(); },
  posQty: (el, id) => { const [i, d] = id.split(':').map(Number); const l = App.pos.lines[i]; l.q += d; if (l.q <= 0) App.pos.lines.splice(i, 1); App.rerender(); },
  posClear: () => { App.pos.lines = []; App.pos.discount = 0; App.rerender(); },
  posNote: (el, i) => {
    const l = App.pos.lines[+i]; const p = PRODUCTS.find(x => x.id === l.pid);
    const quick = ['Sem cebola', 'Ao ponto', 'Mal passado', 'Bem passado', 'Sem glúten', 'Alergia: frutos do mar', 'Sem lactose', 'Para viagem'];
    App.modal({ title: 'Observação', size: 'narrow', body: `<p class="dim" style="margin-top:0">${p.name}${p.allergens.length ? ` · <span class="warn">contém ${p.allergens.join(', ')}</span>` : ''}</p>
      <div class="row wrap" style="gap:6px;margin-bottom:12px">${quick.map(q => `<button class="btn sm" data-q="${q}">${q}</button>`).join('')}</div><input class="input" id="nTxt" placeholder="Escreva a observação" value="${esc(l.note)}">`,
      foot: `<button class="btn primary" id="nOk">Salvar</button>`,
      onMount: m => { $$('[data-q]', m).forEach(b => b.onclick = () => { const x = $('#nTxt', m); x.value = x.value ? x.value + ', ' + b.dataset.q : b.dataset.q; }); $('#nOk', m).onclick = () => { l.note = $('#nTxt', m).value; App.closeOverlay(); App.rerender(); }; } });
  },
  posDiscount: () => App.modal({ title: 'Desconto', size: 'narrow', body: `<p class="dim" style="margin-top:0">Até 10% o operador aplica. Acima disso, exige aprovação da gerência e motivo — tudo vai para a trilha de auditoria.</p>
      <div class="row wrap" style="gap:6px">${[0, .05, .1, .15, .2].map(d => `<button class="btn ${App.pos.discount === d ? 'primary' : ''}" data-action="posSetDisc" data-id="${d}">${d ? fmt.pct(d, 0) : 'Sem desconto'}</button>`).join('')}</div>` }),
  posSetDisc: (el, d) => {
    d = +d;
    if (d > .1) { App.closeOverlay(); App.confirm({ title: 'Aprovação necessária', text: `Desconto de ${fmt.pct(d, 0)} acima da alçada do operador. Solicitar aprovação de <b>Marina Rocha (gerente)</b>?`, ok: 'Solicitar aprovação', onOk: () => { setTimeout(() => { App.pos.discount = d; AUDIT.unshift({ t: fmt.time(new Date()), who: 'Sérgio Batista', what: `Desconto ${fmt.pct(d, 0)}`, obj: App.pos.mode === 'mesa' ? 'Mesa ' + App.pos.table : 'Balcão', why: 'Solicitado no PDV', before: fmt.brl(posTotals().sub), after: '—', ok: 'Marina Rocha' }); App.toast('Desconto aprovado por Marina Rocha', 'Registrado na auditoria', 'pos', 'shield'); App.rerender(); }, 900); App.toast('Aprovação solicitada', 'Aguardando a gerente…', 'info', 'clock'); } }); return; }
    App.pos.discount = d; App.closeOverlay(); App.rerender();
  },
  posSend: () => {
    const P = App.pos; const ref = P.mode === 'mesa' ? 'Mesa ' + P.table : P.mode === 'balcao' ? 'Balcão' : P.mode === 'retirada' ? 'Retirada · balcão' : 'Entrega';
    const o = makeOrder(P.mode === 'mesa' ? 'Salão' : P.mode === 'delivery' ? 'Delivery próprio' : P.mode === 'retirada' ? 'Retirada' : 'Balcão', ref, P.lines.map(l => [l.pid, l.q, l.note]), 0);
    const st = [...new Set(o.items.map(i => STATIONS[PRODUCTS.find(p => p.id === i.pid).st].name))];
    feed('flame', `Pedido ${o.code} enviado · ${ref}`);
    App.toast(`Pedido ${o.code} na cozinha`, `Roteado para: ${st.join(', ')} · previsão ${o.promise} min`, 'pos', 'flame');
  },
  posSplit: () => {
    const t = posTotals();
    App.modal({ title: 'Dividir conta', body: `<div class="seg" id="spMode"><button class="on" data-m="p">Por pessoa</button><button data-m="i">Por item</button><button data-m="v">Por valor</button></div>
      <div id="spBody" style="margin-top:16px"></div>`,
      foot: `<button class="btn primary" data-action="posPay">Cobrar partes</button>`,
      onMount: m => {
        let n = 2; const body = $('#spBody', m);
        const paint = mode => {
          if (mode === 'p') body.innerHTML = `<div class="row between"><span class="dim">Pessoas</span><span class="t-qty"><button id="spMinus">${ic('minus')}</button><span>${n}</span><button id="spPlus">${ic('plus')}</button></span></div>
            <div class="serif num" style="font-size:44px;margin-top:14px">${fmt.brl(t.total / n)} <span class="muted" style="font-size:16px">por pessoa</span></div>`;
          if (mode === 'i') body.innerHTML = App.pos.lines.map(l => { const p = PRODUCTS.find(x => x.id === l.pid); return `<div class="li"><span class="li-ic">${l.q}×</span><div class="li-main">${p.name}</div><select class="select" style="width:130px"><option>Pessoa 1</option><option>Pessoa 2</option><option>Dividir igual</option></select></div>`; }).join('');
          if (mode === 'v') body.innerHTML = `<div class="stack"><div class="field"><label>Parte 1</label><input class="input" value="${(t.total / 2).toFixed(2)}"></div><div class="field"><label>Parte 2 (restante)</label><input class="input" value="${(t.total / 2).toFixed(2)}" disabled></div></div>`;
          const mi = $('#spMinus', body), pl = $('#spPlus', body);
          if (mi) { mi.onclick = () => { n = Math.max(2, n - 1); paint('p'); }; pl.onclick = () => { n++; paint('p'); }; }
        };
        $$('#spMode button', m).forEach(b => b.onclick = () => { $$('#spMode button', m).forEach(x => x.classList.toggle('on', x === b)); paint(b.dataset.m); });
        paint('p');
      } });
  },
  posPay: () => {
    const t = posTotals();
    App.modal({ title: `Cobrar ${fmt.brl(t.total)}`, body: `
      <div class="pay-methods" id="pm">${[['pix', 'Pix', 'pix'], ['credito', 'Crédito', 'card'], ['debito', 'Débito', 'card'], ['dinheiro', 'Dinheiro', 'cash']].map(([id, l, i], k) => `<button class="pay-m ${k === 0 ? 'on' : ''}" data-m="${id}">${ic(i)}${l}</button>`).join('')}</div>
      <div id="payBody" style="margin-top:16px"></div>
      <label class="row" style="margin-top:14px;font-size:13px;gap:10px"><input type="checkbox" id="payCpf"> CPF na nota (NFC-e)</label>
      <label class="row" style="margin-top:8px;font-size:13px;gap:10px"><input type="checkbox" id="payLoyal" checked> Pontuar no programa de fidelidade</label>`,
      foot: `<button class="btn ghost" data-action="close">Cancelar</button><button class="btn primary" id="payOk">Confirmar pagamento</button>`,
      onMount: m => {
        const body = $('#payBody', m); let method = 'pix';
        const paint = () => {
          if (method === 'pix') body.innerHTML = `<div class="row" style="gap:16px"><div style="width:110px;height:110px;border-radius:16px;background:#fff;display:grid;place-items:center;color:#111">${ic('qr').replace('class="ic', 'style="width:80px;height:80px" class="ic')}</div><div class="dim" style="font-size:13px">QR Code dinâmico gerado.<br>Confirmação automática via API do banco.<br><span class="muted">Conciliação em tempo real.</span></div></div>`;
          else if (method === 'dinheiro') body.innerHTML = `<div class="field"><label>Valor recebido</label><input class="input" id="cashIn" type="number" step="0.01" value="${Math.ceil(t.total / 50) * 50}"></div><div class="row between" style="margin-top:10px"><span class="muted">Troco</span><span class="serif num" style="font-size:28px" id="cashOut"></span></div>`;
          else body.innerHTML = `<div class="dim" style="font-size:13px">${ic('card')} Enviado ao terminal TEF. Aguardando cliente aproximar ou inserir o cartão…</div>`;
          const ci = $('#cashIn', body); if (ci) { const upd = () => $('#cashOut', body).textContent = fmt.brl(Math.max(0, +ci.value - t.total)); ci.oninput = upd; upd(); }
        };
        $$('.pay-m', m).forEach(b => b.onclick = () => { $$('.pay-m', m).forEach(x => x.classList.toggle('on', x === b)); method = b.dataset.m; paint(); });
        paint();
        $('#payOk', m).onclick = () => {
          // um evento atualiza todas as áreas: caixa, estoque teórico, indicadores e CRM
          TODAY.revenue += t.total; TODAY.orders++;
          App.pos.lines.forEach(l => { const p = PRODUCTS.find(x => x.id === l.pid); p.sold += l.q; });
          if (App.pos.lines.some(l => l.pid === 'p6')) { const i = INVENTORY.find(x => x.id === 'i3'); i.theo = +(i.theo - .3).toFixed(1); i.qty = +(i.qty - .3).toFixed(1); }
          if (App.pos.lines.some(l => l.pid === 'p5')) { const i = INVENTORY.find(x => x.id === 'i1'); i.qty = +(i.qty - .35).toFixed(2); }
          feed('cash', `Pagamento ${fmt.brl(t.total)} · ${method}`);
          App.closeOverlay();
          App.toast('Pagamento aprovado', `${fmt.brl(t.total)} · NFC-e emitida · estoque, caixa e indicadores atualizados`, 'pos', 'check');
          App.pos.lines = []; App.pos.discount = 0; App.rerender(); App.paintIsland();
        };
      } });
  },
});

/* ---------------- COZINHA (KDS) ---------------- */
App.kds = { station: 'all' };
App.register({
  id: 'kds', title: 'Cozinha', icon: 'flame', live: true, desc: 'Fila única por praça, cronômetros e expedição',
  badge: () => ORDERS.filter(o => o.status !== 'pronto' && orderState(o) === 'late').length,
  render() {
    const st = App.kds.station;
    const active = ORDERS.filter(o => o.status !== 'pronto');
    const visible = active.filter(o => st === 'all' || o.items.some(i => PRODUCTS.find(p => p.id === i.pid).st === st))
      .sort((a, b) => (a.promise - orderAge(a)) - (b.promise - orderAge(b)));
    const ages = active.map(orderAge).sort((a, b) => a - b);
    const med = ages.length ? ages[Math.floor(ages.length / 2)] : 0;
    const p90 = ages.length ? ages[Math.min(ages.length - 1, Math.floor(ages.length * .9))] : 0;
    const late = active.filter(o => orderState(o) === 'late').length;
    const load = Object.entries(STATIONS).map(([id, s]) => { const mins = active.reduce((sum, o) => sum + o.items.filter(i => !i.done && PRODUCTS.find(p => p.id === i.pid).st === id).reduce((x, i) => x + PRODUCTS.find(p => p.id === i.pid).prep * i.q, 0), 0); return { id, ...s, mins }; });
    const maxLoad = Math.max(30, ...load.map(l => l.mins));
    const keys = ['Q', 'W', 'E', 'R', 'T', 'Y'];
    const stations = [['all', 'Todas'], ...Object.entries(STATIONS).map(([id, s]) => [id, s.name])];
    return `
    ${UI.head({
      eyebrow: `${ic('flame')} ${active.length} pedidos na fila · ${App.phase().name}`,
      title: `Cozinha <em>ao vivo</em>`,
      actions: `<div class="seg">${stations.map(([id, n], i) => `<button class="${id === st ? 'on' : ''}" data-action="kdsStation" data-id="${id}">${n} <span class="muted kb" style="font-family:var(--mono);font-size:10px">${keys[i]}</span></button>`).join('')}</div>`,
    })}
    <div class="grid" style="margin-bottom:14px">
      <div class="c-3">${UI.kpi({ label: 'Tempo mediano', icon: 'clock', value: fmt.n(med, 0), unit: 'min', foot: 'pedidos em aberto' })}</div>
      <div class="c-3">${UI.kpi({ label: 'Percentil 90', icon: 'clock', value: fmt.n(p90, 0), unit: 'min', foot: 'os 10% mais lentos' })}</div>
      <div class="c-3">${UI.kpi({ label: 'Atrasados', icon: 'alert', value: `<span class="${late ? 'neg' : ''}">${late}</span>`, foot: 'acima da promessa' })}</div>
      <div class="c-3 glass card tight"><div class="k-lbl muted" style="font-size:12.5px;margin-bottom:8px">Carga por praça <span class="sub">(min de preparo)</span></div>
        ${load.map(l => `<div class="row" style="gap:8px;font-size:11.5px;margin:3px 0"><span style="width:62px" class="dim">${l.name}</span><div class="bar" style="flex:1"><i style="width:${l.mins / maxLoad * 100}%;background:${l.color}"></i></div><span class="num muted" style="width:24px;text-align:right">${l.mins}</span></div>`).join('')}
        ${load.some(l => l.mins > 45) ? `<div class="warn" style="font-size:11.5px;margin-top:6px">${ic('alert').replace('class="ic', 'style="width:12px;height:12px;display:inline" class="ic')} Gargalo na praça ${load.sort((a, b) => b.mins - a.mins)[0].name}</div>` : ''}
      </div>
    </div>
    <div class="kds">${visible.map((o, idx) => {
      const s = orderState(o), a = orderAge(o);
      return `<div class="glass kt ${s}" data-order="${o.id}">
        <div class="kt-h"><div><b>${o.ref}</b><small>${o.code} · ${o.origin}</small></div><span class="kt-timer" data-age="${o.createdAt}">${fmt.mmss(Date.now() - o.createdAt)}</span></div>
        <div class="kt-prog"><i data-prog="${o.createdAt}" data-promise="${o.promise}" style="width:${Math.min(100, a / o.promise * 100)}%"></i></div>
        <div class="kt-items">${o.items.map((it, ii) => { const p = PRODUCTS.find(x => x.id === it.pid); const dim = st !== 'all' && p.st !== st; return `<div class="kt-it ${it.done ? 'ok' : ''}" data-action="kdsItem" data-id="${o.id}:${ii}" style="${dim ? 'opacity:.35' : ''}">
          <span class="q">${it.q}</span><span class="n">${p.name}${it.note ? `<small>⚠ ${esc(it.note)}</small>` : ''}</span><span class="station-pill" style="color:${STATIONS[p.st].color}">${STATIONS[p.st].name}</span></div>`; }).join('')}</div>
        <div class="kt-f">${o.status === 'novo' ? `<button class="btn sm" data-action="kdsStart" data-id="${o.id}">${ic('play')} Iniciar</button>` : `<button class="btn sm warn" data-action="kdsProblem" data-id="${o.id}">${ic('alert')}</button>`}
          <button class="btn sm primary" data-action="kdsBump" data-id="${o.id}">${ic('check')} Pronto ${idx < 9 ? `<span class="kb">${idx + 1}</span>` : ''}</button></div>
      </div>`; }).join('') || `<div class="glass empty" style="grid-column:1/-1"><span class="serif">Fila limpa</span>Nenhum pedido aguardando nesta praça.</div>`}</div>`;
  },
  mount(el) {
    App.tickers.push(() => {
      $$('[data-age]', el).forEach(x => x.textContent = fmt.mmss(Date.now() - +x.dataset.age));
      $$('[data-prog]', el).forEach(x => { const a = (Date.now() - +x.dataset.prog) / 60000, p = +x.dataset.promise; x.style.width = Math.min(100, a / p * 100) + '%'; const card = x.closest('.kt'); card.classList.toggle('late', a > p); card.classList.toggle('warnt', a <= p && a > p * .75); });
    });
    const map = { q: 'all', w: 'quente', e: 'fria', r: 'bar', t: 'doce', y: 'forno' };
    App.viewKeys = e => {
      const k = e.key.toLowerCase();
      if (map[k]) { App.kds.station = map[k]; App.rerender(); return true; }
      if (/^[1-9]$/.test(e.key)) { const card = $$('.kt', el)[+e.key - 1]; if (card) App.actions.kdsBump(null, card.dataset.order); return true; }
    };
  },
});
Object.assign(App.actions, {
  kdsStation: (el, id) => { App.kds.station = id; App.rerender(); },
  kdsItem: (el, id) => { const [oid, i] = id.split(':'); const o = ORDERS.find(x => x.id === oid); o.items[+i].done = !o.items[+i].done; o.status = 'preparo'; el.classList.toggle('ok'); },
  kdsStart: (el, id) => { ORDERS.find(x => x.id === id).status = 'preparo'; App.rerender(); },
  kdsBump: (el, id) => {
    const o = ORDERS.find(x => x.id === id); const card = $(`[data-order="${id}"]`);
    const finish = () => { o.status = 'pronto'; feed('flame', `Pedido ${o.code} pronto · ${o.ref}`); App.rerender(); App.paintIsland(); App.dock(); };
    if (card) { card.classList.add('bump'); setTimeout(finish, 420); } else finish();
    App.toast(`${o.code} pronto`, `${o.ref} · ${o.origin === 'Salão' ? 'garçom notificado' : 'expedição notificada'}`, 'pos', 'check');
  },
  kdsProblem: (el, id) => {
    const o = ORDERS.find(x => x.id === id);
    App.modal({ title: `Problema · ${o.code}`, size: 'narrow', body: `<p class="dim" style="margin-top:0">O motivo e o responsável ficam registrados para análise de retrabalho.</p>
      <div class="stack" style="gap:6px">${['Refazer — erro de preparo', 'Falta de insumo', 'Devolvido pelo cliente', 'Item queimado / avaria', 'Pausar — aguardar mesa'].map(r => `<button class="btn" style="justify-content:flex-start" data-action="kdsProbDo" data-id="${id}" data-r="${r}">${r}</button>`).join('')}</div>` });
  },
  kdsProbDo: (el, id) => { const o = ORDERS.find(x => x.id === id); App.closeOverlay(); feed('alert', `${o.code}: ${el.dataset.r}`, 'neg'); App.toast('Ocorrência registrada', `${o.code} · ${el.dataset.r} · gerente avisado`, 'warn', 'alert'); },
});

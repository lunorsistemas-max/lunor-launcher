/* =========================================================================
   Inteligência: Copiloto · Radar de anomalias · Previsão · Simulador ·
   Automações · Governança (permissões, auditoria, integrações, LGPD)
   ========================================================================= */

/* ---------------- COPILOTO ---------------- */
App.chat = App.chat || [];
const COPILOT = [
  { k: ['lucro', 'caiu', 'queda', 'resultado'], need: 'financeiro', build: () => ({
    title: 'O lucro da semana caiu 6,8% — três causas explicam 91% da queda',
    facts: [
      `CMV subiu de 31,1% para ${fmt.pct(TODAY.cmv)}: o polvo ficou 5,4% mais caro e o bife de chorizo teve consumo 11% acima da ficha técnica (−${fmt.brl0(2140)}).`,
      `O repasse do crédito veio ${fmt.brl(547.6)} menor por uma tarifa de antecipação não prevista.`,
      'Horas extras da cozinha ficaram 18% acima do previsto (sábado sem auxiliar na praça fria): −R$ 1.180.',
    ],
    estimates: ['Impacto conjunto estimado: −R$ 4.210 na semana (faixa: R$ 3.600 a R$ 4.700).'],
    reco: ['Conferir o porcionamento do bife com a cozinha hoje.', 'Contestar a tarifa da adquirente (prazo: 5 dias).', 'Aplicar a escala sugerida para sábado.'],
    hyp: ['Parte do consumo extra de bife pode ser erro de registro de perdas, não de porcionamento — a conferência vai dizer.'],
    src: 'PDV, estoque, conciliação e escala', conf: .84,
    actions: [['Criar 3 tarefas', 'aiTasks'], ['Abrir radar', 'go:radar']],
  }) },
  { k: ['prato', 'prejuízo', 'prejuizo', 'margem', 'pratos'], need: 'cardapio', cost: true, build: () => {
    const below = PRODUCTS.filter(p => margin(p) < CONFIG.marginFloor).sort((a, b) => margin(a) - margin(b));
    return {
      title: `Nenhum prato dá prejuízo direto, mas ${below.length} estão abaixo do piso de margem`,
      facts: below.map(p => `${esc(p.name)}: margem ${fmt.pct(margin(p), 0)} (custo ${fmt.brl(p.cost)} · preço ${fmt.brl(p.price)}) · ${p.sold} vendas/30d.`),
      estimates: [`Levar o polvo grelhado a 55% de margem exige preço de ~${fmt.brl0(61.5 / .45)} ou custo de ${fmt.brl(129 * .45)}.`],
      reco: ['Polvo: trocar para o fornecedor com melhor custo total (−7%) antes de mexer no preço.', 'Paella: manter — é prato de destaque e puxa bebidas (ticket +R$ 64).', 'Clericot: revisar a receita ou retirar.'],
      hyp: ['No delivery, com comissão de 23%, a margem real desses itens é ainda menor.'],
      src: 'Fichas técnicas (custos atualizados hoje) e vendas 30 dias', conf: .93,
      actions: [['Simular preço do polvo', 'sim:p5'], ['Abrir cardápio', 'go:cardapio']],
    };
  } },
  { k: ['comprar', 'compra', 'fim de semana', 'abastecer', 'estoque'], need: 'estoque', build: () => {
    const need = INVENTORY.map(i => ({ i, n: Math.max(0, i.daily * 2.6 * 1.25 - i.qty) })).filter(x => x.n > 0).sort((a, b) => b.n * b.i.cost - a.n * a.i.cost).slice(0, 6);
    return {
      title: 'Para sábado e domingo (≈ 790 couverts), faltam 6 insumos',
      facts: need.map(x => `${esc(x.i.name)}: comprar ${fmt.n(Math.ceil(x.n * 10) / 10, 1)} ${x.i.unit} (saldo ${fmt.n(x.i.qty, 1)}).`),
      estimates: ['Previsão de 412 couverts no sábado (±10%) e 380 no domingo (±11%). Margem de segurança de 25% aplicada.'],
      reco: ['Pedir pescados até amanhã às 10h (prazo de entrega: 1 dia).', 'Embalagens: o estoque cobre só 3,7 dias de delivery.'],
      hyp: ['Previsão de sol no sábado costuma aumentar a varanda em 15%.'],
      src: 'Previsão de demanda, fichas técnicas e estoque', conf: .79,
      actions: [['Abrir sugestões de compra', 'go:compras']],
    };
  } },
  { k: ['jantar', 'agora', 'turno', 'como está', 'serviço'], build: () => {
    const s = App.liveStats();
    return {
      title: `Jantar: ${s.occ} de ${s.tables} mesas ocupadas, ${s.late} pedido(s) atrasado(s)`,
      facts: [`Vendas de hoje: ${fmt.brl0(TODAY.revenue)} (${fmt.pct(TODAY.revenue / TODAY.revenueGoal, 0)} da meta).`, `${s.active} pedidos na cozinha; praça quente com maior carga.`, `${WAITLIST.length} grupos na fila de espera; ${RESERVATIONS.length} reservas até 21h30.`],
      estimates: ['No ritmo atual, o dia fecha entre R$ 44 mil e R$ 49 mil.'],
      reco: s.attention ? ['Há mesa sem atendimento — enviar garçom agora.'] : ['Operação sob controle.'],
      hyp: [], src: 'Tempo real · PDV, KDS e salão', conf: .9,
      actions: [['Abrir modo turno', 'go:turno']],
    };
  } },
  { k: ['cliente', 'clientes', 'risco', 'vip', 'abandono'], need: 'clientes', build: () => {
    const r = CUSTOMERS.filter(c => c.risk === 'alto');
    return {
      title: `${r.length} clientes valiosos estão sumindo`,
      facts: r.map(c => `${esc(c.name)} (${c.tier}): sem visita há ${c.last} dias — o normal é a cada ${c.freq}.${c.complaint ? ' Tem reclamação aberta.' : ''}`),
      estimates: ['Contribuição anual em risco: ~R$ 6.900.'],
      reco: ['Gustavo: resolver a reclamação antes de qualquer oferta.', 'Marcela: convite para a Noite Temática (ela pede paella).', 'Rodrigo: lembrete com hambúrguer no delivery próprio, sem desconto.'],
      hyp: ['Rodrigo pode ter migrado para um concorrente da região.'],
      src: 'CRM unificado', conf: .76,
      actions: [['Ver clientes em risco', 'crm:risco']],
    };
  } },
  { k: ['caixa', 'saldo', 'dinheiro', 'dia 20', 'pagar'], need: 'financeiro', build: () => {
    const proj = CASHFLOW.filter(d => !d.real); const min = proj.reduce((m, d) => d.bal < m.bal ? d : m, proj[0]);
    return {
      title: `O menor saldo previsto é ${fmt.brl0(min.bal)}, em ${min.date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long' })}`,
      facts: proj.filter(d => d.note).map(d => `${d.date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}: ${d.note} (−${fmt.brl0(d.outflow)}).`),
      estimates: [`Faixa no pior cenário: ${fmt.brl0(min.lo)}.`],
      reco: ['O caixa cobre todos os compromissos. Antecipar recebíveis não é necessário.'],
      hyp: [], src: 'Fluxo de caixa projetado e contas a pagar', conf: .82,
      actions: [['Abrir financeiro', 'go:financeiro']],
    };
  } },
  { k: ['salário', 'salario', 'folha', 'quanto ganha'], need: 'governanca', build: () => ({ title: 'Dados salariais', facts: ['A folha consolidada está no DRE (Pessoal e encargos).'], estimates: [], reco: [], hyp: [], src: 'DRE', conf: 1, actions: [] }) },
];

function copilotAnswer(q) {
  const t = q.toLowerCase();
  const hit = COPILOT.find(c => c.k.some(k => t.includes(k)));
  if (!hit) return { title: 'Não tenho dados suficientes para responder com segurança', facts: [], estimates: [], reco: ['Experimente perguntar sobre lucro, margem dos pratos, compras, caixa, clientes ou o turno atual.'], hyp: [], src: '—', conf: 0, actions: [] };
  if ((hit.need && !App.can(hit.need)) || (hit.cost && !canSeeCost())) return { title: 'Essa informação não está disponível para o seu cargo', facts: [`O cargo ${ROLES[App.state.role].name} não tem acesso a esses dados. O copiloto respeita as mesmas permissões do sistema.`], estimates: [], reco: ['Peça a quem tem acesso, ou solicite permissão à gerência.'], hyp: [], src: 'Política de permissões', conf: 1, actions: [], locked: true };
  return hit.build();
}

function renderAnswer(a) {
  const sec = (lbl, icon, arr) => arr && arr.length ? `<div class="ai-sec"><div class="lbl">${ic(icon).replace('class="ic', 'style="width:12px;height:12px" class="ic')}${lbl}</div><ul>${arr.map(x => `<li>${x}</li>`).join('')}</ul></div>` : '';
  return `<div class="msg ai"><div class="ai-b"><h4>${esc(a.title)}</h4>
    ${sec('Fatos', 'check', a.facts)}${sec('Estimativas', 'trend', a.estimates)}${sec('Recomendação', 'sparkles', a.reco)}${sec('Hipóteses a confirmar', 'info', a.hyp)}
    ${a.actions && a.actions.length ? `<div class="ai-actions">${a.actions.map(([l, act]) => `<button class="btn sm" data-action="aiAct" data-id="${act}">${l}</button>`).join('')}</div>` : ''}
    <div class="ai-meta">${a.locked ? ic('lock') : ic('file')}<span>Fonte: ${a.src}</span><span>·</span><span>atualizado às ${fmt.time(new Date())}</span>${a.conf ? `<span>·</span><span>confiança ${fmt.pct(a.conf, 0)}</span>` : ''}</div></div></div>`;
}

App.register({
  id: 'copiloto', title: 'Copiloto', icon: 'sparkles', desc: 'Pergunte ao sistema — respostas com dados, fonte e ação',
  render() {
    const sugg = ['Por que o lucro caiu esta semana?', 'Quais pratos estão dando prejuízo?', 'O que preciso comprar para o fim de semana?', 'Como está o jantar agora?', 'Quais clientes valiosos estão em risco?', 'Quanto vou ter em caixa no fim do mês?'];
    return `${UI.head({
      eyebrow: `${ic('sparkles')} Copiloto do ${ROLES[App.state.role].name.toLowerCase()} · respeita suas permissões`,
      title: 'Da pergunta <em>à ação</em>',
      sub: 'Respostas com dados rastreáveis, separando fato, estimativa, recomendação e hipótese. Nada sensível é executado sem sua confirmação.',
    })}
    <div class="copilot">
      <div class="glass card chat">
        <div class="chat-log" id="chatLog">${App.chat.length ? App.chat.map(m => m.me ? `<div class="msg me">${esc(m.text)}</div>` : renderAnswer(m.a)).join('') : `<div class="empty" style="margin:auto"><span class="serif" style="font-size:34px">O que você quer saber?</span>Escolha uma sugestão ou escreva sua pergunta.</div>`}</div>
        <div class="suggest">${sugg.map(s => `<button data-action="aiAsk" data-id="${esc(s)}">${s}</button>`).join('')}</div>
        <div class="chat-in"><input id="aiQ" placeholder="Pergunte qualquer coisa sobre o restaurante…" autocomplete="off"><button class="btn primary icon" id="aiGo">${ic('send')}</button></div>
      </div>
      <div class="stack">
        <div class="glass card"><div class="card-h"><h3>${ic('shield')} Como o copiloto trabalha</h3></div>
          <div class="list" style="font-size:13px">
            <div class="li"><span class="li-ic pos">${ic('file')}</span><div class="li-main" style="white-space:normal">Responde só com dados autorizados, citando origem e horário.</div></div>
            <div class="li"><span class="li-ic info">${ic('layers')}</span><div class="li-main">Separa fato, estimativa, recomendação e hipótese.</div></div>
            <div class="li"><span class="li-ic warn">${ic('lock')}</span><div class="li-main">Não revela salários, dados pessoais ou finanças a quem não tem acesso.</div></div>
            <div class="li"><span class="li-ic violet">${ic('check')}</span><div class="li-main">Pede confirmação antes de mudar preço, pagar, enviar campanha ou excluir dados.</div></div>
            <div class="li"><span class="li-ic">${ic('info')}</span><div class="li-main">Quando faltam dados, diz que não sabe.</div></div>
          </div></div>
        <div class="glass card"><div class="card-h"><h3>${ic('history')} Ações recentes do copiloto</h3></div>
          <div class="list" style="font-size:12.5px">
${(window.__LUNOR_MARCA__&&window.__LUNOR_MARCA__.zerado)?'<div class="li"><div class="li-main"><div class="li-t">Nenhuma ação ainda</div><div class="li-s">As ações do copiloto aparecem aqui conforme a casa usa o sistema.</div></div></div>':`            <div class="li"><div class="li-main"><div class="li-t">3 tarefas criadas a partir do radar</div><div class="li-s">ontem · aprovadas por Gabriel</div></div><span class="tag pos">medido</span></div>
            <div class="li"><div class="li-main"><div class="li-t">Sugestão de preço: Malbec R$ 42 → R$ 44</div><div class="li-s">há 3 dias · volume −2%, margem +4%</div></div><span class="tag pos">acertou</span></div>
            <div class="li"><div class="li-main"><div class="li-t">Previsão de sábado passado: 398 cv</div><div class="li-s">real: 421 (dentro da faixa)</div></div><span class="tag info">±6%</span></div>
          `}</div></div>
      </div>
    </div>`;
  },
  mount(el) {
    const send = () => { const q = $('#aiQ', el).value.trim(); if (q) App.actions.aiAsk(null, q); };
    $('#aiGo', el).onclick = send; $('#aiQ', el).onkeydown = e => { if (e.key === 'Enter') send(); };
    if (App.chat.length) $('#chatLog', el).lastElementChild?.scrollIntoView({ block: 'end' });
  },
});
Object.assign(App.actions, {
  aiAsk: (el, q) => {
    App.chat.push({ me: true, text: q });
    App.rerender();
    const log = $('#chatLog'); log.insertAdjacentHTML('beforeend', '<div class="typing" id="typing"><i></i><i></i><i></i></div>'); $('#typing').scrollIntoView({ block: 'end', behavior: 'smooth' });
    setTimeout(() => { App.chat.push({ a: copilotAnswer(q) }); if (App.current === 'copiloto') { App.rerender(); const l = $('#chatLog'); l && l.lastElementChild && l.lastElementChild.scrollIntoView({ block: 'end', behavior: 'smooth' }); $('#aiQ') && $('#aiQ').focus(); } }, 900);
  },
  aiAct: (el, act) => {
    const [k, v] = act.split(':');
    if (k === 'go') return App.go(v);
    if (k === 'sim') { App.simPreset = v; return App.go('simulador'); }
    if (k === 'crm') { App.crm.seg = v; return App.go('clientes'); }
    if (k === 'aiTasks') App.confirm({ title: 'Criar tarefas', text: 'Criar 3 tarefas com responsável e prazo:<br>• Conferência de porcionamento (Paulo, hoje)<br>• Contestar tarifa da adquirente (Ana, 5 dias)<br>• Aplicar escala de sábado (Marina, amanhã)', ok: 'Criar tarefas', onOk: () => { [['Contestar tarifa de antecipação da adquirente', 'Ana Teixeira', 'Em 5 dias', 'med'], ['Aplicar escala sugerida de sábado', 'Marina Rocha', 'Amanhã', 'high']].forEach(([t, o, d, p]) => TASKS.unshift({ id: 't' + Math.random(), title: t, owner: o, due: d, prio: p, origin: 'Copiloto', evidence: 'Registro da ação', done: false })); App.toast('Tarefas criadas', 'Responsáveis notificados · resultado será medido', 'pos', 'checkSq'); App.dock(); } });
  },
});

/* ---------------- RADAR DE ANOMALIAS ---------------- */
App.radar = { handled: new Set() };
App.register({
  id: 'radar', title: 'Radar', icon: 'radar', desc: 'Padrões fora do normal com impacto e evidência',
  badge: () => ANOMALIES.filter(a => !App.radar.handled.has(a.id) && a.sev === 'crit').length,
  render() {
    const open = ANOMALIES.filter(a => !App.radar.handled.has(a.id));
    const impact = open.reduce((s, a) => s + a.impact, 0);
    const exp = [5.1, 5.3, 4.9, 5.6, 5.2, 5.4, 5.3], act = [5.2, 5.4, 5.6, 6.3, 5.9, 6.1, 6.0];
    return `${UI.head({
      eyebrow: `${ic('radar')} Varredura contínua · última às ${fmt.time(new Date())}`,
      title: `${open.length} anomalias · <em>${fmt.brl0(impact)}</em> em jogo`,
      sub: 'Consumo acima da ficha, descontos atípicos, cancelamentos concentrados, aumento de taxa, quebra de caixa e horas extras. Cada alerta traz impacto, evidência e confiança.',
    })}
    <div class="grid">
      <div class="c-8 stack">${ANOMALIES.map(a => { const done = App.radar.handled.has(a.id); return `<div class="glass card" style="opacity:${done ? .5 : 1}">
        <div class="row between" style="gap:12px;align-items:flex-start"><div class="row" style="gap:12px;align-items:flex-start"><span class="li-ic ${a.sev === 'crit' ? 'neg' : a.sev === 'high' ? 'warn' : 'info'}">${ic('alert')}</span>
          <div><div style="font-weight:600;font-size:15px">${esc(a.title)}</div><div class="row wrap" style="gap:6px;margin-top:6px">${UI.sevTag(a.sev)}<span class="tag">${a.area}</span><span class="tag">confiança ${fmt.pct(a.conf, 0)}</span></div></div></div>
          <div style="text-align:right;flex:none"><div class="serif num neg" style="font-size:28px;line-height:1">−${fmt.brl0(a.impact)}</div><div class="muted" style="font-size:11px">impacto estimado/mês</div></div></div>
        <div style="margin:14px 0 0;padding:12px 14px;border-radius:14px;background:var(--glass);font-size:13px"><span class="muted">Evidência:</span> ${a.evidence}</div>
        <div class="row between wrap" style="margin-top:12px;gap:8px"><span class="muted" style="font-size:12.5px;min-width:0;flex:1 1 240px">Ação sugerida: <span style="color:var(--ink)">${a.action}</span> · ${a.owner}</span>
          ${done ? '<span class="tag pos">Tarefa criada</span>' : `<span class="row" style="gap:6px"><button class="btn sm ghost" data-action="radarDismiss" data-id="${a.id}">Ignorar</button><button class="btn sm primary" data-action="radarTask" data-id="${a.id}">${ic('checkSq')} Criar tarefa</button></span>`}</div>
      </div>`; }).join('')}</div>
      <div class="c-4 stack">
        <div class="glass card"><div class="card-h"><h3>${ic('trend')} Bife de chorizo · kg/dia</h3></div>
          ${charts.line({ h: 170, labels: ['sex', 'sáb', 'dom', 'seg', 'ter', 'qua', 'qui'], yfmt: v => fmt.n(v, 1), series: [{ values: exp, color: 'var(--ink-4)', dash: true }, { values: act, color: 'var(--neg)', fill: true }] })}
          <div class="legend" style="margin-top:6px"><span><i style="background:var(--ink-4)"></i>Esperado pela ficha</span><span><i style="background:var(--neg)"></i>Consumo real</span></div></div>
        <div class="glass card"><div class="card-h"><h3>${ic('info')} Critérios do radar</h3></div>
          <p class="dim" style="font-size:13px;margin:0">Um alerta só aparece quando a variação passa de 2 desvios-padrão do histórico da própria casa, considerando dia da semana e eventos. Toda inteligência tem fonte, confiança, explicação, ação sugerida e medição posterior — nada de “IA decorativa”.</p></div>
      </div>
    </div>`;
  },
});
Object.assign(App.actions, {
  radarTask: (el, id) => { const a = ANOMALIES.find(x => x.id === id); App.radar.handled.add(id); TASKS.unshift({ id: 't' + Date.now(), title: a.action, owner: a.owner, due: 'Amanhã', prio: a.sev, origin: 'Radar de anomalias', evidence: 'Registro + justificativa', done: false }); App.toast('Tarefa criada', `${a.owner} notificado`, 'pos', 'checkSq'); App.rerender(); App.dock(); },
  radarDismiss: (el, id) => App.modal({ title: 'Ignorar alerta', size: 'narrow', body: `<p class="dim" style="margin-top:0">Para manter a auditoria, informe o motivo. Isso também calibra o radar.</p><div class="stack" style="gap:6px">${['Falso positivo — dado incorreto', 'Já resolvido fora do sistema', 'Esperado (evento/sazonalidade)'].map(r => `<button class="btn" style="justify-content:flex-start" data-action="radarDismissOk" data-id="${id}">${r}</button>`).join('')}</div>` }),
  radarDismissOk: (el, id) => { App.radar.handled.add(id); App.closeOverlay(); App.toast('Alerta arquivado', 'Motivo registrado · o radar aprende com isso', 'info', 'radar'); App.rerender(); App.dock(); },
});

/* ---------------- PREVISÃO ---------------- */
App.fc = { adj: {} };
App.register({
  id: 'previsao', title: 'Previsão', icon: 'trend', desc: 'Demanda, insumos, escala e capacidade com faixa de incerteza',
  render() {
    const days = WEEK_FORECAST.map(d => { const a = App.fc.adj[d.d] || 0; const f = 1 + a / 100; return { ...d, covers: Math.round(d.covers * f), lo: Math.round(d.lo * f), hi: Math.round(d.hi * f), revenue: Math.round(d.revenue * f), staff: Math.round(d.staff * (1 + a / 160)), a }; });
    const tot = days.reduce((s, d) => s + d.covers, 0);
    const sat = days[0];
    const mise = window.__LUNOR_MARCA__ ? [] : [['Croquetas', 'quente', Math.round(sat.covers * .26)], ['Massa fresca (porções)', 'quente', Math.round(sat.covers * .22)], ['Base de paella', 'quente', Math.round(sat.covers * .08)], ['Tomates confitados (kg)', 'fria', +(sat.covers * .018).toFixed(1)], ['Massa de churros (porções)', 'doce', Math.round(sat.covers * .25)]];
    return `${UI.head({
      eyebrow: `${ic('trend')} Histórico + dia da semana + reservas + eventos + clima + campanhas`,
      title: `${fmt.n(tot)} couverts <em>nos próximos 7 dias</em>`,
      sub: 'A previsão vira necessidade de insumos, escala, mise en place e capacidade por praça. Sempre com faixa de incerteza — e você pode ajustar manualmente.',
    })}
    <div class="grid">
      <div class="c-12 glass card">
        <div class="card-h"><h3>${ic('calendar')} Couverts previstos por dia</h3><div class="legend"><span><i style="background:var(--info)"></i>Previsão</span><span><i style="background:var(--ink);opacity:.1"></i>Faixa (mín–máx)</span></div></div>
        <div class="days7">${days.map(d => { const max = 520; return `<div class="glass card tight" style="display:flex;flex-direction:column;gap:6px">
          <div class="row between"><b>${d.d}</b><span class="muted" style="font-size:11px">${d.date}</span></div>
          <div style="position:relative;height:120px;border-radius:10px;background:var(--glass)"><div style="position:absolute;left:20%;right:20%;bottom:${d.lo / max * 100}%;height:${(d.hi - d.lo) / max * 100}%;background:var(--ink);opacity:.1;border-radius:6px"></div><div style="position:absolute;left:30%;right:30%;bottom:0;height:${d.covers / max * 100}%;background:linear-gradient(180deg, var(--info), color-mix(in oklab, var(--info) 40%, transparent));border-radius:6px 6px 2px 2px;transition:height .5s var(--ease)"></div></div>
          <div class="serif num" style="font-size:26px;line-height:1">${d.covers}</div><div class="muted num" style="font-size:11px">${d.lo}–${d.hi} · ${fmt.k(d.revenue)}</div>
          <div class="muted" style="font-size:11px">${d.weather}${d.event ? ` · <span class="violet">${d.event}</span>` : ''}</div>
          <div class="row" style="gap:4px"><button class="btn sm icon" data-action="fcAdj" data-id="${d.d}:-5">${ic('minus')}</button><span class="num" style="flex:1;text-align:center;font-size:12px">${d.a > 0 ? '+' : ''}${d.a}%</span><button class="btn sm icon" data-action="fcAdj" data-id="${d.d}:5">${ic('plus')}</button></div>
        </div>`; }).join('')}</div>
      </div>
      <div class="c-4 glass card"><div class="card-h"><h3>${ic('users')} Escala necessária</h3></div>
        <div class="list">${days.map(d => `<div class="li"><span style="width:36px;font-weight:600">${d.d}</span><div class="li-main"><div class="bar info"><i style="width:${d.staff / 22 * 100}%"></i></div></div><span class="num">${d.staff} pessoas</span></div>`).join('')}</div></div>
      <div class="c-4 glass card"><div class="card-h"><h3>${ic('chef')} Mise en place · ${sat.d}</h3><span class="sub">${sat.covers} couverts</span></div>
        <div class="list">${mise.map(([n, st, q]) => `<div class="li"><span class="station-pill" style="color:${STATIONS[st].color}">${STATIONS[st].name}</span><div class="li-main">${n}</div><b class="num">${q}</b></div>`).join('')}</div></div>
      <div class="c-4 glass card"><div class="card-h"><h3>${ic('flame')} Capacidade por praça · ${sat.d} 20h–22h</h3></div>
        ${((window.__LUNOR_MARCA__&&window.__LUNOR_MARCA__.zerado)?[['quente', 0], ['fria', 0], ['bar', 0], ['doce', 0], ['forno', 0]]:[['quente', 1.12], ['fria', .71], ['bar', .84], ['doce', .58], ['forno', .66]]).map(([st, l]) => `<div style="margin:8px 0"><div class="row between" style="font-size:12.5px"><span>${STATIONS[st].name}</span><span class="num ${l > 1 ? 'neg' : l > .85 ? 'warn' : ''}">${fmt.pct(l, 0)}</span></div><div class="bar ${l > 1 ? 'neg' : l > .85 ? 'warn' : 'pos'}" style="margin-top:4px"><i style="width:${Math.min(100, l * 100)}%"></i></div></div>`).join('')}
        ${(window.__LUNOR_MARCA__&&window.__LUNOR_MARCA__.zerado)?'':'<p class="warn" style="font-size:12px;margin:10px 0 0">Praça quente acima da capacidade no pico: antecipar pré-preparo ou pausar o arroz negro no delivery entre 20h e 22h.</p>'}</div>
    </div>`;
  },
});
App.actions.fcAdj = (el, id) => { const [d, v] = id.split(':'); App.fc.adj[d] = Math.max(-30, Math.min(30, (App.fc.adj[d] || 0) + +v)); App.rerender(); };

/* ---------------- SIMULADOR DE DECISÕES ---------------- */
App.sim = { pid: 'p5', price: null, costAdj: 0, mode: 'preco', mon: { open: false } };
function simCalc() {
  const S = App.sim; const p = PRODUCTS.find(x => x.id === S.pid) || PRODUCTS[0];
  const price = S.price ?? p.price; const cost = p.cost * (1 + S.costAdj / 100);
  const elast = -1.15;
  const vol0 = p.sold, vol = Math.max(0, Math.round(vol0 * Math.pow(price / p.price, elast)));
  const c0 = (p.price - p.cost) * vol0, c1 = (price - cost) * vol;
  const m1 = 1 - cost / price;
  const curveP = Array.from({ length: 21 }, (_, i) => p.price * (.8 + i * .02));
  const curveC = curveP.map(pp => (pp - cost) * vol0 * Math.pow(pp / p.price, elast));
  const best = curveP[curveC.indexOf(Math.max(...curveC))];
  return { p, price, cost, vol0, vol, c0, c1, m1, curveP, curveC, best };
}
function simResults() {
  const { p, price, vol0, vol, c0, c1, m1, curveP, curveC } = simCalc();
  const near = curveP.reduce((bi, v, i) => Math.abs(v - price) < Math.abs(curveP[bi] - price) ? i : bi, 0);
  return `<div class="grid">
      <div class="c-4">${UI.kpi({ label: 'Margem', value: fmt.pct(m1, 0), foot: `antes ${fmt.pct(margin(p), 0)} · ${m1 < CONFIG.marginFloor ? '<span class="neg">abaixo do piso</span>' : '<span class="pos">dentro do piso</span>'}` })}</div>
      <div class="c-4">${UI.kpi({ label: 'Volume previsto (30d)', value: vol, foot: `antes ${vol0} · ${vol >= vol0 ? '+' : ''}${fmt.pct(vol / vol0 - 1)}` })}</div>
      <div class="c-4">${UI.kpi({ label: 'Contribuição (30d)', value: fmt.k(c1).replace('R$ ', ''), unit: 'R$', foot: `${c1 >= c0 ? '<span class="pos">+' : '<span class="neg">'}${fmt.brl0(c1 - c0)}</span> vs atual` })}</div>
    </div>
    <div class="glass card"><div class="card-h"><h3>${ic('trend')} Contribuição mensal × preço</h3><span class="sub">faixa −20% a +20%</span></div>
      ${charts.line({ h: 220, labels: curveP.map(v => 'R$' + Math.round(v)), tfmt: fmt.brl0, series: [{ name: 'Contribuição', values: curveC, color: 'var(--violet)', fill: true }], markers: [{ i: near, v: curveC[near], color: 'var(--ink)', label: 'simulado' }, { i: curveC.indexOf(Math.max(...curveC)), v: Math.max(...curveC), color: 'var(--pos)', label: 'ótimo' }] })}
    </div>`;
}

App.register({
  id: 'simulador', title: 'Simulador', icon: 'sliders', desc: 'Efeito de preço, custo e decisões antes de agir',
  render() {
    if (App.simPreset) { App.sim.pid = App.simPreset; App.sim.price = null; App.sim.costAdj = 0; App.simPreset = null; }
    if (!PRODUCTS.length) return `<div class="glass card empty"><span class="serif">Cadastre os produtos primeiro</span>O simulador usa preço, custo e vendas do cardápio. Cadastre em Cadastros → Produtos.</div>`;
    if (!PRODUCTS.some(x => x.id === App.sim.pid)) { App.sim.pid = (PRODUCTS[0] || {}).id; App.sim.price = null; }
    const S = App.sim; const { p, price, best } = simCalc();
    return `${UI.head({
      eyebrow: `${ic('sliders')} Simule antes · compare com o resultado real depois`,
      title: 'Simulador de <em>decisões</em>',
      sub: 'Veja o efeito de uma mudança em margem, volume e contribuição antes de colocá-la em prática. Elasticidade estimada a partir do histórico de vendas da casa.',
      actions: UI.seg([['preco', 'Preço de prato'], ['dia', 'Abrir mais um dia']], S.mode, 'simMode'),
    })}
    ${S.mode === 'preco' ? `<div class="grid">
      <div class="c-4 glass card stack">
        <div class="field"><label>Prato</label><select class="select" id="simP">${PRODUCTS.filter(x => x.cat !== 'bebidas').map(x => `<option value="${x.id}" ${x.id === p.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>
        <div class="field"><label>Novo preço: <b id="simPriceL">${fmt.brl(price)}</b> <span class="muted">(atual ${fmt.brl(p.price)})</span></label><input type="range" id="simPrice" min="${Math.round(p.price * .8)}" max="${Math.round(p.price * 1.25)}" step="1" value="${Math.round(price)}"></div>
        <div class="field"><label>Variação de custo do insumo: <b id="simCostL">${S.costAdj > 0 ? '+' : ''}${S.costAdj}%</b></label><input type="range" id="simCost" min="-20" max="20" step="1" value="${S.costAdj}"></div>
        <div style="padding:12px 14px;border-radius:14px;background:var(--glass);font-size:12.5px" class="dim">Preço que maximiza a contribuição (com o custo acima): <b style="color:var(--ink)" id="simBest">${fmt.brl0(best)}</b></div>
        <button class="btn primary" data-action="simApply">${ic('check')} Aplicar novo preço</button>
        <p class="muted" style="font-size:11.5px;margin:0">Alterar preço exige sua confirmação, atualiza PDV, QR e delivery, e fica na auditoria. Em 14 dias o sistema compara a previsão com o real.</p>
      </div>
      <div class="c-8 stack" id="simOut">${simResults()}</div>
</div>` : (() => {
        const covers = 132, rev = 18600, varCost = rev * (TODAY.cmv + .06), labor = 10 * 190, fixed = 900;
        const res = rev - varCost - labor - fixed;
        return `<div class="grid">
          <div class="c-6 glass card"><div class="card-h"><h3>${ic('calendar')} Abrir às segundas-feiras (jantar)</h3></div>
            ${[['Couverts previstos', `${covers} (faixa 110–156)`], ['Receita prevista', fmt.brl0(rev)], ['CMV + taxas variáveis', '−' + fmt.brl0(varCost)], ['Equipe (10 pessoas · 7h)', '−' + fmt.brl0(labor)], ['Energia, gás e extras', '−' + fmt.brl0(fixed)]].map(([k, v]) => `<div class="row between" style="padding:9px 0;border-bottom:1px solid var(--line);font-size:13.5px"><span class="dim">${k}</span><span class="num">${v}</span></div>`).join('')}
            <div class="row between" style="padding-top:12px"><b>Resultado por segunda</b><span class="serif num ${res > 0 ? 'pos' : 'neg'}" style="font-size:32px">${fmt.brl0(res)}</span></div>
            <div class="muted" style="font-size:12px;margin-top:4px">≈ ${fmt.brl0(res * 4.3)}/mês · pior cenário (110 cv): ${fmt.brl0(res - 22 * 141 * .62)}</div></div>
          <div class="c-6 glass card"><div class="card-h"><h3>${ic('info')} Efeitos colaterais considerados</h3></div>
            <div class="list" style="font-size:13px">
              <div class="li"><span class="li-ic warn">${ic('users')}</span><div class="li-main" style="white-space:normal">Equipe: perde a folga fixa de segunda — 3 pessoas precisariam trocar o dia de descanso.</div></div>
              <div class="li"><span class="li-ic info">${ic('box')}</span><div class="li-main" style="white-space:normal">Estoque: reduz perdas de hortifruti do fim de semana em ~R$ 380/mês.</div></div>
              <div class="li"><span class="li-ic warn">${ic('refresh')}</span><div class="li-main" style="white-space:normal">Canibalização estimada de 8% das vendas de terça.</div></div>
            </div>
            <button class="btn" style="margin-top:12px" data-action="simPilot">${ic('play')} Rodar piloto de 4 semanas</button></div></div>`;
      })()}`;
  },
  mount(el) {
    const p = $('#simP', el); if (!p) return;
    p.onchange = () => { App.sim.pid = p.value; App.sim.price = null; App.rerender(); };
    // atualiza os resultados enquanto arrasta, sem redesenhar os controles
    const live = () => { const r = simCalc(); $('#simPriceL', el).textContent = fmt.brl(r.price); $('#simCostL', el).textContent = (App.sim.costAdj > 0 ? '+' : '') + App.sim.costAdj + '%'; $('#simBest', el).textContent = fmt.brl0(r.best); const out = $('#simOut', el); out.innerHTML = simResults(); charts.flush(out); };
    const pr = $('#simPrice', el); pr.oninput = () => { App.sim.price = +pr.value; live(); };
    const co = $('#simCost', el); co.oninput = () => { App.sim.costAdj = +co.value; live(); };
  },
});
Object.assign(App.actions, {
  simMode: (el, id) => { App.sim.mode = id; App.rerender(); },
  simApply: () => { const p = PRODUCTS.find(x => x.id === App.sim.pid); const np = App.sim.price ?? p.price; if (np === p.price) return App.toast('Nada a aplicar', 'O preço simulado é igual ao atual', 'info', 'info');
    App.confirm({ title: 'Confirmar alteração de preço', text: `<b>${esc(p.name)}</b>: ${fmt.brl(p.price)} → <b>${fmt.brl(np)}</b>.<br>Atualiza PDV, cardápio QR e delivery próprio. A previsão será comparada com o resultado real em 14 dias.`, ok: 'Alterar preço', onOk: () => { AUDIT.unshift({ t: fmt.time(new Date()), who: ROLES[App.state.role].name, what: 'Alteração de preço', obj: p.name, why: 'Simulador de decisões', before: fmt.brl(p.price), after: fmt.brl(np), ok: '—' }); p.price = np; App.sim.price = null; App.toast('Preço alterado', `${esc(p.name)} · ${fmt.brl(np)} em todos os canais`, 'pos', 'check'); App.rerender(); } }); },
  simPilot: () => App.toast('Piloto agendado', 'Segundas de 17/11 a 08/12 · tarefas de escala e compras criadas', 'pos', 'calendar'),
});

/* ---------------- AUTOMAÇÕES ---------------- */
App.register({
  id: 'automacoes', title: 'Automações', icon: 'workflow', desc: 'Gatilho → condição → ação → responsável',
  render() {
    const on = AUTOMATIONS.filter(a => a.on).length;
    return `${UI.head({
      eyebrow: `${ic('workflow')} ${on} de ${AUTOMATIONS.length} ativas · ${AUTOMATIONS.reduce((s, a) => s + a.runs, 0)} execuções no mês`,
      title: 'A operação <em>se conecta</em>',
      sub: 'Modelos prontos para começar; regras ajustáveis para quem quer ir além. Ações financeiras, fiscais ou que afetam pessoas sempre pedem validação humana.',
      actions: `<button class="btn primary" data-action="newAutomation">${ic('plus')} Nova automação</button>`,
    })}
    <div class="stack">${AUTOMATIONS.map(a => `<div class="glass card" style="opacity:${a.on ? 1 : .6}">
      <div class="row between" style="margin-bottom:12px;gap:10px"><div class="row wrap" style="gap:10px;min-width:0"><span class="li-ic ${a.on ? 'pos' : ''}">${ic(a.icon)}</span><b>${a.trigger}</b>${a.approval ? '<span class="tag warn">exige aprovação</span>' : '<span class="tag">automática</span>'}</div>
        <div class="row" style="gap:10px"><span class="muted num" style="font-size:12px">${a.runs} execuções</span><button class="btn sm ghost" data-action="autoSim" data-id="${a.id}">${ic('play')} Simular</button><button class="toggle ${a.on ? 'on' : ''}" data-action="autoToggle" data-id="${a.id}" aria-label="Ativar"></button></div></div>
      <div class="flow">
        <div class="flow-node"><small>Quando</small>${a.trigger}</div><div class="flow-arrow">${ic('arrowR')}</div>
        <div class="flow-node"><small>Se</small>${a.cond}</div><div class="flow-arrow">${ic('arrowR')}</div>
        <div class="flow-node" style="flex:2"><small>Então</small>${a.action}</div><div class="flow-arrow">${ic('arrowR')}</div>
        <div class="flow-node"><small>Responsável</small>${a.owner}</div>
      </div></div>`).join('')}</div>`;
  },
});
Object.assign(App.actions, {
  autoToggle: (el, id) => { const a = AUTOMATIONS.find(x => x.id === id); a.on = !a.on; AUDIT.unshift({ t: fmt.time(new Date()), who: ROLES[App.state.role].name, what: a.on ? 'Automação ativada' : 'Automação desativada', obj: a.trigger, why: '—', before: a.on ? 'off' : 'on', after: a.on ? 'on' : 'off', ok: '—' }); App.toast(a.on ? 'Automação ativada' : 'Automação desativada', a.trigger, a.on ? 'pos' : 'info', 'workflow'); App.rerender(); },
  autoSim: (el, id) => { const a = AUTOMATIONS.find(x => x.id === id); const n = Math.max(2, Math.round(a.runs * 1.1) || 4);
    App.modal({ title: 'Simulação · últimos 30 dias', body: `<p class="dim" style="margin-top:0">Se a regra <b>“${a.trigger}”</b> estivesse ativa com a condição atual:</p>
      <div class="grid" style="gap:8px"><div class="c-4 glass card tight"><div class="muted" style="font-size:11.5px">Teria disparado</div><div class="serif num" style="font-size:30px">${n}×</div></div><div class="c-4 glass card tight"><div class="muted" style="font-size:11.5px">Aprovações pedidas</div><div class="serif num" style="font-size:30px">${a.approval ? n : 0}</div></div><div class="c-4 glass card tight"><div class="muted" style="font-size:11.5px">Impacto estimado</div><div class="serif num pos" style="font-size:30px">${fmt.k(n * 180)}</div></div></div>
      <p class="muted" style="font-size:12px">Nenhuma ação foi executada — isto é só uma simulação sobre o histórico.</p>` }); },
  newAutomation: () => {
    const trig = ['Estoque abaixo do ponto de pedido', 'Preço de insumo aumenta', 'Pedido ultrapassa tempo previsto', 'Cliente sem retorno por período', 'NPS ou avaliação negativa', 'Produto com margem abaixo do limite', 'Fechamento de caixa divergente', 'Evento agendado', 'Funcionário novo cadastrado', 'Previsão de movimento elevado'];
    const acts = ['Criar tarefa', 'Enviar alerta', 'Gerar sugestão de compra', 'Recalcular custos e margens', 'Incluir em campanha', 'Abrir ocorrência', 'Sugerir escala'];
    App.modal({ title: 'Nova automação', body: `<div class="stack">
      <div class="field"><label>Quando (gatilho)</label><select class="select" id="naT">${trig.map(t => `<option>${t}</option>`).join('')}</select></div>
      <div class="field"><label>Se (condição)</label><input class="input" id="naC" value="Sempre"></div>
      <div class="field"><label>Então (ação)</label><select class="select" id="naA">${acts.map(t => `<option>${t}</option>`).join('')}</select></div>
      <div class="row"><div class="field" style="flex:1"><label>Responsável</label><select class="select" id="naO"><option>Gerente</option><option>Dono</option><option>Estoquista</option><option>Financeiro</option><option>Chefe de cozinha</option></select></div><div class="field" style="flex:1"><label>Prazo</label><select class="select"><option>Imediato</option><option>No mesmo turno</option><option>24 horas</option></select></div></div>
      <label class="row" style="gap:8px;font-size:13px"><input type="checkbox" id="naAp" checked> Exigir aprovação humana antes de executar</label></div>`,
      foot: `<button class="btn ghost" data-action="close">Cancelar</button><button class="btn primary" id="naOk">Criar automação</button>`,
      onMount: m => $('#naOk', m).onclick = () => { AUTOMATIONS.unshift({ id: 'au' + Date.now(), on: true, trigger: $('#naT', m).value, cond: $('#naC', m).value, action: $('#naA', m).value, owner: $('#naO', m).value, approval: $('#naAp', m).checked, runs: 0, icon: 'workflow' }); App.closeOverlay(); App.toast('Automação criada', 'Ativa · histórico e reversão disponíveis', 'pos', 'workflow'); if (App.current === 'automacoes') App.rerender(); } });
  },
});

/* ---------------- GOVERNANÇA ---------------- */
App.register({
  id: 'governanca', title: 'Governança', icon: 'shield', desc: 'Permissões, auditoria, integrações, LGPD e unidades',
  render() {
    const caps = [['Vender e lançar pedidos', 'pdv'], ['Ver custos e margens', '_cost'], ['Aprovar descontos > 10%', '_disc'], ['Ver financeiro e DRE', 'financeiro'], ['Alterar preços', '_price'], ['Ver dados de clientes', 'clientes'], ['Aprovar compras', 'compras'], ['Ver auditoria', 'governanca']];
    const has = (r, c) => c === '_cost' ? ['dono', 'gerente', 'estoque', 'financeiro'].includes(r) : c === '_disc' ? ['dono', 'gerente'].includes(r) : c === '_price' ? r === 'dono' : App.can(c, r);
    const units = window.__LUNOR_MARCA__ ? [] : [['Centro', 612400, .318, 72, 14.2], ['Jardins', 548900, .304, 78, 12.8], ['Orla', 401200, .336, 65, 18.9]];
    return `${UI.head({
      eyebrow: `${ic('shield')} Segurança, controle e escala`,
      title: 'Governança <em>desde o dia 1</em>',
      sub: 'Permissões por função e unidade, auditoria imutável com antes/depois, integrações monitoradas e operação offline para funções críticas.',
      actions: `<button class="btn" data-action="offlineTest">${ic('wifi')} Testar contingência offline</button>`,
    })}
    <div class="grid">
      <div class="c-12 glass card" style="order:1"><div class="card-h"><h3>${ic('lock')} Permissões por cargo</h3></div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Capacidade</th>${Object.values(ROLES).map(r => `<th style="text-align:center">${esc(r.name)}</th>`).join('')}</tr></thead><tbody>
          ${caps.map(([l, c]) => `<tr><td>${l}</td>${Object.keys(ROLES).map(r => `<td style="text-align:center">${has(r, c) ? `<span class="pos">${ic('check').replace('class="ic', 'style="width:16px;height:16px;margin:auto" class="ic')}</span>` : '<span class="muted">—</span>'}</td>`).join('')}</tr>`).join('')}
        </tbody></table></div></div>
      <div class="c-6 glass card" style="order:2"><div class="card-h"><h3>${ic('link')} Integrações</h3><span class="tag pos">${INTEGRATIONS.filter(i => i.status === 'ok').length}/${INTEGRATIONS.length} saudáveis</span></div>
        <div class="list">${INTEGRATIONS.map(i => `<div class="li"><span class="tag ${i.status === 'ok' ? 'pos' : i.status === 'warn' ? 'warn' : 'neg'}"><span class="dotc"></span></span><div class="li-main"><div class="li-t">${i.name}</div><div class="li-s">${i.note || 'Sincronizado'} · ${i.last}</div></div></div>`).join('')}</div></div>
      <div class="c-12 glass card" style="order:5"><div class="card-h"><h3>${ic('history')} Trilha de auditoria</h3><span class="sub">imutável · autoria, horário, motivo, antes e depois</span></div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Hora</th><th>Quem</th><th>Ação</th><th>Objeto</th><th>Motivo</th><th>Antes</th><th>Depois</th><th>Aprovado por</th></tr></thead><tbody>
          ${AUDIT.map(a => `<tr><td class="mono">${a.t}</td><td>${a.who}</td><td style="font-weight:500">${a.what}</td><td>${a.obj}</td><td class="muted">${a.why}</td><td class="muted num">${a.before}</td><td class="num">${a.after}</td><td class="muted">${a.ok}</td></tr>`).join('')}
        </tbody></table></div></div>
      <div class="c-12 glass card" style="order:4"><div class="card-h"><h3>${ic('layers')} Benchmark entre unidades</h3><span class="sub">métricas normalizadas · mês</span></div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Unidade</th><th class="r">Faturamento</th><th class="r">CMV</th><th class="r">NPS</th><th class="r">Tempo médio cozinha</th></tr></thead><tbody>
          ${units.map(([n, r, c, nps, t]) => `<tr><td style="font-weight:500">${n}${n === CONFIG.unit ? ' <span class="tag">atual</span>' : ''}</td><td class="r num">${fmt.k(r)}</td><td class="r num ${c > .32 ? 'warn' : 'pos'}">${fmt.pct(c)}</td><td class="r num">${nps}</td><td class="r num ${t > 16 ? 'neg' : ''}">${fmt.n(t, 1)} min</td></tr>`).join('')}
        </tbody></table></div>
        <p class="muted" style="font-size:12px;margin:10px 0 0">${units.length ? 'Prática replicável: Jardins tem o menor CMV com porcionamento por balança em todas as praças.' : 'Aparece quando a empresa tiver mais de uma unidade.'}</p></div>
      <div class="c-6 glass card" style="order:3"><div class="card-h"><h3>${ic('shield')} Segurança e LGPD</h3></div>
        <div class="list" style="font-size:13px">
          ${[['Autenticação forte (2FA) para gestores', true], ['Criptografia em trânsito e em repouso', true], ['Backup testado · último restore: 02/11', true], ['Modo offline com fila local criptografada', true], ['Política de retenção e minimização de dados', true], ['Revisão de acessos trimestral', false]].map(([l, ok]) => `<div class="li"><span class="li-ic ${ok ? 'pos' : 'warn'}">${ic(ok ? 'check' : 'clock')}</span><div class="li-main">${l}</div></div>`).join('')}
        </div></div>
    </div>`;
  },
});
App.actions.offlineTest = () => {
  App.toast('Conexão perdida (simulação)', 'PDV e KDS seguem operando · pedidos em fila local criptografada', 'warn', 'wifi');
  setTimeout(() => App.toast('Conexão restabelecida', '3 pedidos sincronizados sem duplicidade (idempotência verificada)', 'pos', 'refresh'), 2600);
};

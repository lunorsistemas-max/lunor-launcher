/* =========================================================================
   Módulos adicionais para gestão completa pelo celular:
   Delivery · Caixa · Reservas · Avaliações · Segurança alimentar ·
   Manutenção · Chat da equipe · Metas e gorjetas · Configurações
   ========================================================================= */

const DELIVERY = [
  { id: 'd1', code: '#2151', customer: 'Ana P.', channel: 'Próprio', items: 3, total: 148.9, stage: 'preparo', placed: 17, zone: 'Centro', km: 2.1, driver: null, eta: 22 },
  { id: 'd2', code: '#2152', customer: 'Marcos L.', channel: 'Próprio', items: 2, total: 136.0, stage: 'preparo', placed: 4, zone: 'Vila Nova', km: 3.8, driver: null, eta: 34 },
  { id: 'd3', code: '#2149', customer: 'Clara M.', channel: 'Próprio', items: 4, total: 212.5, stage: 'pronto', placed: 24, zone: 'Jardins', km: 4.4, driver: null, eta: 12 },
  { id: 'd4', code: '#2147', customer: 'Tiago R.', channel: 'Próprio', items: 1, total: 62.0, stage: 'rota', placed: 31, zone: 'Centro', km: 1.6, driver: 'Wesley', eta: 6 },
  { id: 'd5', code: '#2146', customer: 'Luana S.', channel: 'Próprio', items: 2, total: 98.0, stage: 'rota', placed: 38, zone: 'Orla', km: 5.2, driver: 'Kauã', eta: 9 },
  { id: 'd6', code: '#2153', customer: 'Pedro H.', channel: 'Retirada', items: 2, total: 104.0, stage: 'recebido', placed: 1, zone: 'Balcão', km: 0, driver: null, eta: 18 },
  { id: 'd7', code: '#2144', customer: 'Joana F.', channel: 'Próprio', items: 3, total: 171.0, stage: 'entregue', placed: 52, zone: 'Jardins', km: 3.9, driver: 'Wesley', eta: 0 },
];
const DRIVERS = [
  { name: 'Wesley', status: 'em rota', today: 9, rating: 4.9, avatar: 'WD' },
  { name: 'Kauã', status: 'em rota', today: 7, rating: 4.7, avatar: 'KA' },
  { name: 'Rita', status: 'disponível', today: 6, rating: 4.8, avatar: 'RT' },
];
const STORES = [{ name: 'Delivery próprio (site/WhatsApp)', on: true }, { name: 'Retirada no balcão', on: true }];

const CASH = { open: true, opener: 'Sérgio Batista', openedAt: '18:05', fund: 300, moves: [
  { t: '18:05', type: 'Abertura', v: 300, who: 'Sérgio' }, { t: '19:40', type: 'Sangria', v: -800, who: 'Sérgio', why: 'Excesso de dinheiro na gaveta' }, { t: '20:12', type: 'Suprimento', v: 100, who: 'Marina', why: 'Troco em moedas' },
], sales: { dinheiro: 1840, credito: 12480.5, debito: 6210.2, pix: 9880, voucher: 640 } };

const REVIEWS = [
  { id: 'rv1', src: 'Google', stars: 5, who: 'Mariana T.', when: 'há 2 h', text: 'Paella maravilhosa e atendimento impecável do Lucas. Voltaremos!', replied: false },
  { id: 'rv2', src: 'Google', stars: 2, who: 'Gustavo R.', when: 'há 2 dias', text: 'Pedido chegou 40 minutos atrasado e frio.', replied: false },
  { id: 'rv3', src: 'TripAdvisor', stars: 4, who: 'John K.', when: 'ontem', text: 'Great octopus, a bit noisy on Saturday night.', replied: true },
  { id: 'rv4', src: 'Google', stars: 5, who: 'Felipe A.', when: 'há 3 dias', text: 'Melhor risoto da cidade. Ambiente lindo.', replied: true },
  { id: 'rv5', src: 'NPS pós-visita', stars: 3, who: 'Cliente anônimo', when: 'hoje', text: 'Comida ótima, mas demorou para trazer a conta.', replied: false },
];

const TEMPS = [
  { id: 'eq1', name: 'Câmara fria', target: '≤ 4°C', max: 4, min: -1, last: 3.2, at: '20:00', hist: [3.1, 3.4, 3.0, 3.6, 3.2, 3.5, 3.2] },
  { id: 'eq2', name: 'Freezer de pescados', target: '≤ −18°C', max: -18, min: -30, last: -19.5, at: '20:00', hist: [-20, -19.4, -19.8, -18.6, -19.1, -19.9, -19.5] },
  { id: 'eq3', name: 'Geladeira do bar', target: '≤ 5°C', max: 5, min: 0, last: 6.1, at: '19:30', hist: [4.2, 4.5, 4.8, 5.2, 5.6, 5.9, 6.1] },
  { id: 'eq4', name: 'Balcão de saladas', target: '≤ 5°C', max: 5, min: 0, last: 4.4, at: '20:00', hist: [4, 4.3, 4.1, 4.6, 4.2, 4.5, 4.4] },
  { id: 'eq5', name: 'Banho-maria (molhos)', target: '≥ 60°C', max: 95, min: 60, last: 68, at: '20:00', hist: [66, 69, 70, 67, 65, 68, 68] },
];
const LABELS = [];

const EQUIPMENT = [
  { id: 'm1', name: 'Forno combinado', status: 'ok', next: 'Preventiva em 12 dias', last: 'Out/26' },
  { id: 'm2', name: 'Coifa e exaustão', status: 'ok', next: 'Limpeza de dutos em 20 dias', last: 'Ago/26' },
  { id: 'm3', name: 'Geladeira do bar', status: 'alerta', next: 'Temperatura subindo — verificar vedação', last: 'Mai/26' },
  { id: 'm4', name: 'Máquina de lavar louça', status: 'ok', next: 'Troca de filtro em 5 dias', last: 'Set/26' },
  { id: 'm5', name: 'Balança da cozinha', status: 'parado', next: 'Desconectada há 2 dias', last: '—' },
  { id: 'm6', name: 'Ar-condicionado salão', status: 'ok', next: 'Higienização em 34 dias', last: 'Jul/26' },
];
const TICKETS = [
  { id: 'k1', title: 'Balança da cozinha não conecta ao sistema', eq: 'Balança da cozinha', prio: 'high', status: 'aberto', who: 'Paulo Andrade', when: 'há 2 dias', vendor: 'Assistência Balanças Sul' },
  { id: 'k2', title: 'Borracha da porta da geladeira do bar', eq: 'Geladeira do bar', prio: 'med', status: 'aguardando peça', who: 'Bruno Ferraz', when: 'ontem', vendor: 'RefriTec' },
];

const CHAT = {
  geral: [{ who: 'Marina Rocha', av: 'MR', t: '16:10', text: 'Quinta é a Noite Temática! Briefing às 17h30 com todos 🙌' }, { who: 'Lucas Costa', av: 'LC', t: '16:22', text: 'Fechado. Alguém troca o sábado comigo?' }, { who: 'Bianca Souza', av: 'BS', t: '16:25', text: 'Eu troco, Lucas. Te mando pelo app de escala.' }],
  cozinha: [{ who: 'Paulo Andrade', av: 'PA', t: '18:40', text: 'Arroz negro pausado até sexta. Sem tinta de lula.' }, { who: 'Camila Freitas', av: 'CF', t: '19:02', text: 'Mise en place de croquetas pronta: 120 un.' }],
  salao: [{ who: 'Júlia Prado', av: 'JP', t: '19:50', text: 'Grupo Atlas confirmou chegada 21h. Sala privativa montada.' }],
  gestao: [{ who: 'Ana Teixeira', av: 'AT', t: '15:00', text: 'Repasse do crédito veio com tarifa de antecipação não prevista. Já abri contestação.' }],
};

const GOALS = [
  { name: 'Vendas do mês', cur: 412800, goal: 620000, unit: 'R$' },
  { name: 'NPS', cur: 72, goal: 75, unit: '' },
  { name: 'Tempo médio de cozinha', cur: 14.2, goal: 14, unit: 'min', invert: true },
  { name: 'Desperdício (% do CMV)', cur: 4.7, goal: 3.5, unit: '%', invert: true },
];
const TIPS = { pool: 18420, period: 'Novembro (até hoje)', rule: 'Taxa de serviço dividida por pontos de função × horas trabalhadas', people: [
  ['Lucas Costa', 'Garçom', 10, 148], ['Bianca Souza', 'Garçonete', 10, 142], ['Rafael Nunes', 'Garçom', 10, 96], ['Júlia Prado', 'Hostess', 7, 150], ['Bruno Ferraz', 'Bartender', 8, 156], ['Sérgio Batista', 'Caixa', 6, 150], ['Paulo Andrade', 'Chefe', 8, 160], ['Camila Freitas', 'Cozinheira', 6, 152], ['Diego Martins', 'Cozinheiro', 6, 158], ['Renata Alves', 'Confeiteira', 6, 140], ['Thiago Lima', 'Auxiliar', 4, 120],
] };

const REQUESTS = [
  { id: 'rq1', who: 'Lucas Costa', type: 'Troca de turno', detail: 'Sáb 15/11 jantar ↔ Bianca (Dom 16/11)', status: 'pendente' },
  { id: 'rq2', who: 'Camila Freitas', type: 'Folga', detail: 'Qua 19/11 — consulta médica', status: 'pendente' },
  { id: 'rq3', who: 'Renata Alves', type: 'Férias', detail: '05/01 a 19/01/2027', status: 'pendente' },
];
const PUNCH = STAFF.filter(s => s.present).slice(0, 9).map((s, i) => ({ name: s.name, in: ['16:52', '16:58', '17:01', '16:47', '17:12', '16:40', '16:55', '17:03', '16:59'][i], late: i === 4 }));

/* ---------------- DELIVERY ---------------- */
const STAGES = [['recebido', 'Recebido'], ['preparo', 'Em preparo'], ['pronto', 'Pronto p/ sair'], ['rota', 'Em rota'], ['entregue', 'Entregue']];
App.register({
  id: 'delivery', title: 'Delivery', icon: 'bike', live: true, desc: 'Pedidos por etapa, entregadores, lojas e taxas',
  badge: () => DELIVERY.filter(d => d.stage === 'pronto').length,
  render() {
    const act = DELIVERY.filter(d => d.stage !== 'entregue');
    const late = act.filter(d => d.placed > 35).length;
    return `${UI.head({
      eyebrow: `${ic('bike')} ${act.length} pedidos ativos · ${DRIVERS.filter(d => d.status === 'disponível').length} entregador(es) livre(s)`,
      title: 'Delivery <em>sob controle</em>',
      sub: 'Delivery próprio e retirada numa fila só — com margem por canal e previsão de entrega para o cliente.',
      actions: `<button class="btn" data-action="storesSheet">${ic('sliders')} Lojas e raio</button><button class="btn primary" data-go="pdv">${ic('plus')} Pedido por telefone</button>`,
    })}
    <div class="grid" style="margin-bottom:14px">
      <div class="c-3">${UI.kpi({ label: 'Tempo médio de entrega', icon: 'clock', value: '34', unit: 'min', foot: 'meta 40 min', spark: [38, 36, 37, 35, 33, 34], color: 'var(--pos)' })}</div>
      <div class="c-3">${UI.kpi({ label: 'Pedidos hoje', icon: 'bag', value: '58', foot: 'próprio 50 · retirada 8' })}</div>
      <div class="c-3">${UI.kpi({ label: 'Atrasados', icon: 'alert', value: `<span class="${late ? 'neg' : ''}">${late}</span>`, foot: 'acima de 35 min desde o pedido' })}</div>
      <div class="c-3">${UI.kpi({ label: 'Margem média', icon: 'percent', value: '41%', foot: 'próprio 49% · retirada 52%' })}</div>
    </div>
    <div class="kanban">${STAGES.map(([st, name]) => { const list = DELIVERY.filter(d => d.stage === st); return `<div class="kb-col"><div class="kb-h"><b>${name}</b><span class="tag">${list.length}</span></div>
      ${list.map(d => `<div class="glass card tight kb-card">
        <div class="row between"><b>${d.code}</b><span class="tag ${d.channel === 'Retirada' ? '' : 'info'}">${d.channel}</span></div>
        <div style="font-size:13px;margin-top:4px">${d.customer} · ${d.items} itens · <b class="num">${fmt.brl(d.total)}</b></div>
        <div class="muted" style="font-size:12px;margin-top:2px">${d.zone}${d.km ? ` · ${fmt.n(d.km, 1)} km` : ''} · há ${d.placed} min${d.driver ? ` · ${d.driver}` : ''}</div>
        ${st !== 'entregue' ? `<button class="btn sm ${st === 'pronto' ? 'primary' : ''}" style="width:100%;margin-top:8px" data-action="dlvNext" data-id="${d.id}">${{ recebido: 'Aceitar e enviar à cozinha', preparo: 'Marcar pronto', pronto: d.channel === 'Retirada' ? 'Cliente retirou' : 'Despachar entregador', rota: 'Confirmar entrega' }[st]}</button>` : ''}
      </div>`).join('') || '<div class="muted" style="font-size:12px;padding:6px">—</div>'}</div>`; }).join('')}</div>
    <div class="grid" style="margin-top:14px">
      <div class="c-6 glass card"><div class="card-h"><h3>${ic('users')} Entregadores</h3></div>
        <div class="list">${DRIVERS.map(d => `<div class="li"><span class="avatar" style="width:32px;height:32px;font-size:11px">${d.avatar}</span><div class="li-main"><div class="li-t">${d.name}</div><div class="li-s">${d.today} entregas hoje · ★ ${d.rating}</div></div><span class="tag ${d.status === 'disponível' ? 'pos' : 'info'}">${d.status}</span></div>`).join('')}</div></div>
      <div class="c-6 glass card"><div class="card-h"><h3>${ic('pin')} Entregas por região · hoje</h3></div>
        ${charts.hbars(window.__LUNOR_MARCA__ ? [] : [{ l: 'Centro', v: 19 }, { l: 'Jardins', v: 14 }, { l: 'Vila Nova', v: 9 }, { l: 'Orla', v: 7 }, { l: 'Balcão (retirada)', v: 8 }], { fmtv: v => v + ' ped.' })}</div>
    </div>`;
  },
});
Object.assign(App.actions, {
  dlvNext: (el, id) => { const d = DELIVERY.find(x => x.id === id); const order = STAGES.map(s => s[0]); let i = order.indexOf(d.stage) + 1;
    if (d.stage === 'pronto' && d.channel !== 'Retirada') { const free = DRIVERS.find(x => x.status === 'disponível'); if (!free) return App.toast('Nenhum entregador livre', 'Aguardando retorno de Wesley (~6 min)', 'warn', 'bike'); d.driver = free.name; free.status = 'em rota'; }
    if (d.stage === 'pronto' && d.channel === 'Retirada') i = 4;
    if (d.stage === 'rota') { const dr = DRIVERS.find(x => x.name === d.driver); if (dr) { dr.status = 'disponível'; dr.today++; } }
    d.stage = order[i]; feed('bike', `${d.code} → ${STAGES[i][1]}`); App.toast(`${d.code} · ${STAGES[i][1]}`, d.stage === 'rota' ? `Cliente avisado: chega em ~${Math.round(d.km * 4 + 6)} min` : 'Cliente notificado', 'pos', 'bike'); App.rerender(); App.dock(); },
  storesSheet: () => App.modal({ title: 'Lojas, raio e taxas', body: `<div class="list">${STORES.map((s, i) => `<div class="li"><div class="li-main"><div class="li-t">${s.name}</div><div class="li-s">${s.on ? 'Aberta · recebendo pedidos' : 'Pausada'}</div></div><button class="toggle ${s.on ? 'on' : ''}" data-action="storeToggle" data-id="${i}"></button></div>`).join('')}</div>
    <div class="field" style="margin-top:14px"><label>Raio de entrega: <b id="rLbl">6 km</b></label><input type="range" min="2" max="12" value="6" oninput="document.getElementById('rLbl').textContent=this.value+' km'"></div>
    <div class="row" style="margin-top:10px"><div class="field" style="flex:1"><label>Taxa até 3 km</label><input class="input" value="R$ 6,90"></div><div class="field" style="flex:1"><label>Acima de 3 km</label><input class="input" value="R$ 9,90"></div><div class="field" style="flex:1"><label>Pedido mínimo</label><input class="input" value="R$ 40,00"></div></div>
    <p class="muted" style="font-size:12px">Dica do sistema: no pico de sábado (20h–22h) reduzir o raio para 4 km evita 70% dos atrasos.</p>` }),
  storeToggle: (el, i) => { STORES[+i].on = !STORES[+i].on; el.classList.toggle('on'); App.toast(STORES[+i].on ? 'Loja reaberta' : 'Loja pausada', STORES[+i].name, STORES[+i].on ? 'pos' : 'warn', 'bike'); },
});

/* ---------------- CAIXA ---------------- */
App.register({
  id: 'caixa', title: 'Caixa', icon: 'cash', desc: 'Abertura, sangria, suprimento e fechamento',
  render() {
    const moves = CASH.moves.reduce((s, m) => s + (m.type === 'Abertura' ? 0 : m.v), 0);
    const drawer = CASH.fund + CASH.sales.dinheiro + moves;
    const total = Object.values(CASH.sales).reduce((a, b) => a + b, 0);
    const parts = [['Crédito', CASH.sales.credito, '#7aa8ff'], ['Pix', CASH.sales.pix, '#5fd8a6'], ['Débito', CASH.sales.debito, '#b59bff'], ['Dinheiro', CASH.sales.dinheiro, '#ff9fc0'], ['Voucher', CASH.sales.voucher, '#ffc069']].map(([name, v, color]) => ({ name, v, color }));
    return `${UI.head({
      eyebrow: `${ic('cash')} Caixa 01 · ${CASH.open ? `aberto às ${CASH.openedAt} por ${CASH.opener}` : 'fechado'}`,
      title: CASH.open ? 'Caixa <em>aberto</em>' : 'Caixa <em>fechado</em>',
      sub: 'Toda movimentação exige motivo e fica na auditoria. Diferenças acima de R$ 20 no fechamento pedem justificativa e aprovação.',
      actions: CASH.open ? `<button class="btn" data-action="cashMove" data-id="Sangria">${ic('up')} Sangria</button><button class="btn" data-action="cashMove" data-id="Suprimento">${ic('down')} Suprimento</button><button class="btn primary" data-action="cashClose">${ic('lock')} Fechar caixa</button>` : `<button class="btn primary" data-action="cashOpen">${ic('cash')} Abrir caixa</button>`,
    })}
    <div class="grid">
      <div class="c-4">${UI.kpi({ label: 'Vendido no turno', icon: 'receipt', value: fmt.k(total).replace('R$ ', ''), unit: 'R$', foot: `${TODAY.orders} pedidos` })}</div>
      <div class="c-4">${UI.kpi({ label: 'Dinheiro na gaveta (esperado)', icon: 'cash', value: fmt.brl(drawer).replace('R$ ', ''), unit: 'R$', foot: `fundo ${fmt.brl0(CASH.fund)} + vendas ${fmt.brl0(CASH.sales.dinheiro)} ${moves < 0 ? '−' : '+'} mov. ${fmt.brl0(Math.abs(moves))}` })}</div>
      <div class="c-4">${UI.kpi({ label: 'Taxa de serviço do turno', icon: 'users', value: fmt.brl0(total * .09).replace('R$ ', ''), unit: 'R$', foot: 'vai para o rateio de gorjetas' })}</div>
      <div class="c-6 glass card"><div class="card-h"><h3>${ic('card')} Vendas por forma de pagamento</h3></div>${charts.donutCard(parts, { size: 140, center: fmt.k(total).replace('R$ ', ''), sub: 'no turno' })}</div>
      <div class="c-6 glass card"><div class="card-h"><h3>${ic('history')} Movimentações</h3></div>
        <div class="list">${CASH.moves.slice().reverse().map(m => `<div class="li"><span class="li-ic ${m.v < 0 ? 'warn' : 'pos'}">${ic(m.v < 0 ? 'up' : 'down')}</span><div class="li-main"><div class="li-t">${m.type}</div><div class="li-s">${m.t} · ${m.who}${m.why ? ' · ' + m.why : ''}</div></div><b class="num ${m.v < 0 ? 'neg' : ''}">${fmt.brl(m.v)}</b></div>`).join('')}</div></div>
    </div>`;
  },
});
Object.assign(App.actions, {
  cashMove: (el, type) => App.modal({ title: type, size: 'narrow', body: `<div class="stack"><div class="field"><label>Valor (R$)</label><input class="input" id="cmV" type="number" step="0.01" style="height:52px;font-size:22px"></div><div class="field"><label>Motivo (obrigatório)</label><input class="input" id="cmW" placeholder="${type === 'Sangria' ? 'Ex.: excesso de dinheiro na gaveta' : 'Ex.: troco em moedas'}"></div></div>`,
    foot: `<button class="btn primary" id="cmOk">Registrar ${type.toLowerCase()}</button>`,
    onMount: m => { $('#cmV', m).focus(); $('#cmOk', m).onclick = () => { const v = +$('#cmV', m).value, w = $('#cmW', m).value.trim(); if (!v || !w) return App.toast('Valor e motivo são obrigatórios', '', 'warn', 'alert'); CASH.moves.push({ t: fmt.time(new Date()), type, v: type === 'Sangria' ? -v : v, who: App.user().name.split(' ')[0], why: w }); AUDIT.unshift({ t: fmt.time(new Date()), who: App.user().name, what: type, obj: 'Caixa 01', why: w, before: '—', after: fmt.brl(v), ok: '—' }); App.closeOverlay(); App.toast(`${type} registrada`, `${fmt.brl(v)} · comprovante impresso`, 'pos', 'cash'); App.rerender(); }; } }),
  cashOpen: () => { CASH.open = true; CASH.opener = App.user().name; CASH.openedAt = fmt.time(new Date()); CASH.moves = [{ t: CASH.openedAt, type: 'Abertura', v: CASH.fund, who: App.user().name.split(' ')[0] }]; App.toast('Caixa aberto', `Fundo de troco ${fmt.brl(CASH.fund)}`, 'pos', 'cash'); App.rerender(); },
  cashClose: () => { const moves = CASH.moves.reduce((s, m) => s + (m.type === 'Abertura' ? 0 : m.v), 0); const exp = CASH.fund + CASH.sales.dinheiro + moves;
    App.modal({ title: 'Fechamento de caixa', body: `
    <div class="table-wrap"><table class="table"><thead><tr><th>Forma</th><th class="r">Sistema</th><th class="r">Contado</th><th class="r">Diferença</th></tr></thead><tbody>
      <tr><td>Dinheiro</td><td class="r num">${fmt.brl(exp)}</td><td class="r"><input class="input" id="ccCash" style="width:110px;height:30px;text-align:right" value="${(exp - 42.3).toFixed(2)}"></td><td class="r num" id="ccDiff"></td></tr>
      ${[['Crédito', CASH.sales.credito], ['Débito', CASH.sales.debito], ['Pix', CASH.sales.pix], ['Voucher', CASH.sales.voucher]].map(([n, v]) => `<tr><td>${n}</td><td class="r num">${fmt.brl(v)}</td><td class="r num">${fmt.brl(v)}</td><td class="r num pos">OK</td></tr>`).join('')}
    </tbody></table></div>
    <div class="field" style="margin-top:14px" id="ccWhyF"><label>Justificativa (obrigatória para diferença acima de R$ 20)</label><textarea class="input" id="ccWhy" rows="2" placeholder="Ex.: troco errado na mesa 7"></textarea></div>`,
    foot: `<button class="btn ghost" data-action="close">Cancelar</button><button class="btn primary" id="ccOk">Fechar caixa</button>`,
    onMount: m => { const upd = () => { const d = +$('#ccCash', m).value - exp; $('#ccDiff', m).innerHTML = `<span class="${Math.abs(d) > 20 ? 'neg' : 'pos'}">${fmt.brl(d)}</span>`; $('#ccWhyF', m).style.display = Math.abs(d) > 20 ? '' : 'none'; return d; }; $('#ccCash', m).oninput = upd; upd();
      $('#ccOk', m).onclick = () => { const d = upd(); if (Math.abs(d) > 20 && !$('#ccWhy', m).value.trim()) { App.toast('Justificativa obrigatória', 'Diferença acima de R$ 20 precisa de motivo', 'warn', 'alert'); return; } CASH.open = false; App.closeOverlay(); AUDIT.unshift({ t: fmt.time(new Date()), who: App.user().name, what: 'Fechamento de caixa', obj: 'Caixa 01', why: $('#ccWhy', m).value || '—', before: fmt.brl(exp), after: fmt.brl(exp + d), ok: Math.abs(d) > 20 ? 'Pendente (gerente)' : '—' }); App.toast('Caixa fechado', Math.abs(d) > 20 ? 'Diferença enviada para aprovação da gerência' : 'Sem divergências', Math.abs(d) > 20 ? 'warn' : 'pos', 'cash'); App.rerender(); }; } }); },
});

/* ---------------- RESERVAS ---------------- */
App.register({
  id: 'reservas', title: 'Reservas', icon: 'calendar', desc: 'Agenda, confirmações, sinal e histórico de faltas',
  render() {
    const slots = ['19:00', '19:30', '20:00', '20:30', '21:00', '21:15', '21:30', '22:00'];
    const covers = RESERVATIONS.reduce((s, r) => s + r.size, 0);
    return `${UI.head({
      eyebrow: `${ic('calendar')} Hoje · ${RESERVATIONS.length} reservas · ${covers} pessoas`,
      title: 'Agenda de <em>reservas</em>',
      sub: 'Confirmação automática por mensagem, sinal para grupos e eventos, e alerta para quem costuma faltar.',
      actions: `<button class="btn" data-action="addWait">${ic('clock')} Fila de espera</button><button class="btn primary" data-action="newRes">${ic('plus')} Nova reserva</button>`,
    })}
    <div class="grid">
      <div class="c-3">${UI.kpi({ label: 'Pessoas reservadas', icon: 'users', value: covers, foot: (() => { const cap = window.__LUNOR_MARCA__ ? TABLES.reduce((s, t) => s + (+t.seats || 0), 0) : 128; return cap ? `capacidade ${cap} · ${fmt.pct(covers / cap, 0)}` : 'cadastre as mesas para ver a capacidade'; })() })}</div>
      <div class="c-3">${UI.kpi({ label: 'Confirmadas', icon: 'check', value: RESERVATIONS.filter(r => r.status !== 'pendente').length + '/' + RESERVATIONS.length, foot: 'confirmação 3h antes' })}</div>
      <div class="c-3">${UI.kpi({ label: 'No-show (30 dias)', icon: 'alert', value: window.__LUNOR_MARCA__ ? '—' : '6%', foot: window.__LUNOR_MARCA__ ? 'sem histórico ainda' : 'setor: 10–15%', spark: window.__LUNOR_MARCA__ ? null : [11, 9, 8, 8, 7, 6], color: 'var(--pos)' })}</div>
      <div class="c-3">${UI.kpi({ label: 'Sinais recebidos', icon: 'pix', value: window.__LUNOR_MARCA__ ? '0' : fmt.brl0(1500).replace('R$ ', ''), unit: 'R$', foot: 'grupos acima de 8 pessoas' })}</div>
      <div class="c-8 glass card"><div class="card-h"><h3>${ic('clock')} Linha do tempo de hoje</h3></div>
        <div class="tl">${slots.map(s => { const rs = RESERVATIONS.filter(r => r.time === s); return `<div class="tl-row"><span class="mono tl-t">${s}</span><div class="tl-items">${rs.map(r => `<div class="tl-it ${r.status === 'pendente' ? 'warn' : r.status === 'sentado' ? 'pos' : ''}"><b>${esc(r.name)}</b> <span class="muted">· ${r.size}p${r.tier ? ' · ' + r.tier : ''}</span>${r.note ? `<small>${esc(r.note)}</small>` : ''}
          <span class="row" style="gap:4px;margin-top:6px">${r.status === 'pendente' ? `<button class="btn sm" data-action="resConfirm" data-id="${r.id}">Confirmar</button>` : ''}${r.status !== 'sentado' ? `<button class="btn sm primary" data-action="resSeat" data-id="${r.id}">Sentar</button><button class="btn sm ghost" data-action="resNoShow" data-id="${r.id}">Não veio</button>` : '<span class="tag pos">Na mesa</span>'}</span></div>`).join('') || '<span class="muted" style="font-size:12px">livre</span>'}</div></div>`; }).join('')}</div></div>
      <div class="c-4 stack">
        <div class="glass card"><div class="card-h"><h3>${ic('calendar')} Próximos dias</h3></div>
          ${charts.bars({ h: 160, items: WEEK_FORECAST.map(d => ({ l: d.d, v: Math.round(d.covers * .38) })), color: 'var(--violet)', name: 'Pessoas reservadas', yfmt: v => fmt.n(v, 0) })}</div>
        <div class="glass card"><div class="card-h"><h3>${ic('sliders')} Regras de reserva</h3></div>
          <div class="list" style="font-size:13px"><div class="li"><div class="li-main">Sinal para grupos acima de 8 pessoas</div><span class="tag pos">ativo</span></div><div class="li"><div class="li-main">Tolerância de atraso</div><span class="tag">15 min</span></div><div class="li"><div class="li-main">Mesas reservadas no pico</div><span class="tag">até 60%</span></div><div class="li"><div class="li-main">Confirmação por WhatsApp</div><span class="tag pos">3h antes</span></div></div></div>
      </div>
    </div>`;
  },
});
Object.assign(App.actions, {
  newRes: () => App.modal({ title: 'Nova reserva', size: 'narrow', body: `<div class="stack">
      <div class="field"><label>Nome</label><input class="input" id="nrN"></div>
      <div class="row"><div class="field" style="flex:1"><label>Horário</label><select class="select" id="nrT">${['19:00', '19:30', '20:00', '20:30', '21:00', '21:30', '22:00'].map(t => `<option>${t}</option>`).join('')}</select></div><div class="field" style="flex:1"><label>Pessoas</label><input class="input" id="nrS" type="number" value="2" min="1"></div></div>
      <div class="field"><label>Observação</label><input class="input" id="nrO" placeholder="Aniversário, restrição alimentar, cadeirão…"></div>
      <p class="muted" style="font-size:12px;margin:0">O cliente recebe confirmação automática. Telefone guardado com consentimento (LGPD).</p></div>`,
    foot: `<button class="btn primary" id="nrOk">Reservar</button>`,
    onMount: m => { $('#nrN', m).focus(); $('#nrOk', m).onclick = () => { const r = { id: 'r' + Date.now(), time: $('#nrT', m).value, name: $('#nrN', m).value || 'Cliente', size: +$('#nrS', m).value || 2, status: 'pendente', tier: null, note: $('#nrO', m).value }; RESERVATIONS.push(r); RESERVATIONS.sort((a, b) => a.time.localeCompare(b.time)); App.closeOverlay(); App.toast('Reserva criada', `${r.name} · ${r.time} · ${r.size} pessoas`, 'pos', 'calendar'); if (App.current === 'reservas' || App.current === 'salao') App.rerender(); }; } }),
  resConfirm: (el, id) => { RESERVATIONS.find(r => r.id === id).status = 'confirmada'; App.toast('Reserva confirmada', 'Mensagem enviada ao cliente', 'pos', 'check'); App.rerender(); },
  resSeat: (el, id) => { const r = RESERVATIONS.find(x => x.id === id); const t = TABLES.find(t => (t.status === 'livre' || t.status === 'reservada') && t.seats >= r.size); if (t) Object.assign(t, { status: 'ocupada', guests: r.size, minutes: 0, total: 0, lastService: 0 }); r.status = 'sentado'; App.toast(`${r.name} sentou`, t ? `Mesa ${t.num}` : 'Escolha a mesa no salão', 'pos', 'table'); App.rerender(); },
  resNoShow: (el, id) => { const i = RESERVATIONS.findIndex(x => x.id === id); const r = RESERVATIONS[i]; RESERVATIONS.splice(i, 1); App.toast('No-show registrado', `${r.name} · histórico do cliente atualizado`, 'warn', 'alert'); App.rerender(); },
});

/* ---------------- AVALIAÇÕES ---------------- */
App.register({
  id: 'avaliacoes', title: 'Avaliações', icon: 'star', desc: 'Google, TripAdvisor e NPS num lugar',
  badge: () => REVIEWS.filter(r => !r.replied && r.stars <= 3).length,
  render() {
    const avg = REVIEWS.reduce((s, r) => s + r.stars, 0) / REVIEWS.length;
    const dist = [5, 4, 3, 2, 1].map(s => ({ l: s + ' ★', v: window.__LUNOR_MARCA__ ? REVIEWS.filter(r => r.stars === s).length : { 5: 214, 4: 88, 3: 31, 2: 12, 1: 9 }[s], color: s >= 4 ? 'var(--pos)' : s === 3 ? 'var(--warn)' : 'var(--neg)' }));
    return `${UI.head({
      eyebrow: `${ic('star')} ${REVIEWS.filter(r => !r.replied).length} sem resposta · ${REVIEWS.filter(r => r.stars <= 2).length} negativa(s)`,
      title: 'O que dizem <em>de nós</em>',
      sub: 'Avaliação negativa abre ocorrência com responsável. Respostas sugeridas no tom da casa — você revisa antes de publicar.',
    })}
    <div class="grid">
      <div class="c-3">${UI.kpi({ label: 'Nota média (90d)', icon: 'star', value: window.__LUNOR_MARCA__ ? (REVIEWS.length ? fmt.n(avg, 1) : '—') : fmt.n(4.5, 1), foot: window.__LUNOR_MARCA__ ? `${REVIEWS.length} avaliação(ões)` : '354 avaliações', spark: window.__LUNOR_MARCA__ ? null : [4.3, 4.3, 4.4, 4.4, 4.5, 4.5], color: 'var(--warn)' })}</div>
      <div class="c-3">${UI.kpi({ label: 'NPS', icon: 'heart', value: TODAY.nps, foot: window.__LUNOR_MARCA__ ? 'sem pesquisas respondidas' : 'promotores 78% · detratores 6%', spark: window.__LUNOR_MARCA__ ? null : TODAY.spark.nps, color: 'var(--violet)' })}</div>
      <div class="c-3">${UI.kpi({ label: 'Tempo médio de resposta', icon: 'clock', value: window.__LUNOR_MARCA__ ? '—' : '6', unit: window.__LUNOR_MARCA__ ? '' : 'h', foot: 'meta: 24 h' })}</div>
      <div class="c-3">${UI.kpi({ label: 'Menções mais citadas', icon: 'msg', value: '<span style="font-size:22px">' + (window.__LUNOR_MARCA__ ? '—' : 'Paella · polvo') + '</span>', foot: window.__LUNOR_MARCA__ ? 'sem avaliações ainda' : 'negativo: “demora na conta”' })}</div>
      <div class="c-8 stack">${REVIEWS.map(r => `<div class="glass card"><div class="row between"><div class="row"><span class="avatar" style="width:34px;height:34px;font-size:11px">${r.who.split(' ').map(x => x[0]).join('').slice(0, 2)}</span><div><b>${r.who}</b><div class="muted" style="font-size:12px">${r.src} · ${r.when}</div></div></div><span class="stars">${'★'.repeat(r.stars)}<span class="muted">${'★'.repeat(5 - r.stars)}</span></span></div>
        <p style="margin:12px 0 0;font-size:14px">${esc(r.text)}</p>
        <div class="row between" style="margin-top:12px">${r.stars <= 2 ? '<span class="tag neg">Ocorrência aberta</span>' : '<span></span>'}${r.replied ? '<span class="tag pos">Respondida</span>' : `<button class="btn sm primary" data-action="replyReview" data-id="${r.id}">${ic('sparkles')} Responder</button>`}</div></div>`).join('')}</div>
      <div class="c-4 glass card"><div class="card-h"><h3>${ic('layers')} Distribuição de notas</h3></div>${charts.hbars(dist, { fmtv: v => v })}</div>
    </div>`;
  },
});
App.actions.replyReview = (el, id) => { const r = REVIEWS.find(x => x.id === id);
  const draft = r.stars >= 4 ? `Olá, ${r.who.split(' ')[0]}! Que alegria ler isso. Obrigado pela visita — vamos passar o elogio para a equipe. Esperamos você de volta em breve!` : `Olá, ${r.who.split(' ')[0]}. Sentimos muito pela experiência — não é o padrão da casa. Já conversamos com a equipe sobre o ocorrido e gostaríamos de te receber novamente por nossa conta. Podemos falar pelo WhatsApp?`;
  App.modal({ title: 'Responder avaliação', body: `<p class="dim" style="margin-top:0">“${esc(r.text)}”</p><div class="field"><label>Resposta sugerida (edite à vontade)</label><textarea class="input" id="rvT" rows="5">${draft}</textarea></div>`,
    foot: `<button class="btn ghost" data-action="close">Cancelar</button><button class="btn primary" id="rvOk">Publicar resposta</button>`,
    onMount: m => $('#rvOk', m).onclick = () => { r.replied = true; App.closeOverlay(); App.toast('Resposta publicada', r.src, 'pos', 'msg'); App.rerender(); App.dock(); } }); };

/* ---------------- SEGURANÇA ALIMENTAR ---------------- */
App.register({
  id: 'qualidade', title: 'Segurança alimentar', icon: 'thermo', desc: 'Temperaturas, etiquetas de validade e higienização',
  badge: () => TEMPS.filter(t => t.last > t.max || t.last < t.min).length,
  render() {
    const bad = TEMPS.filter(t => t.last > t.max || t.last < t.min);
    return `${UI.head({
      eyebrow: `${ic('thermo')} Boas práticas · APPCC · registros com hora e responsável`,
      title: 'Qualidade <em>e segurança</em>',
      sub: 'Registro de temperaturas, etiquetas de validade dos pré-preparos e checklists de higienização — tudo pelo celular, pronto para a vigilância sanitária.',
      actions: `<button class="btn" data-action="newLabel">${ic('file')} Gerar etiqueta</button><button class="btn primary" data-action="logTemp">${ic('thermo')} Registrar temperatura</button>`,
    })}
    <div class="grid">
      ${TEMPS.map(t => { const off = t.last > t.max || t.last < t.min; return `<div class="c-4 glass card">
        <div class="row between"><b>${t.name}</b>${off ? '<span class="tag neg">Fora do padrão</span>' : '<span class="tag pos">OK</span>'}</div>
        <div class="row between" style="align-items:flex-end;margin-top:8px"><span class="serif num ${off ? 'neg' : ''}" style="font-size:40px;line-height:1">${fmt.n(t.last, 1)}°</span><span class="muted" style="font-size:12px;text-align:right">alvo ${t.target}<br>às ${t.at}</span></div>
        <div style="margin-top:6px">${charts.spark(t.hist, { w: 260, h: 34, color: off ? 'var(--neg)' : 'var(--info)' }).replace('class="spark"', 'class="spark" style="width:100%;height:34px"')}</div>
      </div>`; }).join('')}
      <div class="c-4 glass card"><div class="card-h"><h3>${ic('alert')} Ações</h3></div>
        ${bad.length ? bad.map(t => `<div class="li"><span class="li-ic neg">${ic('thermo')}</span><div class="li-main" style="white-space:normal"><b>${t.name}</b> em ${t.last}° — transferir perecíveis e abrir chamado de manutenção.</div></div>`).join('') + `<button class="btn sm primary" style="margin-top:8px" data-go="manutencao">Abrir manutenção</button>` : '<p class="muted">Tudo dentro do padrão.</p>'}</div>
      <div class="c-6 glass card"><div class="card-h"><h3>${ic('file')} Etiquetas emitidas hoje</h3></div>
        <div class="list">${(LABELS.length || window.__LUNOR_MARCA__ ? LABELS : [{ item: 'Molho de tomate da casa', made: '10:20', exp: '3 dias', who: 'Camila' }, { item: 'Ragu de costela', made: '11:05', exp: '4 dias', who: 'Diego' }, { item: 'Massa de churros', made: '15:40', exp: '2 dias', who: 'Renata' }]).map(l => `<div class="li"><span class="li-ic info">${ic('file')}</span><div class="li-main"><div class="li-t">${l.item}</div><div class="li-s">manipulado ${l.made} · validade ${l.exp} · ${l.who}</div></div></div>`).join('')}</div></div>
      <div class="c-6 glass card"><div class="card-h"><h3>${ic('checkSq')} Higienização do dia</h3></div>
        ${[['Bancadas e tábuas (a cada 2h)', true], ['Câmara fria — organização PVPS', true], ['Coifas e filtros', false], ['Ralos e pisos da cozinha', false], ['Sanitização de hortifruti', true]].map(([t, d], i) => `<div class="check ${d ? 'on' : ''}" onclick="this.classList.toggle('on')"><span class="cb">${ic('check')}</span><span class="ck-t" style="font-size:13px">${t}</span></div>`).join('')}</div>
    </div>`;
  },
});
Object.assign(App.actions, {
  logTemp: () => App.modal({ title: 'Registrar temperatura', size: 'narrow', body: `<div class="stack"><div class="field"><label>Equipamento</label><select class="select" id="tpE">${TEMPS.map(t => `<option value="${t.id}">${t.name} (${t.target})</option>`).join('')}</select></div><div class="field"><label>Temperatura (°C)</label><input class="input" id="tpV" type="number" step="0.1" style="height:52px;font-size:22px"></div></div>`,
    foot: `<button class="btn primary" id="tpOk">Registrar</button>`,
    onMount: m => { $('#tpV', m).focus(); $('#tpOk', m).onclick = () => { const t = TEMPS.find(x => x.id === $('#tpE', m).value); const v = parseFloat($('#tpV', m).value); if (isNaN(v)) return; t.last = v; t.at = fmt.time(new Date()); t.hist.push(v); t.hist.shift(); App.closeOverlay(); const off = v > t.max || v < t.min; App.toast(off ? 'Fora do padrão!' : 'Temperatura registrada', `${t.name} · ${v}°C${off ? ' · gerente e manutenção avisados' : ''}`, off ? 'neg' : 'pos', 'thermo'); App.rerender(); App.dock(); }; } }),
  newLabel: () => App.modal({ title: 'Etiqueta de validade', size: 'narrow', body: `<div class="stack"><div class="field"><label>Produto manipulado</label><input class="input" id="lbI" placeholder="Ex.: Molho pesto"></div><div class="field"><label>Validade</label><select class="select" id="lbE"><option>1 dia</option><option>2 dias</option><option selected>3 dias</option><option>5 dias</option><option>30 dias (congelado)</option></select></div><p class="muted" style="font-size:12px;margin:0">A etiqueta sai na impressora térmica da cozinha com data, hora, validade, responsável e código.</p></div>`,
    foot: `<button class="btn primary" id="lbOk">Imprimir etiqueta</button>`,
    onMount: m => $('#lbOk', m).onclick = () => { LABELS.unshift({ item: $('#lbI', m).value || 'Pré-preparo', made: fmt.time(new Date()), exp: $('#lbE', m).value, who: App.user().name.split(' ')[0] }); App.closeOverlay(); App.toast('Etiqueta enviada à impressora', 'Validade controlada pelo sistema', 'pos', 'file'); if (App.current === 'qualidade') App.rerender(); } }),
});

/* ---------------- MANUTENÇÃO ---------------- */
App.register({
  id: 'manutencao', title: 'Manutenção', icon: 'refresh', desc: 'Equipamentos, preventivas e chamados',
  badge: () => TICKETS.filter(t => t.status !== 'resolvido').length,
  render() {
    return `${UI.head({
      eyebrow: `${ic('refresh')} ${EQUIPMENT.length} equipamentos · ${TICKETS.filter(t => t.status !== 'resolvido').length} chamado(s) aberto(s)`,
      title: 'Nada para <em>no meio do serviço</em>',
      sub: 'Preventivas programadas, chamados com foto e fornecedor, e alerta automático quando um sensor ou registro sai do padrão.',
      actions: `<button class="btn primary" data-action="newTicket">${ic('plus')} Abrir chamado</button>`,
    })}
    <div class="grid">
      <div class="c-7 glass card"><div class="card-h"><h3>${ic('layers')} Equipamentos</h3></div>
        <div class="list">${EQUIPMENT.map(e => `<div class="li"><span class="li-ic ${e.status === 'ok' ? 'pos' : e.status === 'alerta' ? 'warn' : 'neg'}">${ic(e.status === 'ok' ? 'check' : 'alert')}</span><div class="li-main"><div class="li-t">${e.name}</div><div class="li-s">${e.next} · última manutenção ${e.last}</div></div><span class="tag ${e.status === 'ok' ? 'pos' : e.status === 'alerta' ? 'warn' : 'neg'}">${e.status}</span></div>`).join('')}</div></div>
      <div class="c-5 stack">${TICKETS.map(t => `<div class="glass card"><div class="row between"><b>${t.title}</b>${UI.sevTag(t.prio)}</div><div class="muted" style="font-size:12.5px;margin-top:6px">${t.eq} · aberto por ${t.who} ${t.when}<br>Fornecedor: ${t.vendor}</div>
        <div class="row between" style="margin-top:10px"><span class="tag ${t.status === 'resolvido' ? 'pos' : 'info'}">${t.status}</span>${t.status !== 'resolvido' ? `<button class="btn sm" data-action="closeTicket" data-id="${t.id}">${ic('check')} Resolvido</button>` : ''}</div></div>`).join('')}</div>
    </div>`;
  },
});
Object.assign(App.actions, {
  newTicket: () => App.modal({ title: 'Abrir chamado', size: 'narrow', body: `<div class="stack"><div class="field"><label>Equipamento</label><select class="select" id="tkQ">${EQUIPMENT.map(e => `<option>${e.name}</option>`).join('')}<option>Outro</option></select></div><div class="field"><label>O que aconteceu?</label><textarea class="input" id="tkD" rows="3"></textarea></div><div class="field"><label>Urgência</label><select class="select" id="tkP"><option value="crit">Parou a operação</option><option value="high" selected>Alta</option><option value="med">Pode esperar</option></select></div><button class="btn" onclick="this.innerHTML='✓ foto anexada';this.classList.add('pos')">${ic('upload')} Anexar foto</button></div>`,
    foot: `<button class="btn primary" id="tkOk">Abrir chamado</button>`,
    onMount: m => $('#tkOk', m).onclick = () => { TICKETS.unshift({ id: 'k' + Date.now(), title: $('#tkD', m).value || 'Problema reportado', eq: $('#tkQ', m).value, prio: $('#tkP', m).value, status: 'aberto', who: App.user().name, when: 'agora', vendor: 'a definir' }); App.closeOverlay(); App.toast('Chamado aberto', 'Gerente notificado', 'pos', 'refresh'); if (App.current === 'manutencao') App.rerender(); App.dock(); } }),
  closeTicket: (el, id) => { const t = TICKETS.find(x => x.id === id); t.status = 'resolvido'; const e = EQUIPMENT.find(x => x.name === t.eq); if (e) { e.status = 'ok'; e.next = 'Normalizado hoje'; } App.toast('Chamado resolvido', t.title, 'pos'); App.rerender(); App.dock(); },
});

/* ---------------- CHAT DA EQUIPE ---------------- */
App.chatCh = 'geral';
App.register({
  id: 'chat', title: 'Mensagens', icon: 'msg', desc: 'Conversa da equipe por canal, sem WhatsApp pessoal',
  render() {
    const ch = App.chatCh; const me = App.user();
    const chans = [['geral', 'Geral'], ['cozinha', 'Cozinha'], ['salao', 'Salão'], ['gestao', 'Gestão']].filter(([id]) => id !== 'gestao' || ['dono', 'gerente', 'financeiro'].includes(App.state.role));
    return `${UI.head({ eyebrow: `${ic('msg')} Canais da equipe · histórico guardado na casa`, title: 'Mensagens <em>da equipe</em>', sub: 'Comunicação de trabalho separada do WhatsApp pessoal — e o histórico fica com o restaurante.' })}
    <div class="glass card chat" style="min-height:60vh">
      <div style="margin-bottom:12px">${UI.seg(chans, ch, 'chatCh')}</div>
      <div class="chat-log" id="tcLog">${CHAT[ch].map(m => `<div class="tmsg ${m.who === me.name ? 'mine' : ''}"><span class="avatar" style="width:30px;height:30px;font-size:10px">${m.av}</span><div><div class="muted" style="font-size:11.5px">${m.who} · ${m.t}</div><div class="tb">${esc(m.text)}</div></div></div>`).join('')}</div>
      <div class="chat-in"><input id="tcIn" placeholder="Mensagem para #${ch}…"><button class="btn primary icon" id="tcGo">${ic('send')}</button></div>
    </div>`;
  },
  mount(el) {
    const send = () => { const v = $('#tcIn', el).value.trim(); if (!v) return; const me = App.user(); CHAT[App.chatCh].push({ who: me.name, av: me.initials, t: fmt.time(new Date()), text: v }); App.rerender(); $('#tcIn').focus(); };
    $('#tcGo', el).onclick = send; $('#tcIn', el).onkeydown = e => { if (e.key === 'Enter') send(); };
    const l = $('#tcLog', el); l.lastElementChild && l.lastElementChild.scrollIntoView({ block: 'nearest' });
  },
});
App.actions.chatCh = (el, id) => { App.chatCh = id; App.rerender(); };

/* ---------------- METAS E GORJETAS ---------------- */
App.register({
  id: 'metas', title: 'Metas e gorjetas', icon: 'trophy', desc: 'Metas da casa e rateio transparente da taxa de serviço',
  render() {
    const pts = TIPS.people.map(p => p[2] * p[3]); const tot = pts.reduce((a, b) => a + b, 0);
    const me = App.user();
    const restricted = !['dono', 'gerente', 'financeiro'].includes(App.state.role);
    const rows = TIPS.people.map((p, i) => ({ name: p[0], role: p[1], w: p[2], h: p[3], v: TIPS.pool * pts[i] / tot }));
    const visible = restricted ? rows.filter(r => r.name === me.name) : rows;
    return `${UI.head({ eyebrow: `${ic('trophy')} ${TIPS.period}`, title: 'Metas <em>e gorjetas</em>', sub: 'Metas equilibradas (sem premiar velocidade às custas de qualidade) e rateio da taxa de serviço com regra clara para todos.' })}
    <div class="grid">
      ${GOALS.map(g => { const p = g.invert ? Math.min(1, g.goal / g.cur) : Math.min(1, g.cur / g.goal); const ok = g.invert ? g.cur <= g.goal : g.cur >= g.goal; return `<div class="c-3 glass card" style="display:grid;place-items:center;text-align:center;gap:8px">${charts.ring(p, { size: 116, label: g.unit === 'R$' ? fmt.k(g.cur).replace('R$ ', '') : fmt.n(g.cur, g.cur % 1 ? 1 : 0) + (g.unit === '%' ? '%' : ''), sub: g.unit === 'min' ? 'min' : '', color: ok ? 'var(--pos)' : 'var(--warn)' })}<b style="font-size:13px">${g.name}</b><span class="muted" style="font-size:12px">meta ${g.unit === 'R$' ? fmt.k(g.goal) : g.goal + (g.unit === '%' ? '%' : g.unit ? ' ' + g.unit : '')}</span></div>`; }).join('')}
      <div class="c-7 glass card"><div class="card-h"><h3>${ic('users')} Rateio da taxa de serviço</h3><span class="tag">${fmt.brl0(TIPS.pool)} no período</span></div>
        <p class="muted" style="font-size:12.5px;margin:-4px 0 12px">${TIPS.rule}.${restricted ? ' Você vê apenas o seu valor.' : ''}</p>
        <div class="table-wrap"><table class="table"><thead><tr><th>Pessoa</th><th>Função</th><th class="r">Pontos</th><th class="r">Horas</th><th class="r">Valor</th></tr></thead><tbody>
          ${visible.map(r => `<tr><td style="font-weight:500">${r.name}</td><td class="muted">${r.role}</td><td class="r num">${r.w}</td><td class="r num">${r.h}h</td><td class="r num"><b>${fmt.brl(r.v)}</b></td></tr>`).join('') || '<tr><td colspan="5" class="muted">Sem participação no período.</td></tr>'}
        </tbody></table></div></div>
      <div class="c-5 glass card"><div class="card-h"><h3>${ic('star')} Reconhecimentos da semana</h3></div>
        <div class="list">${(window.__LUNOR_MARCA__ ? [] : [['Lucas Costa', 'Mais elogios nominais em avaliações (4)'], ['Camila Freitas', 'Zero devoluções na praça quente'], ['Bruno Ferraz', 'Melhor nota de checklist do bar'], ['Thiago Lima', 'Concluiu o módulo de segurança alimentar']]).map(([n, w]) => `<div class="li"><span class="li-ic violet">${ic('trophy')}</span><div class="li-main"><div class="li-t">${n}</div><div class="li-s" style="white-space:normal">${w}</div></div></div>`).join('')}</div></div>
    </div>`;
  },
});

/* ---------------- CONFIGURAÇÕES ---------------- */
App.register({
  id: 'config', title: 'Configurações', icon: 'sliders', desc: 'Restaurante, marca, usuários, dispositivos e dados',
  render() {
    const accent = (App.state.accent || '#f4f3ef');
    return `${UI.head({ eyebrow: `${ic('sliders')} Ajustes da casa`, title: 'Configurações', sub: 'Tudo o que muda de restaurante para restaurante: dados, marca, usuários, impressoras e regras.' })}
    <div class="grid">
      <div class="c-6 glass card"><div class="card-h"><h3>${ic('home')} Restaurante</h3></div>
        <div class="stack">
          <div class="field"><label>Nome do restaurante</label><input class="input" id="cfName" value="${esc(CONFIG.restaurant)}"></div>
          <div class="row"><div class="field" style="flex:1"><label>Unidade</label><select class="select" id="cfUnit">${CONFIG.units.map(u => `<option ${u === CONFIG.unit ? 'selected' : ''}>${u}</option>`).join('')}</select></div><div class="field" style="flex:1"><label>Taxa de serviço</label><select class="select" id="cfFee">${[0, .08, .1, .12, .13].map(f => `<option value="${f}" ${f === CONFIG.serviceFee ? 'selected' : ''}>${fmt.pct(f, 0)}</option>`).join('')}</select></div></div>
          <div class="row"><div class="field" style="flex:1"><label>Meta de CMV</label><input class="input" id="cfCmv" type="number" step="0.5" value="${CONFIG.targetCMV * 100}"></div><div class="field" style="flex:1"><label>Piso de margem por prato (%)</label><input class="input" id="cfMarg" type="number" value="${CONFIG.marginFloor * 100}"></div></div>
          <div class="row"><div class="field" style="flex:1"><label>Meta de vendas por dia (R$)</label><input class="input" id="cfGoal" type="number" value="${TODAY.revenueGoal}"></div><div class="field" style="flex:1"><label>Saldo bancário atual (R$)</label><input class="input" id="cfCash" type="number" step="0.01" value="${TODAY.cash}"></div></div>
          <div class="row"><div class="field" style="flex:1"><label>Fundo de troco do caixa (R$)</label><input class="input" id="cfFund" type="number" value="${CASH.fund}"></div><div class="field" style="flex:1"><label>Capacidade do salão (pessoas)</label><input class="input" id="cfCap" type="number" value="${CONFIG.capacity || TABLES.reduce((s, t) => s + t.seats, 0)}"></div></div>
          <div class="field"><label>Bloquear e pedir o PIN após ficar sem uso</label><select class="select" id="cfLock">${[[0, 'Nunca'], [5, '5 minutos'], [15, '15 minutos'], [30, '30 minutos'], [60, '1 hora'], [240, '4 horas']].map(([v, l]) => `<option value="${v}" ${+(CONFIG.lockMinutes == null ? 15 : CONFIG.lockMinutes) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
          <button class="btn primary" data-action="cfSave">Salvar</button></div></div>
      ${(() => { const st = Sync.status(); return `<div class="c-12 glass card" style="order:-2">
        <div class="card-h"><h3>${ic('refresh')} Sincronização entre aparelhos</h3><span class="net ${st.cls}"><i></i>${st.text}</span></div>
        ${Sync.on ? `<div class="grid">
          <div class="c-7 stack">
            ${Sync.urls.length ? `<div><div class="muted" style="font-size:12px;margin-bottom:6px">Para conectar um celular ou tablet (mesma rede Wi-Fi), abra este link nele uma única vez:</div>
              ${Sync.urls.map(u => `<div class="sync-url"><code>${esc(u)}</code><button class="btn sm" data-action="copyUrl" data-id="${esc(u)}">Copiar</button></div>`).join('')}
              <p class="muted" style="font-size:12px;margin:8px 0 0">O link contém a chave da casa: aparelhos sem ela não acessam os dados. Depois do primeiro acesso, use “Adicionar à tela inicial”.</p></div>`
              : `<p class="dim" style="font-size:13px;margin:0">Este aparelho está conectado ao servidor da casa. O link de conexão para novos aparelhos aparece no computador onde o servidor está rodando.</p>`}
            <div class="row wrap" style="gap:16px;font-size:12.5px"><span class="muted">Versão dos dados: <b class="num" style="color:var(--ink)">${Sync.version}</b></span><span class="muted">Última sincronização: <b style="color:var(--ink)">${Sync.lastSyncAt ? fmt.time(Sync.lastSyncAt) : '—'}</b></span></div>
          </div>
          <div class="c-5"><div class="muted" style="font-size:12px;margin-bottom:6px">Aparelhos conectados agora</div>
            <div class="list">${Sync.devices.map(d => `<div class="li"><span class="li-ic pos">${ic('phone')}</span><div class="li-main"><div class="li-t">${esc(d.name)}</div><div class="li-s">${esc(d.role)} · desde ${fmt.time(new Date(d.since))}</div></div></div>`).join('') || '<div class="muted">Nenhum</div>'}</div></div>
        </div>` : `<p class="dim" style="font-size:13px;margin:0 0 10px">Agora os dados estão só neste aparelho. Para todos os celulares da equipe verem as mesmas informações em tempo real, rode o servidor da casa no computador do restaurante:</p>
          <ol class="dim" style="font-size:13px;margin:0;padding-left:18px;display:grid;gap:4px"><li>Instale o Node.js (gratuito) no computador do restaurante.</li><li>Na pasta do sistema, execute <code>node server.js</code> (ou dê dois cliques em <b>iniciar-servidor.bat</b>).</li><li>Abra <code>http://localhost:8820</code> no computador e copie aqui o link para os celulares.</li></ol>`}
      </div>`; })()}
      <div class="c-12 glass card row wrap between" style="gap:12px;order:-1"><div><b>Cardápio, mesas, insumos, fornecedores, equipe, acessos, clientes, planos, finanças e checklists</b><div class="muted" style="font-size:12.5px">Tudo isso é editável em Cadastros — sem precisar de programador.</div></div><button class="btn primary" data-go="cadastros">${ic('file')} Abrir cadastros</button></div>
      <div class="c-6 glass card"><div class="card-h"><h3>${ic('sparkles')} Marca e aparência</h3></div>
        <div class="stack">
          <div class="field"><label>Nome do sistema exibido</label><input class="input" id="cfSys" value="${esc(CONFIG.system)}"></div>
          <div class="field"><label>Cor de destaque</label><div class="row wrap" style="gap:8px">${['#f4f3ef', '#ffc069', '#ff8a5b', '#5fd8a6', '#7aa8ff', '#b59bff', '#ff6f81'].map(c => `<button class="swatch ${c === accent ? 'on' : ''}" style="background:${c}" data-action="cfAccent" data-id="${c}" aria-label="Cor ${c}"></button>`).join('')}</div></div>
          <div class="row between"><span>Tema</span>${UI.seg([['dark', 'Escuro'], ['light', 'Claro']], App.state.theme, 'cfTheme')}</div>
          <div class="row between"><span>Luz ambiente reativa ao serviço</span><button class="toggle ${App.state.noAmbient ? '' : 'on'}" data-action="cfAmbient"></button></div>
          <p class="muted" style="font-size:12px;margin:0">Logo, fontes e paleta completas por cliente entram na etapa de personalização da marca.</p></div></div>
      <div class="c-6 glass card"><div class="card-h"><h3>${ic('users')} Usuários e acessos</h3><button class="btn sm" data-action="newUser">${ic('plus')} Novo</button></div>
        <div class="list">${USERS.map(u => `<div class="li"><span class="avatar" style="width:30px;height:30px;font-size:10px">${u.initials}</span><div class="li-main"><div class="li-t">${u.name}</div><div class="li-s">${ROLES[u.role].name} · PIN ••••</div></div><span class="tag ${u.active === false ? '' : 'pos'}">${u.active === false ? 'inativo' : 'ativo'}</span></div>`).join('')}</div></div>
      <div class="c-6 stack">
        <div class="glass card"><div class="card-h"><h3>${ic('phone')} Instalar no celular</h3></div>
          <p class="dim" style="font-size:13px;margin:0 0 10px">Funciona como app: ícone na tela inicial, tela cheia e operação offline. No iPhone: Compartilhar → “Adicionar à Tela de Início”. No Android: menu → “Instalar app”.</p>
          <button class="btn primary" data-action="installApp">${ic('upload')} Instalar agora</button></div>
        <div class="glass card"><div class="card-h"><h3>${ic('layers')} Dispositivos</h3></div>
          <div class="list" style="font-size:13px">${[['Impressora cozinha (térmica)', 'ok'], ['Impressora bar', 'ok'], ['Impressora caixa / NFC-e', 'ok'], ['KDS cozinha (tablet)', 'ok'], ['Balança', 'off']].map(([n, s]) => `<div class="li"><div class="li-main">${n}</div><span class="tag ${s === 'ok' ? 'pos' : 'neg'}">${s === 'ok' ? 'conectado' : 'desconectado'}</span></div>`).join('')}</div></div>
        <div class="glass card"><div class="card-h"><h3>${ic('shield')} Dados</h3></div>
          <p class="dim" style="font-size:13px;margin:0 0 10px">Os dados ficam salvos neste aparelho e podem ser exportados a qualquer momento — sem prender você ao sistema.</p>
          <div class="row wrap"><button class="btn" data-action="dataExport">${ic('upload')} Exportar tudo (JSON)</button><button class="btn" data-action="dataImport">${ic('file')} Importar backup</button><button class="btn warn" data-action="dataReset">${ic('refresh')} Restaurar demonstração</button></div></div>
      </div>
    </div>`;
  },
});
Object.assign(App.actions, {
  cfSave: () => { CONFIG.restaurant = $('#cfName').value || CONFIG.restaurant; CONFIG.unit = $('#cfUnit').value; CONFIG.serviceFee = +$('#cfFee').value; CONFIG.targetCMV = (+$('#cfCmv').value || 31) / 100; CONFIG.marginFloor = (+$('#cfMarg').value || 55) / 100; CONFIG.system = $('#cfSys').value || CONFIG.system; TODAY.revenueGoal = +$('#cfGoal').value || TODAY.revenueGoal; TODAY.cash = +$('#cfCash').value || 0; CASH.fund = +$('#cfFund').value || 0; CONFIG.capacity = +$('#cfCap').value || CONFIG.capacity; CONFIG.lockMinutes = +$('#cfLock').value; App.applyBrand(); App.toast('Configurações salvas', 'Aplicadas em todos os módulos', 'pos'); Store.touch(); },
  copyUrl: (el, u) => { const done = () => App.toast('Link copiado', 'Envie para o celular e abra no navegador', 'pos', 'link'); if (navigator.clipboard) navigator.clipboard.writeText(u).then(done, () => App.toast('Copie manualmente', u, 'info', 'link')); else App.toast('Copie manualmente', u, 'info', 'link'); },
  cfAccent: (el, c) => { App.state.accent = c; App.applyBrand(); App.save(); App.rerender(); },
  cfTheme: (el, t) => { App.state.theme = t; App.applyTheme(); App.save(); App.rerender(); },
  cfAmbient: (el) => { App.state.noAmbient = !App.state.noAmbient; document.body.classList.toggle('no-ambient', !!App.state.noAmbient); el.classList.toggle('on'); App.save(); },
  newUser: () => App.modal({ title: 'Novo usuário', size: 'narrow', body: `<div class="stack"><div class="field"><label>Nome</label><input class="input" id="nuN"></div><div class="field"><label>Cargo</label><select class="select" id="nuR">${Object.entries(ROLES).map(([id, r]) => `<option value="${id}">${r.name}</option>`).join('')}</select></div><div class="field"><label>PIN de 4 dígitos</label><input class="input" id="nuP" inputmode="numeric" maxlength="4" placeholder="••••"></div><p class="muted" style="font-size:12px;margin:0">Ao cadastrar, o onboarding da função começa automaticamente.</p></div>`,
    foot: `<button class="btn primary" id="nuOk">Cadastrar</button>`,
    onMount: m => $('#nuOk', m).onclick = () => { const n = $('#nuN', m).value.trim(); const p = $('#nuP', m).value; if (!n || !/^\d{4}$/.test(p)) return App.toast('Informe nome e PIN de 4 dígitos', '', 'warn', 'alert'); USERS.push({ id: 'u' + Date.now(), name: n, role: $('#nuR', m).value, pin: p, initials: n.split(' ').map(x => x[0]).join('').slice(0, 2).toUpperCase() }); App.closeOverlay(); App.toast('Usuário criado', `${n} · onboarding iniciado`, 'pos', 'users'); App.rerender(); } }),
  installApp: () => { if (App._installPrompt) { App._installPrompt.prompt(); App._installPrompt = null; } else App.toast('Instalação pelo navegador', 'iPhone: Compartilhar → Adicionar à Tela de Início · Android: menu → Instalar app', 'info', 'phone'); },
  dataExport: () => { Store.download(`backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(Store.snapshot(), null, 2), 'application/json'); App.toast('Backup exportado', 'Arquivo JSON com todos os dados', 'pos', 'upload'); },
  dataReset: () => App.confirm({ title: 'Restaurar demonstração', text: 'Isso apaga os dados salvos neste aparelho e volta ao estado inicial de demonstração. Exporte antes se quiser guardar.', ok: 'Restaurar', kind: 'neg', onOk: () => { Store.clear(); location.reload(); } }),
});

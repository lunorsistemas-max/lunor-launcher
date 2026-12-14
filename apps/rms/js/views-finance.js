/* =========================================================================
   Financeiro completo: visão geral · fluxo de caixa · DRE · contas a pagar
   e receber · conciliação · orçamento. Gráficos interativos (toque/hover).
   ========================================================================= */

const FIN = (function () {
  const months = ['jun', 'jul', 'ago', 'set', 'out', 'nov'];
  const revenue = [548200, 571900, 589300, 566800, 598700, 612400];
  const costs = [471100, 489400, 497800, 488100, 510280, 516294];
  const profit = revenue.map((r, i) => r - costs[i]);
  const today = new Date();
  const days30 = Array.from({ length: 30 }, (_, i) => { const d = new Date(today); d.setDate(d.getDate() - 29 + i); return d; });
  const chMix = days30.map(d => { const base = [0.75, 0.55, 0.7, 0.8, 1.0, 1.35, 1.25][d.getDay()] * 20400; const r = [rnd(), rnd(), rnd(), rnd()]; /* mesma sequência de sorteios de antes */ return [base * .58 * (.9 + r[0] * .2), base * .30 * (.85 + r[2] * .3), base * .12 * (.8 + r[3] * .4)].map(Math.round); });
  const heat = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((d, di) => [11, 12, 13, 14, 15, 18, 19, 20, 21, 22, 23].map(h => { const hc = { 11: .2, 12: .85, 13: 1, 14: .55, 15: .15, 18: .35, 19: .75, 20: 1.1, 21: 1.15, 22: .7, 23: .3 }[h]; const dc = [.6, .55, .7, .85, 1.1, 1.35, 1.2][di]; return Math.round(hc * dc * 4200 * (.85 + rnd() * .3)); }));
  return {
    months, revenue, costs, profit, days30, chMix, heat,
    payMix: [{ name: 'Crédito', v: 241800, color: '#7aa8ff' }, { name: 'Pix', v: 168900, color: '#5fd8a6' }, { name: 'Débito', v: 112400, color: '#b59bff' }, { name: 'Vale-refeição', v: 69300, color: '#ffc069' }, { name: 'Dinheiro', v: 20000, color: '#ff9fc0' }],
    costMix: [{ name: 'CMV', v: 194300, color: '#ff8a5b' }, { name: 'Pessoal', v: 148900, color: '#7aa8ff' }, { name: 'Ocupação', v: 52300, color: '#b59bff' }, { name: 'Taxas e comissões', v: 41870, color: '#ffc069' }, { name: 'Impostos', v: 36744, color: '#ff6f81' }, { name: 'Adm. e sistemas', v: 18400, color: '#7fd1c7' }, { name: 'Marketing', v: 14600, color: '#ff9fc0' }, { name: 'Perdas', v: 9180, color: '#a3a3a3' }],
    budget: [['CMV', 189000, 194300], ['Pessoal', 152000, 148900], ['Ocupação', 52000, 52300], ['Taxas e comissões', 38000, 41870], ['Marketing', 16000, 14600], ['Adm. e sistemas', 18000, 18400], ['Perdas', 6000, 9180]],
    receivables: [
      { id: 'cr1', name: 'Cielo · crédito (D+30)', due: 'Amanhã', value: 18420.5, status: 'previsto' },
      { id: 'cr2', name: 'Rede · crédito (D+30)', due: 'Quarta', value: 21460, status: 'previsto' },
      { id: 'cr3', name: 'Grupo Atlas · evento (saldo)', due: 'Em 3 dias', value: 3800, status: 'a cobrar' },
      { id: 'cr4', name: 'Stone · voucher refeição', due: 'Em 12 dias', value: 3120, status: 'previsto' },
      { id: 'cr5', name: 'Assinaturas do clube (recorrência)', due: 'Dia 10', value: 30050, status: 'previsto' },
    ],
  };
})();
PAYABLES.forEach(p => p.status = p.status || 'aberto');
PAYABLES.push({ id: 'cp6', name: 'Contabilidade', due: 'Dia 15', value: 2400, doc: true, cat: 'Administrativo', status: 'aberto' }, { id: 'cp7', name: 'Aluguel', due: 'Dia 10', value: 18500, doc: true, cat: 'Ocupação', status: 'aberto' }, { id: 'cp8', name: 'Distribuidora Malte', due: 'Em 9 dias', value: 4120, doc: true, cat: 'Fornecedores', status: 'aberto' });

App.fin = { tab: 'geral', ch: 'proprio', sc: 'base', contas: 'pagar' };
const CH_COLORS = ['#7aa8ff', '#5fd8a6', '#ffc069'];

function finTabs() {
  return UI.seg([['geral', 'Visão geral'], ['caixa', 'Fluxo de caixa'], ['dre', 'DRE'], ['contas', 'Contas'], ['conc', 'Conciliação'], ['orc', 'Orçamento']], App.fin.tab, 'finTab');
}

App.register({
  id: 'financeiro', title: 'Financeiro', icon: 'wallet', desc: 'Fluxo de caixa, DRE, contas, conciliação e orçamento',
  badge: () => RECON.filter(r => r.status === 'div').length + PAYABLES.filter(p => p.status === 'aberto' && p.due === 'Hoje').length,
  render() {
    const t = App.fin.tab;
    const body = { geral: finGeral, caixa: finCaixa, dre: finDre, contas: finContas, conc: finConc, orc: finOrc }[t]();
    return `${UI.head({
      eyebrow: `${ic('wallet')} Novembro · regime de competência · ${CONFIG.restaurant}`,
      title: 'Financeiro <em>que explica</em>',
      sub: 'Faturamento, recebimento, lucro e saldo bancário são números diferentes — aqui cada um aparece separado e ligado à operação que o causou.',
      actions: `${typeof notaDono === 'function' && notaDono() ? `<button class="btn" data-go="notas">${ic('scan')} Leitura de notas</button>` : ''}<button class="btn" data-action="finExport">${ic('upload')} Exportar</button><button class="btn primary" data-go="caixa">${ic('cash')} Caixa do dia</button>`,
    })}<div style="margin:-6px 0 16px">${finTabs()}</div>${body}`;
  },
});

function finGeral() {
  const rev = FIN.revenue[5], prof = FIN.profit[5];
  const prime = (194300 + 148900) / rev;
  const fixed = 52300 + 148900 * .7 + 18400 + 14600, cmRate = 1 - (194300 + 41870 + 36744 + 9180) / rev;
  const breakeven = fixed / cmRate;
  const chTot = FIN.chMix.reduce((s, d) => s.map((x, i) => x + d[i]), CHANNELS.map(() => 0));
  return `<div class="grid">
    <div class="c-3">${UI.kpi({ label: 'Faturamento do mês', icon: 'receipt', value: fmt.k(rev).replace('R$ ', ''), unit: 'R$', foot: `${delta(rev / FIN.revenue[4] - 1)} vs out`, spark: FIN.revenue, color: 'var(--info)' })}</div>
    <div class="c-3">${UI.kpi({ label: 'Lucro operacional', icon: 'trend', value: fmt.k(prof).replace('R$ ', ''), unit: 'R$', foot: `margem ${fmt.pct(prof / rev)}`, spark: FIN.profit, color: 'var(--pos)' })}</div>
    <div class="c-3">${UI.kpi({ label: 'Prime cost (CMV + pessoal)', icon: 'percent', value: fmt.pct(prime), foot: `referência saudável: até 60%`, spark: window.__LUNOR_MARCA__ ? null : [58.1, 57.4, 56.9, 57.8, 56.2, prime * 100], color: prime > .6 ? 'var(--neg)' : 'var(--warn)' })}</div>
    <div class="c-3">${UI.kpi({ label: 'Ponto de equilíbrio', icon: 'target', value: fmt.k(breakeven).replace('R$ ', ''), unit: 'R$', foot: rev > 0 ? `atingido no dia ${Math.min(31, Math.ceil(breakeven / (rev / 30)))} do mês` : 'sem faturamento registrado ainda' })}</div>

    <div class="c-8 glass card">
      <div class="card-h"><h3>${ic('layers')} Receita, custos e lucro <span class="sub">últimos 6 meses</span></h3>
        <div class="legend"><span><i style="background:#7aa8ff"></i>Receita</span><span><i style="background:#ff8a5b"></i>Custos totais</span></div></div>
      ${charts.bars2({ h: 220, series: [{ name: 'Receita', color: '#7aa8ff' }, { name: 'Custos', color: '#ff8a5b' }], items: FIN.months.map((m, i) => ({ l: m, tip: m + '/2026 · lucro ' + fmt.brl0(FIN.profit[i]), v: [FIN.revenue[i], FIN.costs[i]] })), tfmt: fmt.brl0 })}
      <div class="row between" style="margin:14px 0 4px"><span class="muted" style="font-size:12px">Lucro operacional</span><span class="tag pos">${delta(FIN.profit[5] / FIN.profit[0] - 1)} em 6 meses</span></div>
      ${charts.line({ h: 110, labels: FIN.months, hideY: true, padding: { t: 22, b: 22 }, series: [{ name: 'Lucro', values: FIN.profit, color: 'var(--pos)', fill: true, endLabel: true, fmt: fmt.k }] })}
    </div>
    <div class="c-4 glass card">
      <div class="card-h"><h3>${ic('percent')} Para onde vai cada R$ 100</h3></div>
      ${charts.donutCard(FIN.costMix, { size: 150, center: fmt.pct(prof / rev, 0), sub: 'sobra de lucro' })}
    </div>

    <div class="c-8 glass card">
      <div class="card-h"><h3>${ic('bike')} Receita diária por canal <span class="sub">30 dias</span></h3>
        <div class="legend">${CHANNELS.map((c, i) => `<span><i style="background:${CH_COLORS[i]}"></i>${esc(c.name)}</span>`).join('')}</div></div>
      ${charts.bars2({ h: 240, mode: 'stack', gap: .22, series: CHANNELS.map((c, i) => ({ name: c.name, color: CH_COLORS[i] })), items: FIN.days30.map((d, i) => ({ l: d.getDate() === 1 || i % 5 === 0 ? d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '') : '', tip: d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' }), v: FIN.chMix[i] })) })}
    </div>
    <div class="c-4 glass card">
      <div class="card-h"><h3>${ic('card')} Formas de pagamento</h3></div>
      ${charts.donutCard(FIN.payMix, { size: 150, center: fmt.k(FIN.payMix.reduce((s, p) => s + p.v, 0)).replace('R$ ', ''), sub: 'recebido no mês' })}
    </div>

    <div class="c-7 glass card">
      <div class="card-h"><h3>${ic('clock')} Mapa de calor das vendas <span class="sub">média por dia e hora</span></h3></div>
      ${charts.heat(['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'], ['11', '12', '13', '14', '15', '18', '19', '20', '21', '22', '23'], FIN.heat, { fmtv: v => fmt.brl0(v) + ' /h' })}
      <p class="muted" style="font-size:12px;margin:10px 0 0">${window.__LUNOR_MARCA__ ? 'O mapa se forma conforme as vendas são registradas no PDV.' : 'Pico: sábado e sexta, 20h–22h. Terça 15h é o horário mais fraco — bom para treinamentos e entregas de fornecedor.'}</p>
    </div>
    <div class="c-5 glass card">
      <div class="card-h"><h3>${ic('layers')} Margem de contribuição por canal</h3><span class="sub">mês</span></div>
      ${charts.hbars(CHANNELS.map((c, i) => { const e = channelEconomics(c); return { l: c.name, v: e.contrib * c.orders, color: CH_COLORS[i], sub: `${fmt.pct(e.margin, 0)} por pedido` }; }))}
      <p class="muted" style="font-size:12px;margin:12px 0 0">Total vendido por canal: ${CHANNELS.map((c, i) => `${esc(c.name)} ${fmt.k(chTot[i])}`).join(' · ')}</p>
    </div>
  </div>`;
}

function finCaixa() {
  const f = { pess: .9, base: 1, otim: 1.08 }[App.fin.sc];
  let bal = CASHFLOW[0].bal - CASHFLOW[0].inflow + CASHFLOW[0].outflow;
  const rows = CASHFLOW.map(d => { const inflow = d.real ? d.inflow : Math.round(d.inflow * f); bal += inflow - d.outflow; return { ...d, inflow, bal }; });
  const off = TODAY.cash - rows[6].bal; rows.forEach(r => r.bal += off);
  const proj = rows.filter(d => !d.real); const min = proj.reduce((m, d) => d.bal < m.bal ? d : m, proj[0]);
  const lbl = d => d.date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '');
  return `<div class="grid">
    <div class="c-3">${UI.kpi({ label: 'Saldo hoje', icon: 'wallet', value: fmt.k(rows[6].bal).replace('R$ ', ''), unit: 'R$', foot: window.__LUNOR_MARCA__ ? 'nenhuma conta bancária conectada' : '3 contas · conciliado há 12 min' })}</div>
    <div class="c-3">${UI.kpi({ label: 'Entradas previstas (21d)', icon: 'down', value: fmt.k(proj.reduce((s, d) => s + d.inflow, 0)).replace('R$ ', ''), unit: 'R$', foot: 'vendas + recebíveis' })}</div>
    <div class="c-3">${UI.kpi({ label: 'Saídas previstas (21d)', icon: 'up', value: fmt.k(proj.reduce((s, d) => s + d.outflow, 0)).replace('R$ ', ''), unit: 'R$', foot: 'contas + folha + impostos' })}</div>
    <div class="c-3">${UI.kpi({ label: 'Menor saldo previsto', icon: 'alert', value: `<span class="${min.bal < 20000 ? 'neg' : ''}">${fmt.k(min.bal).replace('R$ ', '')}</span>`, unit: 'R$', foot: `em ${lbl(min)} · ${min.note || 'sem evento'}` })}</div>
    <div class="c-12 glass card">
      <div class="card-h"><h3>${ic('trend')} Saldo projetado <span class="sub">7 dias realizados + 21 projetados · faixa de cenário</span></h3>${UI.seg([['pess', 'Pessimista'], ['base', 'Base'], ['otim', 'Otimista']], App.fin.sc, 'finSc')}</div>
      ${charts.line({ h: 260, labels: rows.map(lbl), now: 6, nowLabel: 'hoje', band: { lo: rows.map(d => d.real ? d.bal : Math.round(d.bal * (1 - .012 * (rows.indexOf(d) - 6)))), hi: rows.map(d => d.real ? d.bal : Math.round(d.bal * (1 + .01 * (rows.indexOf(d) - 6)))) },
        series: [{ name: 'Saldo', values: rows.map(d => d.bal), color: '#7aa8ff', fill: true, endLabel: true, fmt: fmt.k }],
        markers: rows.map((d, i) => d.note ? { i, v: d.bal, color: 'var(--warn)' } : null).filter(Boolean), tipExtra: i => rows[i].note ? `<span style="color:var(--warn)">${rows[i].note}</span>` : '' })}
    </div>
    <div class="c-8 glass card">
      <div class="card-h"><h3>${ic('layers')} Entradas × saídas por dia</h3><div class="legend"><span><i style="background:var(--pos)"></i>Entradas</span><span><i style="background:var(--neg)"></i>Saídas</span></div></div>
      ${charts.bars2({ h: 230, mode: 'stack', gap: .3, series: [{ name: 'Entradas', color: 'var(--pos)' }, { name: 'Saídas', color: 'var(--neg)' }], items: rows.map(d => ({ l: lbl(d), tip: lbl(d) + (d.note ? ' · ' + d.note : ''), v: [d.inflow, -d.outflow], dim: !d.real && false })) , tfmt: v => fmt.brl0(Math.abs(v)) })}
    </div>
    <div class="c-4 glass card">
      <div class="card-h"><h3>${ic('calendar')} Grandes compromissos</h3></div>
      <div class="list">${proj.filter(d => d.note).map(d => `<div class="li"><span class="li-ic warn">${ic('calendar')}</span><div class="li-main"><div class="li-t">${d.note}</div><div class="li-s">${d.date.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'short' })}</div></div><b class="num neg">−${fmt.k(d.outflow)}</b></div>`).join('')}</div>
      <p class="muted" style="font-size:12px;margin:10px 0 0">${window.__LUNOR_MARCA__ && !proj.some(d => d.note) ? 'Nenhum compromisso lançado. Cadastre as contas a pagar para ver a projeção.' : min.bal > 20000 ? 'O caixa cobre todos os compromissos no cenário escolhido.' : 'Atenção: saldo abaixo da reserva mínima. Considere antecipar recebíveis ou renegociar prazos.'}</p>
    </div>
  </div>`;
}

function finDre() {
  const rev = DRE[0].v; const prev = [0, -36100, -40210, 0, -186900, -7420, 0, -147600, -52100, -15800, -17900, 0];
  const prevRev = 598700;
  const steps = [
    { k: 'Receita bruta', short: 'Receita bruta', v: rev, total: true },
    { k: 'Impostos', short: 'Impostos', v: DRE[1].v }, { k: 'Taxas e comissões', short: 'Taxas', v: DRE[2].v },
    { k: 'CMV', short: 'CMV', v: DRE[4].v }, { k: 'Perdas', short: 'Perdas', v: DRE[5].v },
    { k: 'Pessoal', short: 'Pessoal', v: DRE[7].v }, { k: 'Ocupação', short: 'Ocupação', v: DRE[8].v },
    { k: 'Marketing', short: 'Marketing', v: DRE[9].v }, { k: 'Administrativas', short: 'Adm.', v: DRE[10].v },
    { k: 'Lucro operacional', short: 'Lucro', v: DRE[11].v, total: true, hero: true },
  ];
  return `<div class="grid">
    <div class="c-12 glass card">
      <div class="card-h"><h3>${ic('layers')} Da receita ao lucro <span class="sub">novembro · cascata</span></h3></div>
      ${charts.waterfall({ h: 300, steps })}
    </div>
    <div class="c-12 glass card">
      <div class="card-h"><h3>${ic('file')} DRE gerencial</h3><span class="sub">comparado ao mês anterior e ao orçamento</span></div>
      <div class="table-wrap"><table class="table"><thead><tr><th>Conta</th><th class="r">Novembro</th><th class="r">% receita</th><th class="r">Outubro</th><th class="r">Variação</th></tr></thead><tbody>
        ${DRE.map((r, i) => { const pv = r.sum ? null : prev[i]; const prevVal = window.__LUNOR_MARCA__ ? null : i === 0 ? prevRev : i === 3 ? 522390 : i === 6 ? 328070 : i === 11 ? 94670 : pv; const varr = prevVal ? r.v / prevVal - 1 : 0; const good = r.v >= 0 ? varr >= 0 : varr <= 0;
          return `<tr style="${r.sum ? 'font-weight:600;background:var(--glass)' : ''}"><td style="${r.lvl ? 'padding-left:24px;color:var(--ink-2)' : ''}">${r.k}</td><td class="r num ${r.hero ? 'pos' : ''}">${fmt.brl0(r.v)}</td><td class="r num muted">${fmt.pct(Math.abs(r.v) / rev)}</td><td class="r num muted">${prevVal ? fmt.brl0(prevVal) : '—'}</td><td class="r num ${good ? 'pos' : 'neg'}">${prevVal ? (varr > 0 ? '+' : '') + fmt.pct(varr) : '—'}</td></tr>`; }).join('')}
      </tbody></table></div>
    </div>
  </div>`;
}

function finContas() {
  const pay = App.fin.contas === 'pagar';
  const list = pay ? PAYABLES : FIN.receivables;
  const open = list.filter(x => x.status !== 'pago' && x.status !== 'recebido');
  const byCat = {}; PAYABLES.filter(p => p.status === 'aberto').forEach(p => byCat[p.cat] = (byCat[p.cat] || 0) + p.value);
  return `<div class="grid">
    <div class="c-3">${UI.kpi({ label: 'A pagar (aberto)', icon: 'up', value: fmt.k(PAYABLES.filter(p => p.status === 'aberto').reduce((s, p) => s + p.value, 0)).replace('R$ ', ''), unit: 'R$', foot: `${PAYABLES.filter(p => p.status === 'aberto').length} contas` })}</div>
    <div class="c-3">${UI.kpi({ label: 'A receber', icon: 'down', value: fmt.k(FIN.receivables.filter(r => r.status !== 'recebido').reduce((s, r) => s + r.value, 0)).replace('R$ ', ''), unit: 'R$', foot: 'adquirentes e eventos' })}</div>
    <div class="c-3">${UI.kpi({ label: 'Vence hoje', icon: 'alert', value: `<span class="warn">${PAYABLES.filter(p => p.due === 'Hoje' && p.status === 'aberto').length}</span>`, foot: fmt.brl0(PAYABLES.filter(p => p.due === 'Hoje' && p.status === 'aberto').reduce((s, p) => s + p.value, 0)) })}</div>
    <div class="c-3">${UI.kpi({ label: 'Sem nota fiscal', icon: 'file', value: `<span class="${PAYABLES.some(p => !p.doc) ? 'neg' : ''}">${PAYABLES.filter(p => !p.doc).length}</span>`, foot: 'pendência automática criada' })}</div>
    <div class="c-8 glass card">
      <div class="card-h"><h3>${ic(pay ? 'up' : 'down')} ${pay ? 'Contas a pagar' : 'Contas a receber'}</h3><div class="row wrap" style="gap:8px">${UI.seg([['pagar', 'A pagar'], ['receber', 'A receber']], App.fin.contas, 'finContas')}<button class="btn sm primary" data-action="newBill">${ic('plus')} Nova</button></div></div>
      <div class="list">${list.map(x => { const done = x.status === 'pago' || x.status === 'recebido'; return `<div class="li" style="opacity:${done ? .5 : 1}"><span class="li-ic ${done ? 'pos' : x.due === 'Hoje' ? 'warn' : ''}">${ic(done ? 'check' : pay ? 'file' : 'cash')}</span>
        <div class="li-main"><div class="li-t">${esc(x.name)}</div><div class="li-s">${x.due}${x.cat ? ' · ' + x.cat : ''}${pay && !x.doc ? ' · <span class="warn">sem NF</span>' : ''}${!pay ? ' · ' + x.status : ''}</div></div>
        <b class="num">${fmt.brl(x.value)}</b>${done ? '' : `<button class="btn sm" data-action="${pay ? 'payBill' : 'recvBill'}" data-id="${x.id}">${pay ? 'Pagar' : 'Baixar'}</button>`}</div>`; }).join('')}</div>
    </div>
    <div class="c-4 glass card">
      <div class="card-h"><h3>${ic('layers')} Em aberto por categoria</h3></div>
      ${charts.hbars(Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([l, v], i) => ({ l, v, color: ['#ff8a5b', '#b59bff', '#7aa8ff', '#7fd1c7'][i % 4] })))}
      <p class="muted" style="font-size:12px;margin:12px 0 0">Pagamentos acima de R$ 5.000 exigem aprovação do dono. Toda baixa fica na auditoria.</p>
    </div>
  </div>`;
}

function finConc() {
  const ok = RECON.filter(r => r.status === 'ok').reduce((s, r) => s + r.expected, 0), tot = RECON.reduce((s, r) => s + r.expected, 0);
  return `<div class="grid">
    <div class="c-4 glass card" style="display:grid;place-items:center;text-align:center">${charts.ring(tot ? ok / tot : 0, { size: 150, stroke: 12, label: tot ? fmt.pct(ok / tot, 0) : '—', sub: 'conciliado', color: 'var(--pos)' })}<p class="muted" style="font-size:12.5px;margin:12px 0 0">${fmt.brl0(ok)} de ${fmt.brl0(tot)} esperados nesta semana</p></div>
    <div class="c-8 glass card">
      <div class="card-h"><h3>${ic('percent')} Custo de taxas por adquirente/canal</h3><span class="sub">mês · % sobre o valor transacionado</span></div>
      ${window.__LUNOR_MARCA__ ? '<p class="muted" style="font-size:13px">Sem taxas registradas. Elas aparecem quando as maquininhas forem cadastradas em Pagamentos.</p>' : charts.hbars([{ l: 'Cielo crédito', v: 5070, sub: '2,1%', color: '#7aa8ff' }, { l: 'Cielo débito', v: 1120, sub: '1,0%', color: '#b59bff' }, { l: 'Stone voucher', v: 2240, sub: '6,5%', color: '#ffc069' }, { l: 'Pix', v: 0, sub: '0%', color: '#5fd8a6' }])}
    </div>
    <div class="c-12 glass card">
      <div class="card-h"><h3>${ic('refresh')} Conciliação de recebíveis</h3><span class="sub">vendas × repasses de adquirentes e Pix</span></div>
      <div class="table-wrap"><table class="table"><thead><tr><th>Origem</th><th class="r">Esperado</th><th class="r">Recebido</th><th class="r">Diferença</th><th>Status</th><th>Observação</th><th></th></tr></thead><tbody>
        ${RECON.map((r, i) => `<tr><td style="font-weight:500">${r.src}</td><td class="r num">${fmt.brl(r.expected)}</td><td class="r num">${fmt.brl(r.received)}</td><td class="r num ${r.received - r.expected < 0 ? 'neg' : ''}">${r.status === 'pend' ? '—' : fmt.brl(r.received - r.expected)}</td>
          <td>${r.status === 'ok' ? '<span class="tag pos">Conciliado</span>' : r.status === 'div' ? '<span class="tag neg">Divergente</span>' : '<span class="tag">Pendente</span>'}</td><td class="muted">${r.note || ''}</td>
          <td class="r">${r.status === 'div' ? `<button class="btn sm" data-action="reconDispute" data-id="${i}">Contestar</button>` : ''}</td></tr>`).join('')}
      </tbody></table></div>
    </div>
  </div>`;
}

function finOrc() {
  const tb = FIN.budget.reduce((s, b) => s + b[1], 0), ta = FIN.budget.reduce((s, b) => s + b[2], 0);
  return `<div class="grid">
    <div class="c-4">${UI.kpi({ label: 'Orçado (custos do mês)', icon: 'target', value: fmt.k(tb).replace('R$ ', ''), unit: 'R$', foot: 'definido em 01/11' })}</div>
    <div class="c-4">${UI.kpi({ label: 'Realizado até agora', icon: 'wallet', value: fmt.k(ta).replace('R$ ', ''), unit: 'R$', foot: `<span class="${ta > tb ? 'neg' : 'pos'}">${ta > tb ? '+' : ''}${fmt.pct(ta / tb - 1)} vs orçado</span>` })}</div>
    <div class="c-4">${UI.kpi({ label: 'Categorias estouradas', icon: 'alert', value: `<span class="neg">${FIN.budget.filter(b => b[2] > b[1]).length}</span>`, foot: FIN.budget.filter(b => b[2] > b[1] * 1.05).map(b => b[0]).join(', ') })}</div>
    <div class="c-7 glass card">
      <div class="card-h"><h3>${ic('target')} Orçado × realizado</h3><div class="legend"><span><i style="background:var(--ink);width:3px"></i>Orçado</span><span><i style="background:var(--pos)"></i>Dentro</span><span><i style="background:var(--neg)"></i>Acima</span></div></div>
      ${charts.hbars(FIN.budget.map(([l, b, a]) => ({ l, v: a, ref: b, color: a > b * 1.02 ? 'var(--neg)' : 'var(--pos)', sub: `${a > b ? '+' : ''}${fmt.pct(a / b - 1)} · orç. ${fmt.k(b)}` })), { max: 200000 })}
    </div>
    <div class="c-5 glass card">
      <div class="card-h"><h3>${ic('sparkles')} Leitura do orçamento</h3></div>
      <div class="list" style="font-size:13px">
${(window.__LUNOR_MARCA__&&window.__LUNOR_MARCA__.zerado)?'<div class="li"><div class="li-main" style="white-space:normal">A leitura aparece quando houver orçamento e lançamentos registrados.</div></div>':`
        <div class="li"><span class="li-ic neg">${ic('alert')}</span><div class="li-main" style="white-space:normal"><b>Perdas +53%</b> — vencimento de cogumelos e salmão; reduzir lote de compra e usar contagem guiada diária.</div></div>
        <div class="li"><span class="li-ic warn">${ic('percent')}</span><div class="li-main" style="white-space:normal"><b>Taxas +10%</b> — mais vendas no crédito; incentivar o Pix, que não tem tarifa.</div></div>
        <div class="li"><span class="li-ic warn">${ic('box')}</span><div class="li-main" style="white-space:normal"><b>CMV +2,8%</b> — alta do polvo e consumo de bife acima da ficha.</div></div>
        <div class="li"><span class="li-ic pos">${ic('users')}</span><div class="li-main" style="white-space:normal"><b>Pessoal −2%</b> — dentro do previsto apesar das horas extras.</div></div>
`}
      </div>
    </div>
  </div>`;
}

Object.assign(App.actions, {
  finTab: (el, id) => { App.fin.tab = id; App.rerender(); },
  finSc: (el, id) => { App.fin.sc = id; App.rerender(); },
  finContas: (el, id) => { App.fin.contas = id; App.rerender(); },
  finCh: (el, id) => { App.fin.ch = id; App.rerender(); },
  finExport: () => {
    const rows = [['Conta', 'Valor'], ...DRE.map(r => [r.k, r.v])];
    Store.download('dre-novembro.csv', rows.map(r => r.join(';')).join('\n'), 'text/csv');
    App.toast('DRE exportado', 'Arquivo CSV pronto para a contabilidade', 'pos', 'upload');
  },
  payBill: (el, id) => { const p = PAYABLES.find(x => x.id === id);
    const go = () => { p.status = 'pago'; TODAY.cash -= p.value; AUDIT.unshift({ t: fmt.time(new Date()), who: App.user().name, what: 'Pagamento de conta', obj: p.name, why: p.cat, before: 'Aberto', after: fmt.brl(p.value), ok: p.value > 5000 ? 'Dono' : '—' }); App.toast('Conta paga', `${p.name} · ${fmt.brl(p.value)}`, 'pos', 'check'); App.rerender(); App.dock(); };
    if (!p.doc) return App.toast('Nota fiscal pendente', 'Anexe a NF antes de pagar (regra da casa)', 'warn', 'file');
    if (p.value > 5000 && App.state.role !== 'dono') return App.toast('Aprovação necessária', 'Pagamentos acima de R$ 5.000 exigem o dono', 'warn', 'lock');
    App.confirm({ title: 'Confirmar pagamento', text: `${esc(p.name)} · <b>${fmt.brl(p.value)}</b> · ${p.cat}`, ok: 'Pagar', onOk: go }); },
  recvBill: (el, id) => { const r = FIN.receivables.find(x => x.id === id); r.status = 'recebido'; App.toast('Recebimento baixado', `${r.name} · ${fmt.brl(r.value)}`, 'pos', 'cash'); App.rerender(); },
  newBill: () => App.modal({ title: App.fin.contas === 'pagar' ? 'Nova conta a pagar' : 'Nova conta a receber', size: 'narrow', body: `<div class="stack">
      <div class="field"><label>Descrição</label><input class="input" id="bN" placeholder="Ex.: Manutenção da coifa"></div>
      <div class="row"><div class="field" style="flex:1"><label>Valor (R$)</label><input class="input" id="bV" type="number" step="0.01"></div><div class="field" style="flex:1"><label>Vencimento</label><input class="input" id="bD" type="date"></div></div>
      <div class="field"><label>Categoria</label><select class="select" id="bC"><option>Fornecedores</option><option>Ocupação</option><option>Pessoal</option><option>Administrativo</option><option>Marketing</option><option>Impostos</option><option>Eventos</option></select></div>
      <label class="row" style="gap:8px;font-size:13px"><input type="checkbox" id="bR"> Recorrente (todo mês)</label></div>`,
    foot: `<button class="btn primary" id="bOk">Salvar</button>`,
    onMount: m => $('#bOk', m).onclick = () => { const v = +$('#bV', m).value; if (!v) return App.toast('Informe o valor', '', 'warn', 'alert'); const d = $('#bD', m).value ? new Date($('#bD', m).value + 'T12:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : 'Sem data';
      const item = { id: 'b' + Date.now(), name: $('#bN', m).value || 'Conta', due: d, value: v, cat: $('#bC', m).value, doc: true, status: App.fin.contas === 'pagar' ? 'aberto' : 'previsto' };
      (App.fin.contas === 'pagar' ? PAYABLES : FIN.receivables).unshift(item); App.closeOverlay(); App.toast('Conta lançada', `${item.name} · ${fmt.brl(v)}`, 'pos'); App.rerender(); } }),
  reconDispute: (el, i) => { RECON[+i].status = 'pend'; RECON[+i].note = 'Contestação aberta · protocolo #88213'; TASKS.unshift({ id: 't' + Date.now(), title: 'Acompanhar contestação da adquirente (R$ 547,60)', owner: 'Ana Teixeira', due: 'Em 5 dias', prio: 'med', origin: 'Conciliação', evidence: 'Resposta da adquirente', done: false }); App.toast('Contestação aberta', 'Tarefa de acompanhamento criada para o financeiro', 'pos', 'shield'); App.rerender(); App.dock(); },
});

/* =========================================================================
   Cardápio inteligente · Estoque · Compras · Financeiro
   ========================================================================= */

const canSeeCost = () => ['dono', 'gerente', 'estoque', 'financeiro'].includes(App.state.role);
const margin = p => 1 - p.cost / p.price;

function menuClass(p, avgSold, avgContrib) {
  const pop = p.sold >= avgSold * .7, prof = (p.price - p.cost) >= avgContrib;
  return pop && prof ? 'estrela' : !pop && prof ? 'enigma' : pop && !prof ? 'cavalo' : 'cao';
}
const MENU_CLASS = {
  estrela: { name: 'Estrela', tag: 'pos', tip: 'Popular e rentável — destaque no cardápio e mantenha o padrão.' },
  enigma: { name: 'Quebra-cabeça', tag: 'info', tip: 'Rentável mas pouco vendido — melhore posição, foto e recomendação da equipe.' },
  cavalo: { name: 'Burro de carga', tag: 'warn', tip: 'Vende muito com margem baixa — revise porção, fornecedor ou preço.' },
  cao: { name: 'Abacaxi', tag: 'neg', tip: 'Pouco vendido e pouco rentável — considere retirar ou reformular.' },
};

/* ---------------- CARDÁPIO ---------------- */
App.menu = { tab: null, sel: null };
App.register({
  id: 'cardapio', title: 'Cardápio', icon: 'book', desc: 'Engenharia de menu, fichas técnicas e conteúdo de venda',
  render() {
    const cost = canSeeCost();
    const tab = App.menu.tab || (cost ? 'matriz' : 'venda');
    const sellable = PRODUCTS.filter(p => p.cat !== 'bebidas');
    const avgSold = sellable.reduce((s, p) => s + p.sold, 0) / sellable.length;
    const avgContrib = sellable.reduce((s, p) => s + p.price - p.cost, 0) / sellable.length;
    const maxSold = Math.max(...sellable.map(p => p.sold)), maxC = Math.max(...sellable.map(p => p.price - p.cost));
    const below = PRODUCTS.filter(p => margin(p) < CONFIG.marginFloor);
    const tabs = cost ? [['matriz', 'Engenharia de menu'], ['lista', 'Produtos e margens'], ['venda', 'Conteúdo de venda']] : [['venda', 'Conteúdo de venda'], ['lista', 'Produtos']];
    let body = '';
    if (tab === 'matriz') {
      body = `<div class="grid">
        <div class="c-8 glass card">
          <div class="card-h"><h3>${ic('target')} Matriz popularidade × contribuição <span class="sub">últimos 30 dias · clique num ponto</span></h3></div>
          <div class="matrix">
            <div class="q q2">Alta contribuição · baixa venda<b>Quebra-cabeças</b></div><div class="q q1">Alta contribuição · alta venda<b>Estrelas</b></div>
            <div class="q q4">Baixa contribuição · baixa venda<b>Abacaxis</b></div><div class="q q3">Baixa contribuição · alta venda<b>Burros de carga</b></div>
            <div class="axis-x"></div><div class="axis-y"></div>
            ${sellable.map(p => { const x = Math.min(96, Math.max(4, p.sold / maxSold * 100)); const y = Math.min(94, Math.max(6, (p.price - p.cost) / maxC * 100)); const c = menuClass(p, avgSold, avgContrib); const col = { estrela: 'var(--pos)', enigma: 'var(--info)', cavalo: 'var(--warn)', cao: 'var(--neg)' }[c];
              return `<button class="mx-dot" style="left:${x}%;bottom:${y}%;background:${col};box-shadow:0 0 0 4px color-mix(in oklab, ${col} 25%, transparent)" data-action="openProduct" data-id="${p.id}" title="${esc(p.name)}"><span>${esc(p.name.split(' ').slice(0, 2).join(' '))}</span></button>`; }).join('')}
          </div>
          <div class="row between muted" style="font-size:11.5px;margin-top:8px"><span>← menos vendido</span><span>mais vendido →</span></div>
        </div>
        <div class="c-4 stack">
          <div class="glass card"><div class="card-h"><h3>${ic('sparkles')} O que fazer</h3></div>
            <div class="list">
              ${sellable.filter(p => menuClass(p, avgSold, avgContrib) === 'cavalo').slice(0, 2).map(p => `<div class="li clickable" data-action="openProduct" data-id="${p.id}"><span class="li-ic warn">${ic('percent')}</span><div class="li-main"><div class="li-t">${esc(p.name)}</div><div class="li-s">${p.sold} vendas · margem ${fmt.pct(margin(p), 0)} — revisar porção ou preço</div></div></div>`).join('')}
              ${sellable.filter(p => menuClass(p, avgSold, avgContrib) === 'enigma').slice(0, 2).map(p => `<div class="li clickable" data-action="openProduct" data-id="${p.id}"><span class="li-ic info">${ic('star')}</span><div class="li-main"><div class="li-t">${esc(p.name)}</div><div class="li-s">contribui ${fmt.brl0(p.price - p.cost)}/un mas vende pouco — treinar equipe a sugerir</div></div></div>`).join('')}
              ${sellable.filter(p => menuClass(p, avgSold, avgContrib) === 'cao').slice(0, 1).map(p => `<div class="li clickable" data-action="openProduct" data-id="${p.id}"><span class="li-ic neg">${ic('alert')}</span><div class="li-main"><div class="li-t">${esc(p.name)}</div><div class="li-s">baixa venda e baixa contribuição — reformular ou retirar</div></div></div>`).join('')}
            </div></div>
          <div class="glass card"><div class="card-h"><h3>${ic('alert')} Abaixo do piso de margem (${fmt.pct(CONFIG.marginFloor, 0)})</h3></div>
            <div class="list">${below.map(p => `<div class="li clickable" data-action="openProduct" data-id="${p.id}"><div class="li-main"><div class="li-t">${esc(p.name)}</div></div><span class="tag neg">${fmt.pct(margin(p), 0)}</span></div>`).join('')}</div></div>
        </div></div>`;
    } else if (tab === 'lista') {
      body = `<div class="glass card"><div class="table-wrap"><table class="table"><thead><tr><th>Produto</th><th>Categoria</th><th class="r">Preço</th>${cost ? '<th class="r">Custo</th><th class="r">Margem</th><th class="r">Contribuição</th>' : ''}<th class="r">Vendas 30d</th>${cost ? '<th>Classe</th>' : ''}<th>Praça</th><th>Disponível</th></tr></thead><tbody>
        ${PRODUCTS.map(p => { const c = menuClass(p, avgSold, avgContrib); return `<tr><td><a href="#" data-action="openProduct" data-id="${p.id}" style="text-decoration:none;font-weight:500">${esc(p.name)}</a></td><td class="muted">${CATEGORIES.find(x => x.id === p.cat).name}</td><td class="r num">${fmt.brl(p.price)}</td>
          ${cost ? `<td class="r num muted">${fmt.brl(p.cost)}</td><td class="r num ${margin(p) < CONFIG.marginFloor ? 'neg' : ''}">${fmt.pct(margin(p), 0)}</td><td class="r num">${fmt.brl(p.price - p.cost)}</td>` : ''}
          <td class="r num">${p.sold}</td>${cost ? `<td>${p.cat === 'bebidas' ? '<span class="muted">—</span>' : `<span class="tag ${MENU_CLASS[c].tag}">${MENU_CLASS[c].name}</span>`}</td>` : ''}
          <td><span class="station-pill" style="color:${STATIONS[p.st].color}">${STATIONS[p.st].name}</span></td>
          <td><button class="toggle ${p.on ? 'on' : ''}" data-action="toggleProduct" data-id="${p.id}" aria-label="Disponibilidade"></button></td></tr>`; }).join('')}
      </tbody></table></div></div>`;
    } else {
      body = `<div class="grid">${PRODUCTS.filter(p => p.pitch).map(p => { const c = CATEGORIES.find(x => x.id === p.cat); return `<div class="c-4 glass card" style="display:flex;flex-direction:column;gap:10px">
        <div class="row"><span class="p-emoji" style="width:38px;height:38px;border-radius:12px;display:grid;place-items:center;color:#fff;background:linear-gradient(145deg, ${c.color}, color-mix(in oklab, ${c.color} 50%, #000))">${ic(c.icon)}</span><div style="flex:1"><b>${esc(p.name)}</b><div class="muted" style="font-size:12px">${fmt.brl(p.price)} · ${p.prep} min</div></div>${p.on ? '' : '<span class="tag neg">Pausado</span>'}</div>
        <p class="serif" style="font-size:19px;line-height:1.35;margin:0;color:var(--ink-2)">“${esc(p.pitch)}”</p>
        <div class="row wrap" style="gap:6px;margin-top:auto">${p.allergens.map(a => `<span class="tag warn">${a}</span>`).join('') || '<span class="tag pos">Sem alérgenos principais</span>'}</div></div>`; }).join('')}</div>`;
    }
    return `${UI.head({
      eyebrow: `${ic('book')} ${PRODUCTS.length} produtos · ${PRODUCTS.filter(p => !p.on).length} pausado(s)`,
      title: cost ? 'Cardápio <em>inteligente</em>' : 'Cardápio e <em>como vender</em>',
      sub: cost ? 'Preço, custo atualizado pela ficha técnica, popularidade e contribuição — para saber o que destacar, revisar ou retirar.' : 'Descrições curtas, diferenciais e harmonizações para apresentar cada prato como um especialista.',
      actions: UI.seg(tabs, tab, 'menuTab') + UI.manageBtn('categorias', 'Categorias').replace('btn sm ghost', 'btn') + UI.newBtn('produtos', 'Produto', 'primary'),
    })}${body}`;
  },
});
Object.assign(App.actions, {
  menuTab: (el, id) => { App.menu.tab = id; App.rerender(); },
  toggleProduct: (el, id) => { const p = PRODUCTS.find(x => x.id === id); p.on = !p.on; el.classList.toggle('on', p.on); AUDIT.unshift({ t: fmt.time(new Date()), who: ROLES[App.state.role].name, what: p.on ? 'Reativação de item' : 'Pausa de item', obj: p.name, why: 'Manual', before: p.on ? 'Pausado' : 'Disponível', after: p.on ? 'Disponível' : 'Pausado', ok: '—' }); App.toast(p.on ? 'Item disponível' : 'Item pausado', `${p.name} · PDV, QR e delivery atualizados`, p.on ? 'pos' : 'warn', p.on ? 'check' : 'pause'); },
  openProduct: (el, id) => {
    const p = PRODUCTS.find(x => x.id === id); const cost = canSeeCost();
    const ingr = [['Insumo principal', .62], ['Guarnição', .18], ['Molho / finalização', .12], ['Embalagem / descartáveis', .08]];
    App.modal({ title: p.name, size: 'wide', body: `
      <div class="grid">
        <div class="c-7 stack">
          <div class="row wrap" style="gap:6px">${p.allergens.map(a => `<span class="tag warn">Contém ${a}</span>`).join('')}<span class="station-pill" style="color:${STATIONS[p.st].color}">${STATIONS[p.st].name}</span><span class="tag">${p.prep} min de preparo</span></div>
          <div><div class="muted" style="font-size:11px;letter-spacing:.12em;text-transform:uppercase;margin-bottom:6px">Como apresentar</div><p class="serif" style="font-size:21px;line-height:1.35;margin:0">“${esc(p.pitch || 'Sem descrição de venda — escreva uma em 2 frases.')}”</p></div>
          ${cost ? `<div><div class="muted" style="font-size:11px;letter-spacing:.12em;text-transform:uppercase;margin-bottom:6px">Ficha técnica · v3 (vigente)</div>
            ${ingr.map(([n, f]) => `<div class="row between" style="padding:6px 0;border-bottom:1px solid var(--line);font-size:13px"><span>${n}</span><span class="num">${fmt.brl(p.cost * f)}</span></div>`).join('')}
            <div class="row between" style="padding:8px 0;font-size:13px"><b>Custo teórico</b><b class="num">${fmt.brl(p.cost)}</b></div>
            <div class="muted" style="font-size:12px">Versão anterior (v2): ${fmt.brl(p.cost * .94)} · variação +${fmt.pct(.064)} por reajuste de insumo</div></div>` : ''}
        </div>
        <div class="c-5 stack">
          <div class="glass card tight" style="text-align:center"><div class="serif num" style="font-size:46px;line-height:1">${fmt.brl(p.price)}</div><div class="muted" style="font-size:12px">preço de venda</div></div>
          ${cost ? `<div class="row" style="gap:10px"><div class="glass card tight" style="flex:1"><div class="muted" style="font-size:11.5px">Margem</div><div class="serif num ${margin(p) < CONFIG.marginFloor ? 'neg' : 'pos'}" style="font-size:28px">${fmt.pct(margin(p), 0)}</div></div>
            <div class="glass card tight" style="flex:1"><div class="muted" style="font-size:11.5px">Contribuição/un</div><div class="serif num" style="font-size:28px">${fmt.brl0(p.price - p.cost)}</div></div></div>
            <div class="glass card tight"><div class="muted" style="font-size:11.5px">Vendas 30 dias</div><div class="row between"><span class="serif num" style="font-size:28px">${p.sold}</span>${charts.spark([p.sold * .7, p.sold * .8, p.sold * .76, p.sold * .9, p.sold * .86, p.sold], { color: 'var(--info)' })}</div></div>` : ''}
        </div>
      </div>`,
      foot: `${UI.editBtn('produtos', p.id, 'Editar produto', '')}${cost ? `<button class="btn" data-action="simFromProduct" data-id="${p.id}">${ic('sliders')} Simular preço</button>` : ''}<button class="btn ${p.on ? 'warn' : 'pos'}" data-action="toggleProductModal" data-id="${p.id}">${p.on ? ic('pause') + ' Pausar item' : ic('play') + ' Reativar'}</button>`,
    });
  },
  toggleProductModal: (el, id) => { App.closeOverlay(); App.actions.toggleProduct(document.createElement('i'), id); if (App.current === 'cardapio') App.rerender(); },
  simFromProduct: (el, id) => { App.simPreset = id; App.closeOverlay(); App.go('simulador'); },
});

/* ---------------- ESTOQUE ---------------- */
App.register({
  id: 'estoque', title: 'Estoque', icon: 'box', desc: 'Insumos, cobertura, validade e divergência teórico × físico',
  badge: () => INVENTORY.filter(i => i.qty < i.min).length,
  render() {
    const value = INVENTORY.reduce((s, i) => s + i.qty * i.cost, 0);
    const below = INVENTORY.filter(i => i.qty < i.min);
    const expiring = INVENTORY.filter(i => i.exp <= 3 && i.qty > 0);
    const counted = INVENTORY.filter(i => i.phys != null);
    const acc = counted.length ? 1 - counted.reduce((s, i) => s + Math.abs(i.theo - i.phys) / Math.max(i.theo, .01), 0) / counted.length : 1;
    const cost = canSeeCost();
    return `${UI.head({
      eyebrow: `${ic('box')} ${INVENTORY.length} insumos monitorados · ${typeof FICHAS !== 'undefined' ? FICHAS.length : 0} fichas técnicas · baixa automática por ficha na venda concluída`,
      title: 'Estoque <em>vivo</em>',
      sub: 'Cada venda baixa o estoque teórico. A contagem guiada compara com o físico e transforma divergência em tarefa.',
      actions: `${UI.canEdit('insumos') ? `<button class="btn primary" data-action="iaInsumos">${ic('sparkles')} Cadastro inteligente</button><button class="btn" data-action="fichasAbrir">${ic('book')} Fichas técnicas</button>` : ''}${typeof notaDono === 'function' && notaDono() ? `<button class="btn" data-go="notas">${ic('scan')} Leitura de notas</button>` : ''}<button class="btn" data-action="lossReg">${ic('alert')} Registrar perda</button><button class="btn" data-action="receive">${ic('truck')} Recebimento</button><button class="btn" data-action="countGuided">${ic('scan')} Contagem guiada</button>${UI.newBtn('insumos', 'Insumo')}`,
    })}
    <div class="grid">
      ${cost ? `<div class="c-3">${UI.kpi({ label: 'Valor em estoque', icon: 'wallet', value: fmt.k(value).replace('R$ ', ''), unit: 'R$', foot: 'custo médio ponderado' })}</div>` : ''}
      <div class="c-3">${UI.kpi({ label: 'Abaixo do mínimo', icon: 'alert', value: `<span class="${below.length ? 'neg' : ''}">${below.length}</span>`, foot: below.slice(0, 2).map(i => i.name.split(' ')[0]).join(', ') })}</div>
      <div class="c-3">${UI.kpi({ label: 'Vencendo em 3 dias', icon: 'clock', value: `<span class="${expiring.length ? 'warn' : ''}">${expiring.length}</span>`, foot: expiring.slice(0, 2).map(i => i.name.split(' ')[0]).join(', ') })}</div>
      <div class="c-3">${UI.kpi({ label: 'Acurácia do inventário', icon: 'target', value: counted.length ? fmt.pct(acc, 0) : '—', foot: `${counted.length} itens contados hoje` })}</div>
      <div class="c-12 glass card">
        <div class="card-h"><h3>${ic('layers')} Insumos</h3><span class="sub">cobertura = estoque ÷ consumo médio diário</span></div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Insumo</th><th>Categoria</th><th>Nível</th><th class="r">Em estoque</th><th class="r">Cobertura</th><th class="r">Validade</th><th class="r">Teórico × físico</th>${cost ? '<th class="r">Custo un.</th>' : ''}<th>Status</th></tr></thead><tbody>
        ${INVENTORY.map(i => {
          const cov = i.daily ? i.qty / i.daily : 99; const div = i.phys != null ? (i.phys - i.theo) / Math.max(i.theo, .01) : null;
          const status = i.qty === 0 ? ['neg', 'Ruptura'] : i.qty < i.min ? ['warn', 'Comprar'] : i.exp <= 3 ? ['warn', 'Vence logo'] : div != null && Math.abs(div) > .05 ? ['neg', 'Divergência'] : ['pos', 'OK'];
          return `<tr><td style="font-weight:500">${UI.canEdit('insumos') ? `<a href="#" data-action="crudEdit" data-id="insumos::${i.id}" style="text-decoration:none">${i.name} <span class="edit-pen">${ic('sliders').replace('class="ic', 'style="width:12px;height:12px;display:inline" class="ic')}</span></a>` : i.name}<div class="muted" style="font-size:11.5px">${i.lot} · ${i.supplier}</div></td><td class="muted">${i.cat}</td>
            <td style="min-width:120px"><div class="bar ${i.qty < i.min ? 'neg' : i.qty < i.min * 1.3 ? 'warn' : 'pos'}"><i style="width:${Math.min(100, i.qty / i.max * 100)}%"></i></div><div class="muted" style="font-size:10.5px;margin-top:3px">mín ${i.min} · máx ${i.max}</div></td>
            <td class="r num">${fmt.n(i.qty, i.qty % 1 ? 1 : 0)} ${i.unit}</td>
            <td class="r num ${cov < 2 ? 'neg' : cov < 4 ? 'warn' : ''}">${cov > 90 ? '90+' : fmt.n(cov, 1)} dias</td>
            <td class="r num ${i.exp <= 3 ? 'warn' : 'muted'}">${i.exp >= 400 ? '—' : i.exp === 0 ? '—' : i.exp + ' d'}</td>
            <td class="r num">${div == null ? '<span class="muted">não contado</span>' : `<span class="${Math.abs(div) > .05 ? 'neg' : 'pos'}">${div > 0 ? '+' : ''}${fmt.pct(div)}</span>`}</td>
            ${cost ? `<td class="r num muted">${fmt.brl(i.cost)}</td>` : ''}
            <td><span class="tag ${status[0]}">${status[1]}</span></td></tr>`; }).join('')}
        </tbody></table></div>
      </div>
    </div>`;
  },
});
Object.assign(App.actions, {
  countGuided: () => {
    const items = INVENTORY.filter(i => i.cat !== 'Embalagens').slice(0, 6); let idx = 0; const results = [];
    const m = App.modal({ title: 'Contagem guiada', size: 'narrow', body: '<div id="cgBody"></div>', foot: '<button class="btn ghost" data-action="close">Sair</button><button class="btn primary" id="cgNext">Próximo</button>' });
    const body = $('#cgBody', m);
    const paint = () => {
      const i = items[idx];
      body.innerHTML = `<div class="muted" style="font-size:12px">Item ${idx + 1} de ${items.length} · ordem do percurso: câmara fria → secos → bar</div>
        <div class="bar" style="margin:10px 0 18px"><i style="width:${idx / items.length * 100}%"></i></div>
        <div class="serif" style="font-size:30px;line-height:1.1">${i.name}</div><div class="muted" style="margin:4px 0 16px">${i.cat} · lote ${i.lot} · unidade: ${i.unit}</div>
        <div class="field"><label>Quantidade contada (${i.unit})</label><input class="input" id="cgQty" type="number" step="0.1" placeholder="Digite e pressione Enter" style="height:52px;font-size:22px"></div>
        <p class="muted" style="font-size:12px">A quantidade teórica fica oculta para não influenciar a contagem.</p>`;
      const inp = $('#cgQty', body); inp.focus(); inp.onkeydown = e => { if (e.key === 'Enter') next(); };
    };
    const next = () => {
      const v = parseFloat($('#cgQty', body).value); const i = items[idx];
      if (isNaN(v)) { App.toast('Informe a quantidade', '', 'warn', 'alert'); return; }
      i.phys = v; results.push({ i, div: (v - i.theo) / Math.max(i.theo, .01) }); i.qty = v; idx++;
      if (idx < items.length) return paint();
      const bad = results.filter(r => Math.abs(r.div) > .05);
      bad.forEach(r => TASKS.unshift({ id: 't' + Date.now() + r.i.id, title: `Investigar divergência — ${esc(r.i.name)} (${fmt.pct(r.div)})`, owner: 'João Silva', due: 'Amanhã', prio: 'high', origin: 'Contagem guiada', evidence: 'Recontagem + justificativa', done: false }));
      body.innerHTML = `<div class="serif" style="font-size:30px">Contagem concluída</div><p class="dim">${results.length} itens contados · ${bad.length} com divergência acima de 5%.</p>
        <div class="list">${results.map(r => `<div class="li"><div class="li-main">${esc(r.i.name)}</div><span class="tag ${Math.abs(r.div) > .05 ? 'neg' : 'pos'}">${r.div > 0 ? '+' : ''}${fmt.pct(r.div)}</span></div>`).join('')}</div>
        ${bad.length ? `<p class="warn" style="font-size:13px">${bad.length} tarefa(s) de investigação criada(s) automaticamente.</p>` : ''}`;
      $('#cgNext', m).textContent = 'Concluir'; $('#cgNext', m).onclick = () => { App.closeOverlay(); if (App.current === 'estoque') App.rerender(); };
    };
    $('#cgNext', m).onclick = next; paint();
  },
  lossReg: () => App.modal({ title: 'Registrar perda', size: 'narrow', body: `<div class="stack">
      <div class="field"><label>Insumo</label><select class="select" id="lsItem">${INVENTORY.map(i => `<option value="${i.id}">${i.name}</option>`).join('')}</select></div>
      <div class="field"><label>Quantidade</label><input class="input" id="lsQty" type="number" step="0.1" value="0.5"></div>
      <div class="field"><label>Motivo</label><div class="row wrap" style="gap:6px" id="lsWhy">${['Vencimento', 'Erro de preparo', 'Sobra', 'Avaria', 'Devolução', 'Falha de armazenamento'].map((w, i) => `<button class="btn sm ${i === 0 ? 'primary' : ''}">${w}</button>`).join('')}</div></div></div>`,
    foot: `<button class="btn primary" id="lsOk">Registrar</button>`,
    onMount: m => { let why = 'Vencimento'; $$('#lsWhy button', m).forEach(b => b.onclick = () => { $$('#lsWhy button', m).forEach(x => x.classList.toggle('primary', x === b)); why = b.textContent; });
      $('#lsOk', m).onclick = () => { const i = INVENTORY.find(x => x.id === $('#lsItem', m).value); const q = +$('#lsQty', m).value; i.qty = Math.max(0, +(i.qty - q).toFixed(2)); i.theo = i.qty; App.closeOverlay(); App.toast('Perda registrada', `${fmt.n(q, 1)} ${i.unit} de ${i.name} · ${why} · ${fmt.brl(q * i.cost)} no CMV`, 'warn', 'alert'); if (App.current === 'estoque') App.rerender(); }; } }),
  receive: () => App.modal({ title: 'Recebimento de mercadoria', body: `<div class="stack">
      <div class="glass card tight row" style="gap:12px">${ic('file')}<div style="flex:1"><b>NF-e 004.812 · Frigorífico Pampa</b><div class="muted" style="font-size:12px">XML importado automaticamente · 3 itens · ${fmt.brl(8420)}</div></div><span class="tag pos">XML válido</span></div>
      <table class="table"><thead><tr><th>Item</th><th class="r">Pedido</th><th class="r">Nota</th><th class="r">Recebido</th><th>Conferência</th></tr></thead><tbody>
        <tr><td>Bife de chorizo (peça)</td><td class="r num">40 kg</td><td class="r num">40 kg</td><td class="r"><input class="input" style="width:80px;height:30px;text-align:right" value="38.6"></td><td><span class="tag warn">−1,4 kg</span></td></tr>
        <tr><td>Fraldinha</td><td class="r num">15 kg</td><td class="r num">15 kg</td><td class="r"><input class="input" style="width:80px;height:30px;text-align:right" value="15"></td><td><span class="tag pos">OK</span></td></tr>
        <tr><td>Costela</td><td class="r num">20 kg</td><td class="r num">20 kg</td><td class="r"><input class="input" style="width:80px;height:30px;text-align:right" value="20"></td><td><span class="tag pos">OK</span></td></tr>
      </tbody></table>
      <div class="row wrap" style="gap:16px;font-size:13px"><label class="row" style="gap:8px"><input type="checkbox" checked> Temperatura conferida (≤ 4°C)</label><label class="row" style="gap:8px"><input type="checkbox" checked> Validade e lote registrados</label><label class="row" style="gap:8px"><input type="checkbox"> Preço confere com o pedido</label></div></div>`,
    foot: `<button class="btn ghost" data-action="close">Cancelar</button><button class="btn primary" data-action="receiveOk">Confirmar e lançar divergência</button>` }),
  receiveOk: () => { App.closeOverlay(); const i = INVENTORY.find(x => x.id === 'i3'); i.qty = +(i.qty + 38.6).toFixed(1); i.theo = i.qty; App.toast('Recebimento lançado', 'Estoque atualizado · divergência de 1,4 kg enviada ao fornecedor e à avaliação dele', 'pos', 'truck'); if (App.current === 'estoque') App.rerender(); },
});

/* ---------------- COMPRAS ---------------- */
App.bought = App.bought || new Set();
App.register({
  id: 'compras', title: 'Compras', icon: 'truck', desc: 'Sugestões por demanda, cotações e fornecedores',
  badge: () => INVENTORY.filter(i => i.qty < i.min && !App.bought.has(i.id)).length,
  render() {
    const sugg = INVENTORY.filter(i => i.qty < i.min * 1.15).map(i => { const sup = SUPPLIERS.find(s => s.name === i.supplier) || { lead: 2 }; const q = Math.ceil(i.max - i.qty + i.daily * sup.lead); return { i, q, value: q * i.cost, lead: sup.lead, cov: i.qty / i.daily }; });
    const total = sugg.filter(s => !App.bought.has(s.i.id)).reduce((s, x) => s + x.value, 0);
    const quotes = QUOTES.i1.map(q => ({ ...q, total: q.price * 12 + q.freight }));
    const best = quotes.length ? quotes.reduce((m, q) => q.total < m.total ? q : m, quotes[0]) : null;
    const ph = PRICE_HISTORY.i1;
    return `${UI.head({
      eyebrow: `${ic('truck')} Previsão de demanda dos próximos 7 dias aplicada`,
      title: 'Compras <em>sem achismo</em>',
      sub: 'Quantidade sugerida = estoque máximo − saldo atual + consumo previsto durante o prazo de entrega. Todo pedido passa por alçada de aprovação.',
      actions: `<button class="btn" data-action="importXml">${ic('upload')} Importar XML</button><button class="btn primary" data-action="approveAll">${ic('check')} Aprovar sugestões · ${fmt.k(total)}</button>`,
    })}
    <div class="grid">
      <div class="c-12 glass card">
        <div class="card-h"><h3>${ic('sparkles')} Sugestões de compra</h3><span class="sub">${sugg.length} itens</span></div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Insumo</th><th class="r">Saldo</th><th class="r">Cobertura</th><th class="r">Sugerido</th><th>Fornecedor</th><th class="r">Prazo</th><th class="r">Valor est.</th><th></th></tr></thead><tbody>
        ${sugg.map(s => `<tr><td style="font-weight:500">${esc(s.i.name)}</td><td class="r num">${fmt.n(s.i.qty, 1)} ${s.i.unit}</td><td class="r num ${s.cov < 2 ? 'neg' : 'warn'}">${fmt.n(s.cov, 1)} d</td><td class="r num"><b>${s.q} ${s.i.unit}</b></td><td class="muted">${s.i.supplier}</td><td class="r num">${s.lead} d</td><td class="r num">${fmt.brl0(s.value)}</td>
          <td class="r">${App.bought.has(s.i.id) ? '<span class="tag pos">Pedido enviado</span>' : `<button class="btn sm" data-action="approveOne" data-id="${s.i.id}">Aprovar</button>`}</td></tr>`).join('')}
        </tbody></table></div>
      </div>
      <div class="c-7 glass card">
        <div class="card-h"><h3>${ic('layers')} Cotação comparável${quotes.length ? ' · Polvo congelado (12 kg)' : ''}</h3></div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Fornecedor</th><th class="r">R$/kg</th><th class="r">Frete</th><th class="r">Total</th><th class="r">Prazo</th><th>Pagamento</th><th class="r">Qualidade</th><th></th></tr></thead><tbody>
          ${quotes.map(q => `<tr><td style="font-weight:500">${q.supplier} ${q === best ? '<span class="tag pos" style="margin-left:4px">Melhor custo total</span>' : ''}</td><td class="r num">${fmt.brl(q.price)}</td><td class="r num muted">${q.freight ? fmt.brl0(q.freight) : 'grátis'}</td><td class="r num"><b>${fmt.brl0(q.total)}</b></td><td class="r num">${q.lead} d</td><td class="muted">${q.cond}</td><td class="r num">${q.quality.toFixed(1)} ★</td><td><button class="btn sm ${q === best ? 'primary' : ''}" data-action="pickQuote" data-id="${q.supplier}">Escolher</button></td></tr>`).join('')}
        </tbody></table></div>
        <p class="muted" style="font-size:12px;margin:10px 0 0">Comparação considera preço, frete, prazo, condição de pagamento e histórico de qualidade — não só o menor preço.</p>
      </div>
      <div class="c-5 glass card">
        <div class="card-h"><h3>${ic('trend')} Histórico de preço${ph.length > 1 ? ' · Polvo' : ''}</h3>${ph.length > 1 ? '<span class="tag neg">+' + fmt.pct(ph[ph.length - 1] / ph[ph.length - 2] - 1) + ' no último pedido</span>' : ''}</div>
        ${ph.length > 1 ? charts.line({ h: 170, labels: ['dez', 'jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov'], yfmt: v => 'R$' + fmt.n(v, 0), series: [{ values: ph, color: 'var(--warn)', fill: true }], markers: [{ i: ph.length - 1, v: ph[ph.length - 1], label: 'R$ 118' }] }) : ''}
        <p class="muted" style="font-size:12px;margin:8px 0 0">${ph.length > 1 ? 'Alta de 20% em 12 meses. Impacto: margem do polvo grelhado caiu de 58% para 52%.' : 'O histórico aparece conforme as notas de compra forem lançadas.'}</p>
      </div>
      <div class="c-12 glass card">
        <div class="card-h"><h3>${ic('star')} Avaliação de fornecedores</h3>${UI.manageBtn('fornecedores', 'Gerenciar fornecedores')}</div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Fornecedor</th><th>Categoria</th><th>Nota geral</th><th class="r">Pontualidade</th><th class="r">Divergência</th><th class="r">Prazo médio</th></tr></thead><tbody>
          ${SUPPLIERS.slice().sort((a, b) => b.score - a.score).map(s => `<tr><td style="font-weight:500">${esc(s.name)}</td><td class="muted">${s.cat}</td><td style="min-width:160px"><div class="row"><div class="bar ${s.score >= 88 ? 'pos' : s.score >= 82 ? 'info' : 'warn'}" style="flex:1"><i style="width:${s.score}%"></i></div><span class="num" style="width:28px">${s.score}</span></div></td><td class="r num">${fmt.pct(s.onTime, 0)}</td><td class="r num ${s.divergence > .05 ? 'neg' : ''}">${fmt.pct(s.divergence, 0)}</td><td class="r num">${s.lead} d</td></tr>`).join('')}
        </tbody></table></div>
      </div>
    </div>`;
  },
});
Object.assign(App.actions, {
  approveOne: (el, id) => { App.bought.add(id); const i = INVENTORY.find(x => x.id === id); AUDIT.unshift({ t: fmt.time(new Date()), who: ROLES[App.state.role].name, what: 'Pedido de compra', obj: i.name, why: 'Sugestão automática', before: '—', after: 'Aprovado', ok: '—' }); App.toast('Pedido aprovado', `${i.name} · enviado a ${i.supplier}`, 'pos', 'truck'); App.rerender(); App.dock(); },
  approveAll: () => App.confirm({ title: 'Aprovar todas as sugestões', text: 'Pedidos acima de R$ 5.000 exigem aprovação do dono. Os demais serão enviados aos fornecedores agora, com registro na auditoria.', ok: 'Aprovar e enviar', onOk: () => { INVENTORY.filter(i => i.qty < i.min * 1.15).forEach(i => App.bought.add(i.id)); App.toast('Pedidos enviados', 'Fornecedores notificados · recebimentos agendados', 'pos', 'truck'); App.rerender(); App.dock(); } }),
  pickQuote: (el, s) => App.toast('Fornecedor escolhido', `${s} · pedido de 12 kg de polvo gerado para aprovação`, 'pos', 'check'),
  importXml: () => App.toast('Importação de XML', 'Arraste o XML da NF-e ou conecte o e-mail de notas · validação humana antes de lançar', 'info', 'upload'),
});


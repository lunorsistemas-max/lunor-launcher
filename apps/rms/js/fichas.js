/* =========================================================================
   FICHAS TÉCNICAS · UNIDADES E CONVERSÕES · CUSTO · BAIXA DE ESTOQUE POR VENDA
   - FICHAS: receita de cada prato (insumos, quantidades, rendimento, perdas).
   - Conversão só entre unidades compatíveis (massa↔massa, volume↔volume).
     ml↔g só com densidade cadastrada; "fatia", "colher" etc. só com conversão
     específica do insumo (ex.: "1 fatia = 20 g"). Nunca presume 1 ml = 1 g.
   - Custo: usa o custo cadastrado do insumo; sem custo ou sem conversão,
     marca pendência (não inventa valores).
   - Baixa: acontece UMA vez por venda concluída (PDV pago ou delivery
     entregue), com chave de idempotência; cancelamento depois da baixa estorna.
   ========================================================================= */
const FICHAS = [];       // fichas técnicas
const IMPORTACOES = [];  // registro das importações (sem o arquivo: só hash, origem e resultado)

const Fichas = (function () {
  'use strict';
  const r4 = n => Math.round(n * 10000) / 10000;
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\./g, '').trim();

  /* ---------- unidades ---------- */
  const U = {
    mg: { dim: 'massa', f: 0.001, nome: 'mg' }, g: { dim: 'massa', f: 1, nome: 'g' }, kg: { dim: 'massa', f: 1000, nome: 'kg' },
    ml: { dim: 'vol', f: 1, nome: 'ml' }, l: { dim: 'vol', f: 1000, nome: 'L' },
    un: { dim: 'un', nome: 'un' }, pct: { dim: 'pct', nome: 'pacote' }, cx: { dim: 'cx', nome: 'caixa' }, lata: { dim: 'lata', nome: 'lata' },
    garrafa: { dim: 'garrafa', nome: 'garrafa' }, saco: { dim: 'saco', nome: 'saco' }, bandeja: { dim: 'bandeja', nome: 'bandeja' },
    fatia: { dim: 'fatia', nome: 'fatia' }, porcao: { dim: 'porcao', nome: 'porção' }, colher_sopa: { dim: 'colher_sopa', nome: 'colher de sopa' },
    colher_cha: { dim: 'colher_cha', nome: 'colher de chá' }, xicara: { dim: 'xicara', nome: 'xícara' }, pitada: { dim: 'pitada', nome: 'pitada' },
    maco: { dim: 'maco', nome: 'maço' }, dente: { dim: 'dente', nome: 'dente' }, folha: { dim: 'folha', nome: 'folha' }, ramo: { dim: 'ramo', nome: 'ramo' },
  };
  const ALIAS = {
    miligrama: 'mg', miligramas: 'mg', grama: 'g', gramas: 'g', gr: 'g', grs: 'g', gm: 'g', quilo: 'kg', quilos: 'kg', kilo: 'kg', kilos: 'kg', kgs: 'kg', quilograma: 'kg', quilogramas: 'kg',
    mililitro: 'ml', mililitros: 'ml', l: 'l', lt: 'l', lts: 'l', litro: 'l', litros: 'l',
    u: 'un', und: 'un', unid: 'un', unidade: 'un', unidades: 'un', uni: 'un', pc: 'un', pcs: 'un', peca: 'un', pecas: 'un', gf: 'garrafa',
    pacote: 'pct', pacotes: 'pct', pct: 'pct', pcte: 'pct', caixa: 'cx', caixas: 'cx', cx: 'cx', latas: 'lata', garrafas: 'garrafa', sacos: 'saco', bandejas: 'bandeja', bdj: 'bandeja',
    fatias: 'fatia', fat: 'fatia', porcoes: 'porcao', 'porcao': 'porcao', colher: 'colher_sopa', colheres: 'colher_sopa', 'colher de sopa': 'colher_sopa', 'colheres de sopa': 'colher_sopa', cs: 'colher_sopa', 'c sopa': 'colher_sopa',
    'colher de cha': 'colher_cha', 'colheres de cha': 'colher_cha', cc: 'colher_cha', 'c cha': 'colher_cha', xicaras: 'xicara', xic: 'xicara', pitadas: 'pitada', macos: 'maco', dentes: 'dente', folhas: 'folha', ramos: 'ramo',
  };
  function unidade(u) { const k = norm(u).replace(/\s+/g, ' '); if (!k) return null; if (U[k]) return k; if (ALIAS[k]) return ALIAS[k]; const s = k.replace(/s$/, ''); return U[s] ? s : ALIAS[s] || null; }
  const nomeUn = u => { const k = unidade(u); return k ? U[k].nome : String(u || '—'); };
  const UNIDADES_CADASTRO = ['kg', 'g', 'L', 'ml', 'un', 'pct', 'cx', 'lata', 'garrafa', 'saco', 'bandeja', 'fatia', 'porção', 'maço', 'dente'];

  /* conversões específicas do insumo: texto "fatia=20 g; colher de sopa=15 g" */
  function convsDe(ins) {
    const out = {}; String((ins && ins.convTxt) || '').split(/[;\n]/).forEach(p => {
      const m = p.match(/^\s*(?:1\s+)?([a-zà-ú ]+?)\s*=\s*([\d.,]+)\s*([a-zà-ú ]+)\s*$/i); if (!m) return;
      const de = unidade(m[1]), para = unidade(m[3]), q = parseFloat(m[2].replace(',', '.')); if (de && para && q > 0) out[de] = { q, un: para };
    });
    return out;
  }
  /* converte qtd (unidade "de") para a unidade do insumo. null = não sabemos converter com segurança */
  function converter(qtd, de, para, ins) {
    const a = unidade(de), b = unidade(para); if (qtd == null || !isFinite(qtd) || !a || !b) return null;
    if (a === b) return qtd;
    const A = U[a], B = U[b];
    if (A.f && B.f && A.dim === B.dim) return r4(qtd * A.f / B.f);
    const cv = convsDe(ins);
    if (cv[a]) { const r = converter(qtd * cv[a].q, cv[a].un, b, Object.assign({}, ins, { convTxt: '' })); if (r != null) return r; }
    const dens = +(ins && ins.dens) || 0;   // g por ml
    if (dens > 0 && A.f && B.f) {
      if (A.dim === 'vol' && B.dim === 'massa') return r4(qtd * A.f * dens / B.f);
      if (A.dim === 'massa' && B.dim === 'vol') return r4(qtd * A.f / dens / B.f);
    }
    return null;
  }

  /* ---------- custo ---------- */
  function custoItem(it) {
    const ins = INVENTORY.find(i => i.id === it.insumoId);
    if (!ins) return { custo: null, pend: 'insumo não vinculado' };
    const q = converter(+it.qtd * (+it.fc > 0 ? +it.fc : 1), it.un, ins.unit, ins);
    if (q == null) return { custo: null, qIns: null, pend: `sem conversão de ${nomeUn(it.un)} para ${nomeUn(ins.unit)}` };
    if (!(+ins.cost > 0)) return { custo: null, qIns: q, pend: 'insumo sem custo cadastrado' };
    return { custo: Math.round(q * +ins.cost * 100) / 100, qIns: q, pend: '' };
  }
  function custo(f) {
    const linhas = (f.itens || []).map(it => Object.assign({ it }, custoItem(it)));
    const pend = linhas.filter(l => l.pend);
    const total = linhas.reduce((s, l) => s + (l.custo || 0), 0);
    const porc = +f.porcoes > 0 ? +f.porcoes : 1;
    return { linhas, total: Math.round(total * 100) / 100, porPorcao: Math.round(total / porc * 100) / 100, completo: !pend.length && linhas.length > 0, pendencias: pend.map(l => ({ insumoId: l.it.insumoId, motivo: l.pend })) };
  }
  const fichaDoProduto = pid => { const p = PRODUCTS.find(x => x.id === pid); return p && p.fichaId ? FICHAS.find(f => f.id === p.fichaId) : FICHAS.find(f => f.produtoId === pid); };

  /* ---------- baixa de estoque por venda (idempotente) ---------- */
  const ativo = () => !(CONFIG.estoqueCfg && CONFIG.estoqueCfg.baixaAuto === false);
  function jaBaixado(ref) { return STOCK_MOVES.some(m => m.ref === ref && m.tipo === 'baixa-venda' && !m.estornado); }
  /* linhas: [{pid, q}] · ref: chave única da venda (ex.: "pdv:abc", "dlv:id") */
  function baixarVenda(ref, linhas, quem) {
    const out = { ref, movimentos: 0, pendencias: [], ignorado: '' };
    if (!ref) { out.ignorado = 'sem referência'; return out; }
    if (!ativo()) { out.ignorado = 'baixa automática desligada'; return out; }
    if (jaBaixado(ref)) { out.ignorado = 'venda já baixada'; return out; }
    const consumo = {};   // insumoId → qtd na unidade do insumo
    (linhas || []).forEach(l => {
      const f = fichaDoProduto(l.pid); if (!f || !(+l.q > 0)) return;
      const porc = +f.porcoes > 0 ? +f.porcoes : 1;
      (f.itens || []).forEach(it => {
        const ins = INVENTORY.find(i => i.id === it.insumoId);
        if (!ins) { out.pendencias.push(`${esc(f.nome)}: insumo removido`); return; }
        const q = converter(+it.qtd * (+it.fc > 0 ? +it.fc : 1), it.un, ins.unit, ins);
        if (q == null) { out.pendencias.push(`${esc(f.nome)}: ${ins.name} sem conversão de ${nomeUn(it.un)} para ${nomeUn(ins.unit)}`); return; }
        consumo[ins.id] = (consumo[ins.id] || 0) + q / porc * +l.q;
      });
    });
    const em = Date.now();
    Object.keys(consumo).forEach(id => {
      const ins = INVENTORY.find(i => i.id === id); const q = r4(consumo[id]);
      ins.qty = Math.max(0, r4((+ins.qty || 0) - q)); ins.theo = Math.max(0, r4((+ins.theo || 0) - q));
      STOCK_MOVES.unshift({ id: 'mv' + em.toString(36) + Math.random().toString(36).slice(2, 6), tipo: 'baixa-venda', ref, insumoId: id, insumo: ins.name, qtd: -q, unit: ins.unit, custoUnit: +ins.cost || 0, custoTotal: -r4(q * (+ins.cost || 0)), em, por: quem || '' });
      out.movimentos++;
    });
    if (out.pendencias.length && typeof AUDIT !== 'undefined') AUDIT.unshift({ t: fmt.time(new Date()), who: quem || 'Sistema', what: 'Baixa por ficha com pendência', obj: ref, why: out.pendencias.slice(0, 3).join(' · '), before: '—', after: '—', ok: '—' });
    return out;
  }
  function estornarVenda(ref, quem) {
    const movs = STOCK_MOVES.filter(m => m.ref === ref && m.tipo === 'baixa-venda' && !m.estornado);
    const em = Date.now();
    movs.forEach(m => {
      const ins = INVENTORY.find(i => i.id === m.insumoId); m.estornado = em;
      if (ins) { ins.qty = r4((+ins.qty || 0) - m.qtd); ins.theo = r4((+ins.theo || 0) - m.qtd); }
      STOCK_MOVES.unshift({ id: 'mv' + em.toString(36) + Math.random().toString(36).slice(2, 6), tipo: 'estorno-venda', ref, insumoId: m.insumoId, insumo: m.insumo, qtd: -m.qtd, unit: m.unit, custoUnit: m.custoUnit, custoTotal: -m.custoTotal, em, por: quem || '' });
    });
    return movs.length;
  }

  /* ---------- interface: lista e editor de fichas ---------- */
  const brl = v => fmt.brl(v);
  function abrirLista() {
    const paint = () => FICHAS.length ? `<div class="list">${FICHAS.map(f => { const c = custo(f); const p = PRODUCTS.find(x => x.id === f.produtoId);
      return `<div class="li clickable" data-ficha="${f.id}"><span class="li-ic violet">${ic('book')}</span><div class="li-main"><div class="li-t">${esc(f.nome)}</div><div class="li-s">${f.itens.length} insumos · ${p ? 'vende como ' + esc(p.name) : 'sem produto vinculado'} · ${+f.porcoes > 1 ? f.porcoes + ' porções' : '1 porção'}</div></div>
        <div style="text-align:right"><b class="num">${c.completo ? brl(c.porPorcao) : '—'}</b><div class="li-s">${c.completo ? 'por porção' : c.pendencias.length + ' pendência(s)'}</div></div></div>`; }).join('')}</div>`
      : `<div class="empty"><span class="serif">Nenhuma ficha técnica</span>Use o Cadastro inteligente para criar a partir de uma foto ou documento.</div>`;
    App.modal({ title: 'Fichas técnicas', body: `<div id="fiLista">${paint()}</div>`,
      foot: `<button class="btn ghost" data-action="close">Fechar</button><button class="btn primary" data-action="iaInsumos">${ic('sparkles')} Cadastro inteligente</button>`,
      onMount: m => { m.onclick = e => { const t = e.target.closest('[data-ficha]'); if (t) { App.closeOverlay(); abrirFicha(t.dataset.ficha); } }; } });
  }
  function abrirFicha(id) {
    const f = FICHAS.find(x => x.id === id); if (!f) return;
    const c = custo(f); const p = PRODUCTS.find(x => x.id === f.produtoId);
    App.modal({ title: esc(f.nome), body: `
      <div class="row wrap" style="gap:8px;margin-bottom:10px"><span class="tag">${+f.porcoes > 0 ? f.porcoes + ' porção(ões)' : 'rendimento não informado'}</span>${f.rendimento && f.rendimento.qtd ? `<span class="tag">rende ${f.rendimento.qtd} ${esc(nomeUn(f.rendimento.un))}</span>` : ''}${f.pesoPorcao ? `<span class="tag">${f.pesoPorcao} g/porção</span>` : ''}<span class="tag ${p ? 'pos' : 'warn'}">${p ? 'Produto: ' + esc(p.name) : 'Sem produto vinculado'}</span></div>
      <div class="table-wrap"><table class="table"><thead><tr><th>Insumo</th><th class="r">Qtd.</th><th>Un.</th><th class="r">FC</th><th class="r">Custo</th></tr></thead><tbody>
      ${c.linhas.map(l => { const ins = INVENTORY.find(i => i.id === l.it.insumoId) || {}; return `<tr><td>${esc(ins.name || '—')}</td><td class="r num">${fmt.n(+l.it.qtd, 3).replace(/,?0+$/, '')}</td><td>${esc(nomeUn(l.it.un))}</td><td class="r num">${+l.it.fc > 0 ? l.it.fc : '—'}</td><td class="r num">${l.custo != null ? brl(l.custo) : `<span class="warn" title="${esc(l.pend)}">pendente</span>`}</td></tr>`; }).join('')}
      </tbody></table></div>
      <div class="row between" style="margin-top:12px"><span class="muted">Custo total da receita</span><b class="num">${c.completo ? brl(c.total) : brl(c.total) + ' (parcial)'}</b></div>
      <div class="row between"><span class="muted">Custo por porção</span><b class="num">${c.completo ? brl(c.porPorcao) : '—'}</b></div>
      ${c.pendencias.length ? `<div class="warn" style="font-size:12.5px;margin-top:8px">${c.pendencias.map(x => esc((INVENTORY.find(i => i.id === x.insumoId) || {}).name || 'Insumo') + ': ' + esc(x.motivo)).join('<br>')}</div>` : ''}
      ${f.preparo ? `<div style="margin-top:12px"><b style="font-size:13px">Modo de preparo</b><p class="muted" style="white-space:pre-wrap;font-size:13px">${esc(f.preparo)}</p></div>` : ''}
      ${f.obs ? `<p class="muted" style="font-size:12.5px">${esc(f.obs)}</p>` : ''}`,
      foot: `<button class="btn ghost" data-action="close">Fechar</button>${p && c.completo && Math.abs((+p.cost || 0) - c.porPorcao) > .005 ? `<button class="btn" id="fiCusto">Atualizar custo do produto para ${brl(c.porPorcao)}</button>` : ''}<button class="btn" id="fiExcluir">${ic('x')} Excluir ficha</button>`,
      onMount: m => {
        const b = m.querySelector('#fiCusto'); if (b) b.onclick = () => App.confirm({ title: 'Atualizar custo?', text: `${p.name}: de ${brl(+p.cost || 0)} para ${brl(c.porPorcao)} (custo por porção da ficha).`, ok: 'Atualizar', onOk: () => { const antes = +p.cost || 0; p.cost = c.porPorcao; AUDIT.unshift({ t: fmt.time(new Date()), who: App.user().name, what: 'Custo do produto pela ficha', obj: p.name, why: 'Ficha técnica', before: brl(antes), after: brl(p.cost), ok: '—' }); Store.save(); App.toast('Custo atualizado', p.name, 'pos', 'check'); } });
        m.querySelector('#fiExcluir').onclick = () => App.confirm({ title: 'Excluir ficha técnica?', text: 'Os insumos continuam cadastrados. Vendas futuras deste produto não baixarão estoque até haver outra ficha.', ok: 'Excluir', kind: 'neg', onOk: () => { const i = FICHAS.indexOf(f); if (i >= 0) FICHAS.splice(i, 1); PRODUCTS.forEach(x => { if (x.fichaId === f.id) delete x.fichaId; }); Store.save(); App.toast('Ficha excluída', f.nome, 'info', 'x'); } });
      } });
  }
  App.actions.fichasAbrir = () => abrirLista();

  return { U, unidade, nomeUn, converter, convsDe, custo, custoItem, fichaDoProduto, baixarVenda, estornarVenda, jaBaixado, abrirLista, abrirFicha, norm, UNIDADES_CADASTRO };
})();
window.Fichas = Fichas;

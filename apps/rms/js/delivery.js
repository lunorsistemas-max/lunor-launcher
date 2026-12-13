/* =========================================================================
   CENTRAL DE DELIVERY (RMS Order) — gestão completa da operação de pedidos.

   Substitui a tela "Delivery" antiga mantendo os MESMOS registros
   (DELIVERY, DRIVERS, STORES) e usando os cadastros que já existem:
   produtos e categorias (PRODUCTS/CATEGORIES), clientes (CUSTOMERS),
   estoque (INVENTORY), caixa (CASH), contas a receber (FIN.receivables)
   e cozinha (ORDERS/KDS). Nada é cadastrado em paralelo: o cardápio
   digital edita os mesmos produtos do restante do sistema.

   Persistência: tudo vai para o Store (mesma base de todo o RMS).
   Cada pedido e cada configuração ficam vinculados à unidade (loja),
   já no formato das tabelas de nuvem da próxima etapa.
   ========================================================================= */
window.DLV = window.DLV || { v: 1, adicionais: [], lojas: {}, permissoes: null };

(function () {
  'use strict';

  /* ---------------------------------------------------------------- utilidades */
  const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  const r2 = v => Math.round((+v || 0) * 100) / 100;
  const uidD = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const isoDia = (d = new Date()) => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); };
  const slug = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  const hhmm = t => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const dataHora = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const brl = v => fmt.brl(+v || 0);
  const minDe = hm => { const [h, m] = String(hm || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  const quem = () => { try { return App.user().name; } catch (e) { return 'Sistema'; } };
  const soma = (arr, f) => arr.reduce((s, x) => s + (+f(x) || 0), 0);
  const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  function setPath(o, p, v) { const ks = p.split('.'); let a = o; ks.slice(0, -1).forEach(k => { if (a[k] == null) a[k] = {}; a = a[k]; }); a[ks[ks.length - 1]] = v; }

  /* ---------------------------------------------------------------- catálogos de rótulos */
  const AREAS_DC = [
    ['visao', 'Visão geral', 'home'],
    ['pedidos', 'Gerenciamento de pedidos', 'receipt'],
    ['cardapio', 'Cardápio digital', 'book'],
    ['loja', 'RMS Order — Minha loja', 'bag'],
    ['entrega', 'Entrega e retirada', 'bike'],
    ['pagamentos', 'Pagamentos', 'card'],
    ['promocoes', 'Promoções e cupons', 'gift'],
    ['horarios', 'Horários de funcionamento', 'clock'],
    ['clientes', 'Clientes', 'heart'],
    ['relatorios', 'Relatórios', 'trend'],
    ['config', 'Configurações', 'sliders'],
  ];
  const TODAS = AREAS_DC.map(a => a[0]);
  const PERM_PADRAO = {
    gerente: TODAS.filter(a => a !== 'config'),
    caixa: ['visao', 'pedidos', 'pagamentos', 'clientes'],
    financeiro: ['visao', 'pagamentos', 'relatorios'],
    entregador: ['pedidos'],
  };
  const ST = {
    novo: ['Novo · aguardando aceite', 'warn'], recebido: ['Aceito', 'info'], preparo: ['Em preparo', 'info'],
    pronto: ['Pronto', 'pos'], rota: ['Em rota', 'violet'], entregue: ['Concluído', 'pos'],
    cancelado: ['Cancelado', 'neg'], recusado: ['Recusado', 'neg'],
  };
  const ATIVOS = ['novo', 'recebido', 'preparo', 'pronto', 'rota'];
  const ORIGENS = {
    rms_order: ['RMS Order', 'o-rms', 'sparkles'],
    tradicional: ['Delivery tradicional', 'o-trad', 'phone'],
    qrcode: ['QR Code', 'o-qr', 'qr'],
  };
  // Sistema próprio: pedidos chegam só pelos canais da casa (sem marketplaces).
  const MODS = { entrega: ['Entrega', 'bike'], retirada: ['Retirada', 'bag'], mesa: ['Consumo no local', 'table'] };
  const PAGS = { pix: 'Pix', credito: 'Crédito', debito: 'Débito', dinheiro: 'Dinheiro', vr: 'Vale-refeição', pdv: 'Pago no PDV' };
  const PERIODOS = [['hoje', 'Hoje'], ['ontem', 'Ontem'], ['7d', '7 dias'], ['30d', '30 dias'], ['mes', 'Este mês'], ['custom', 'Período']];

  /* ---------------------------------------------------------------- configuração por loja (unidade) */
  function lojaPadrao() {
    const emb = (typeof INVENTORY !== 'undefined' && INVENTORY.find(i => /embalagem/i.test(i.name))) || {};
    return {
      loja: { nome: CONFIG.restaurant, descricao: '', telefone: '', whatsapp: '', endereco: '', cor: '#7a55c9', logo: '', capa: '', slug: slug(CONFIG.restaurant + ' ' + (CONFIG.unit || '')), site: '' },
      config: {
        aceiteAuto: false, tempoPreparo: 25, alertaAtraso: 40, som: true, exigirTelefone: true, permitirObs: true,
        motivosRecusa: ['Fora da área de entrega', 'Item indisponível', 'Loja sem capacidade no momento', 'Pedido suspeito'],
        motivosCancel: ['Cliente desistiu', 'Endereço não localizado', 'Item em falta', 'Atraso na entrega', 'Pagamento não confirmado'],
        embalagem: { insumo: emb.id || '', qtd: 1 },
      },
      entrega: {
        entrega: true, retirada: true, mesa: true, pedidoMinimo: 30, freteGratis: 0, taxaPadrao: 8.9, tempoEntrega: 40, tempoRetirada: 20,
        zonas: [
          { id: 'z1', nome: 'Centro', taxa: 6.9, tempo: 30, on: true },
          { id: 'z2', nome: 'Jardins', taxa: 8.9, tempo: 40, on: true },
          { id: 'z3', nome: 'Vila Nova', taxa: 9.9, tempo: 45, on: true },
          { id: 'z4', nome: 'Orla', taxa: 11.9, tempo: 50, on: true },
        ],
      },
      pagamentos: { metodos: { pix: true, credito: true, debito: true, dinheiro: true, vr: false }, troco: true, online: false, pix: { chave: '', nome: CONFIG.restaurant, cidade: '' } },
      horarios: { dias: DIAS.map(() => ({ aberto: true, ini: '11:30', fim: '23:30' })), excecoes: [], pausa: 0 },
      cupons: [{ id: 'cp-bemvindo', codigo: 'BEMVINDO10', tipo: 'pct', valor: 10, minimo: 50, validade: '', limite: 0, usos: 0, on: true, desc: '10% de boas-vindas' }],
      promocoes: [],
    };
  }
  function mergeDef(o, d) {
    Object.keys(d).forEach(k => {
      if (o[k] === undefined) o[k] = JSON.parse(JSON.stringify(d[k]));
      else if (d[k] && typeof d[k] === 'object' && !Array.isArray(d[k]) && o[k] && typeof o[k] === 'object' && !Array.isArray(o[k])) mergeDef(o[k], d[k]);
    });
    return o;
  }
  const _conferida = {};
  function lc() {
    if (!DLV.lojas || typeof DLV.lojas !== 'object') DLV.lojas = {};
    const u = CONFIG.unit || 'Principal';
    if (!DLV.lojas[u]) DLV.lojas[u] = lojaPadrao();
    else if (!_conferida[u]) mergeDef(DLV.lojas[u], lojaPadrao());
    _conferida[u] = true;
    return DLV.lojas[u];
  }
  function permissoes() { if (!DLV.permissoes) DLV.permissoes = JSON.parse(JSON.stringify(PERM_PADRAO)); return DLV.permissoes; }
  function pode(area, role = App.state.role) { if (role === 'dono') return true; const p = permissoes()[role]; return !!(p && p.includes(area)); }
  function exigir(area) { if (pode(area)) return true; App.toast('Acesso restrito', `Seu cargo não pode alterar “${(AREAS_DC.find(a => a[0] === area) || [, area])[1]}”.`, 'warn', 'lock'); return false; }
  function aplicarAcesso() {
    const p = permissoes();
    Object.keys(p).forEach(role => { const acc = App.ACCESS[role]; if (Array.isArray(acc) && p[role].length && !acc.includes('delivery')) acc.push('delivery'); });
  }

  /* exemplos de adicionais (editáveis) — só na primeira vez */
  if (!DLV._semente) {
    DLV.adicionais = [
      { id: 'g-ponto', nome: 'Ponto da carne', min: 1, max: 1, opcoes: [{ id: 'o-mp', nome: 'Mal passado', preco: 0, on: true }, { id: 'o-ap', nome: 'Ao ponto', preco: 0, on: true }, { id: 'o-bp', nome: 'Bem passado', preco: 0, on: true }] },
      { id: 'g-burger', nome: 'Turbine seu hambúrguer', min: 0, max: 3, opcoes: [{ id: 'o-bacon', nome: 'Bacon', preco: 6, on: true }, { id: 'o-queijo', nome: 'Queijo extra', preco: 5, on: true }, { id: 'o-ovo', nome: 'Ovo', preco: 4, on: true }] },
      { id: 'g-molho', nome: 'Molhos', min: 0, max: 2, opcoes: [{ id: 'o-chimi', nome: 'Chimichurri', preco: 0, on: true }, { id: 'o-aioli', nome: 'Aioli da casa', preco: 3, on: true }] },
    ];
    DLV._semente = 1;
  }

  /* ---------------------------------------------------------------- pedidos: normalização e acesso */
  function normalizar(d) {
    if (d.v === 2) return d;
    const ch = d.channel || 'Próprio';
    d.criadoEm = d.criadoEm || (Date.now() - (+d.placed || 0) * 60000);
    d.origem = d.origem || 'tradicional';
    d.canalDetalhe = d.canalDetalhe || (ch === 'Retirada' ? 'Balcão' : 'Telefone');
    d.modalidade = d.modalidade || (ch === 'Retirada' ? 'retirada' : 'entrega');
    d.linhas = Array.isArray(d.linhas) ? d.linhas : [];
    d.subtotal = d.subtotal != null ? d.subtotal : (+d.total || 0);
    d.taxaEntrega = d.taxaEntrega || 0; d.desconto = d.desconto || 0; d.total = +d.total || 0;
    d.pagamento = d.pagamento || { metodo: 'dinheiro', status: d.stage === 'entregue' ? 'pago' : 'pendente' };
    d.eventos = Array.isArray(d.eventos) ? d.eventos : [{ st: d.stage, em: d.criadoEm, por: 'registro anterior' }];
    if (!d.endereco && d.zone && d.zone !== 'Balcão') d.endereco = { bairro: d.zone };
    if (d.lancado == null) d.lancado = d.stage === 'entregue';
    d.loja = d.loja || CONFIG.unit;
    d.legado = d.legado != null ? d.legado : true;
    d.v = 2;
    return d;
  }
  const normalizarTodos = () => DELIVERY.forEach(normalizar);
  const daLoja = d => (d.loja || CONFIG.unit) === CONFIG.unit;
  const pedidos = () => DELIVERY.map(normalizar).filter(daLoja);
  const achar = id => DELIVERY.find(x => x.id === id);

  function proximoCodigo() {
    const nums = [...ORDERS, ...DELIVERY].map(x => +String(x.code || '').replace(/\D/g, '') || 0);
    ORDER_SEQ = Math.max(ORDER_SEQ, ...nums) + 1;
    return '#' + ORDER_SEQ;
  }

  /* ---------------------------------------------------------------- preço, promoções e cupons */
  function promoAtiva(pid, t = Date.now()) {
    const d = new Date(t), dow = d.getDay(), hoje = isoDia(d);
    return lc().promocoes.find(p => p.on && (p.produtos || []).includes(pid) && (!p.dias || !p.dias.length || p.dias.includes(dow)) && (!p.ini || hoje >= p.ini) && (!p.fim || hoje <= p.fim)) || null;
  }
  function precoBase(p) { const promo = promoAtiva(p.id); const base = +p.price || 0; return { base, final: promo ? r2(base * (1 - (+promo.pct || 0) / 100)) : base, promo }; }
  const gruposDe = p => (p.grupos || []).map(g => DLV.adicionais.find(x => x.id === g)).filter(Boolean);
  const produtosDlv = () => PRODUCTS.filter(p => p.dlv !== false);

  /* Recalcula as linhas a partir do cadastro (nunca confia em preço vindo de fora).
     Entrada: [{pid, q, ad:[optionId], obs}] → linhas com preço congelado. */
  function precificar(entrada) {
    const out = [], erros = [];
    entrada.forEach(e => {
      const p = PRODUCTS.find(x => x.id === e.pid);
      if (!p) { erros.push('Produto removido do cardápio'); return; }
      if (p.on === false || p.dlv === false) { erros.push(`${esc(p.name)} está indisponível`); return; }
      const q = Math.max(1, Math.floor(+e.q || 1));
      const pb = precoBase(p);
      const adicionais = [];
      gruposDe(p).forEach(g => {
        const escolhidos = g.opcoes.filter(o => o.on !== false && (e.ad || []).includes(o.id));
        if (escolhidos.length < (+g.min || 0)) erros.push(`${esc(p.name)}: escolha ${g.min} em “${esc(g.nome)}”`);
        if (+g.max > 0 && escolhidos.length > +g.max) erros.push(`${esc(p.name)}: máximo ${g.max} em “${esc(g.nome)}”`);
        // "maior": cobra só a opção mais cara do grupo (ex.: pizza meio a meio); "soma": todas
        const maior = g.cobranca === 'maior' ? Math.max(0, ...escolhidos.map(o => +o.preco || 0)) : null;
        escolhidos.forEach(o => adicionais.push({ grupo: g.nome, id: o.id, nome: o.nome, preco: maior == null ? (+o.preco || 0) : (o === escolhidos.find(x => (+x.preco || 0) === maior) ? maior : 0) }));
      });
      const preco = r2(pb.final + soma(adicionais, a => a.preco));
      out.push({ pid: p.id, nome: p.name, q, base: pb.base, promoPct: pb.promo ? +pb.promo.pct : 0, adicionais, preco, obs: String(e.obs || '').slice(0, 140) });
    });
    return { linhas: out, erros };
  }
  function validarCupom(cod, sub) {
    const c = lc().cupons.find(x => String(x.codigo).toUpperCase() === String(cod || '').trim().toUpperCase());
    if (!c) return { erro: 'Cupom não encontrado' };
    if (!c.on) return { erro: 'Cupom inativo' };
    if (c.validade && isoDia() > c.validade) return { erro: 'Cupom vencido' };
    if (+c.limite > 0 && (+c.usos || 0) >= +c.limite) return { erro: 'Limite de usos do cupom atingido' };
    if (sub < (+c.minimo || 0)) return { erro: `Cupom válido a partir de ${brl(c.minimo)}` };
    return { ok: true, c };
  }
  function calcular({ linhas, modalidade, zonaId, cupom }) {
    const L = lc(); const sub = r2(soma(linhas, l => l.preco * l.q));
    let taxa = 0;
    if (modalidade === 'entrega') {
      const z = L.entrega.zonas.find(x => x.id === zonaId);
      taxa = z ? +z.taxa : +L.entrega.taxaPadrao;
      if (+L.entrega.freteGratis > 0 && sub >= +L.entrega.freteGratis) taxa = 0;
    }
    let desconto = 0, cupomOk = null, cupomErro = null;
    if (cupom) {
      const v = validarCupom(cupom, sub);
      if (v.ok) { cupomOk = v.c; desconto = v.c.tipo === 'pct' ? r2(sub * (+v.c.valor || 0) / 100) : v.c.tipo === 'valor' ? Math.min(sub, +v.c.valor || 0) : taxa; }
      else cupomErro = v.erro;
    }
    const total = Math.max(0, r2(sub + taxa - desconto));
    const minimoOk = modalidade !== 'entrega' || sub >= (+L.entrega.pedidoMinimo || 0);
    return { sub, taxa: r2(taxa), desconto: r2(desconto), total, cupomOk, cupomErro, minimoOk };
  }
  const metodosAtivos = () => Object.entries(lc().pagamentos.metodos).filter(([, on]) => on).map(([k]) => k);

  /* ---------------------------------------------------------------- horários */
  function statusLoja(t = new Date()) {
    const H = lc().horarios;
    if (H.pausa === -1) return { aberta: false, txt: 'Fechada manualmente', pausa: true };
    if (H.pausa && H.pausa > t.getTime()) return { aberta: false, txt: 'Pausada até ' + hhmm(H.pausa), pausa: true };
    const now = t.getHours() * 60 + t.getMinutes(), dow = t.getDay();
    const ex = (H.excecoes || []).find(e => e.data === isoDia(t));
    if (ex && ex.fechado) return { aberta: false, txt: 'Fechada hoje' + (ex.nota ? ' · ' + ex.nota : '') };
    const hoje = ex && !ex.fechado && ex.ini ? { aberto: true, ini: ex.ini, fim: ex.fim } : H.dias[dow];
    const ontem = H.dias[(dow + 6) % 7];
    if (hoje && hoje.aberto) {
      const a = minDe(hoje.ini), b = minDe(hoje.fim);
      if (b > a ? (now >= a && now < b) : now >= a) return { aberta: true, txt: 'Aberta · fecha às ' + hoje.fim };
      if (hoje.ini2 && hoje.fim2) {   // 2º turno (ex.: almoço e jantar)
        const a2 = minDe(hoje.ini2), b2 = minDe(hoje.fim2);
        if (b2 > a2 ? (now >= a2 && now < b2) : now >= a2) return { aberta: true, txt: 'Aberta · fecha às ' + hoje.fim2 };
        if (now >= b && now < a2) return { aberta: false, txt: 'Fechada · abre hoje às ' + hoje.ini2 };
      }
    }
    if (ontem && ontem.aberto && minDe(ontem.fim) <= minDe(ontem.ini) && now < minDe(ontem.fim)) return { aberta: true, txt: 'Aberta · fecha às ' + ontem.fim };
    for (let k = 0; k < 8; k++) {
      const dd = H.dias[(dow + k) % 7];
      if (!dd || !dd.aberto) continue;
      if (k === 0 && now < minDe(dd.ini)) return { aberta: false, txt: 'Fechada · abre hoje às ' + dd.ini };
      if (k > 0) return { aberta: false, txt: `Fechada · abre ${k === 1 ? 'amanhã' : DIAS[(dow + k) % 7].toLowerCase()} às ${dd.ini}` };
    }
    return { aberta: false, txt: 'Fechada · sem horário cadastrado' };
  }

  /* ---------------------------------------------------------------- ciclo de vida do pedido */
  const origemCozinha = d => d.origem === 'rms_order' ? 'RMS Order' : d.origem === 'qrcode' ? 'QR Mesa' : d.modalidade === 'retirada' ? 'Retirada' : 'Delivery próprio';
  const refCozinha = d => d.modalidade === 'mesa' ? `Mesa ${d.mesa || '?'}` : `${d.modalidade === 'retirada' ? 'Retirada' : 'Entrega'} · ${String(d.customer || 'Cliente').split(' ')[0]}`;
  const notaLinha = l => [l.adicionais.map(a => a.nome).join(', '), l.obs].filter(Boolean).join(' · ');

  function enviarCozinha(d) {
    const itens = d.linhas.filter(l => PRODUCTS.some(p => p.id === l.pid));
    if (!itens.length || d.orderId) return;
    const o = makeOrder(origemCozinha(d), refCozinha(d), itens.map(l => [l.pid, l.q, notaLinha(l)]), 0, { code: d.code, dlvId: d.id });
    d.orderId = o.id;
  }
  function tirarDaCozinha(d) { if (!d.orderId) return; const i = ORDERS.findIndex(o => o.id === d.orderId); if (i >= 0) ORDERS.splice(i, 1); }
  function liberarEntregador(d) { if (!d.driver) return; const dr = DRIVERS.find(x => x.name === d.driver); if (dr && dr.status === 'em rota') dr.status = 'disponível'; }

  function mudarStage(d, st, nota) {
    const antes = d.stage;
    d.stage = st;
    d.eventos.push({ st, em: Date.now(), por: quem(), nota: nota || '' });
    if (st === 'pronto' && d.orderId) { const o = ORDERS.find(x => x.id === d.orderId); if (o) o.status = 'pronto'; }
    if (st === 'entregue') { if (d.driver) { const dr = DRIVERS.find(x => x.name === d.driver); if (dr) { dr.status = 'disponível'; dr.today = (+dr.today || 0) + 1; } } lancar(d); }
    if ((st === 'cancelado' || st === 'recusado') && d.baixaRef && window.Fichas) { Fichas.estornarVenda(d.baixaRef, quem()); d.baixaRef = ''; }
    if (st === 'cancelado' || st === 'recusado') {
      tirarDaCozinha(d); liberarEntregador(d);
      if (d.cupom) { const c = lc().cupons.find(x => x.codigo === d.cupom); if (c && c.usos > 0) c.usos--; }
    }
    feed(st === 'cancelado' || st === 'recusado' ? 'alert' : 'bike', `${d.code} · ${ST[st][0]}${nota ? ' · ' + nota : ''}`, st === 'cancelado' || st === 'recusado' ? 'neg' : '');
    AUDIT.unshift({ t: fmt.time(new Date()), who: quem(), what: 'Delivery · status', obj: `${d.code} · ${d.customer || ''}`, why: nota || '—', before: (ST[antes] || [antes])[0], after: ST[st][0], ok: '—' });
  }

  /* Lança no financeiro, no estoque e no CRM uma única vez, ao concluir. */
  function lancar(d) {
    if (d.lancado || d.teste) return;
    d.lancado = true;
    if (d.finPdv) return; // cobrado pelo PDV: o PDV já lança
    TODAY.revenue = r2(TODAY.revenue + d.total); TODAY.orders++;
    const k = { pix: 'pix', credito: 'credito', debito: 'debito', dinheiro: 'dinheiro', vr: 'voucher' }[d.pagamento.metodo];
    if (k && CASH.sales) CASH.sales[k] = r2((+CASH.sales[k] || 0) + d.total);
    if (d.pagamento.status !== 'pago') { d.pagamento.status = 'pago'; d.pagamento.em = Date.now(); }
    d.linhas.forEach(l => { const p = PRODUCTS.find(x => x.id === l.pid); if (p) p.sold = (+p.sold || 0) + l.q; });
    // baixa dos insumos pela ficha técnica: só na conclusão, uma única vez por pedido
    try { if (window.Fichas) { const b = Fichas.baixarVenda('dlv:' + d.id, d.linhas.map(l => ({ pid: l.pid, q: l.q })), quem()); if (b.movimentos) d.baixaRef = b.ref; } } catch (e) { console.error('baixa', e); }
    const emb = lc().config.embalagem;
    if (d.modalidade !== 'mesa' && emb && emb.insumo) {
      const i = INVENTORY.find(x => x.id === emb.insumo);
      if (i) { const q = +emb.qtd || 0; i.qty = Math.max(0, r2(i.qty - q)); i.theo = Math.max(0, r2((+i.theo || i.qty) - q)); }
    }
    const c = d.clienteId && CUSTOMERS.find(x => x.id === d.clienteId);
    if (c) { c.visits = (+c.visits || 0) + 1; c.spend = r2((+c.spend || 0) + d.total); c.ltv = r2((+c.ltv || 0) + d.total); c.last = 0; c.pts = (+c.pts || 0) + Math.floor(d.total); }
    feed('cash', `${d.code} concluído · ${brl(d.total)} · ${PAGS[d.pagamento.metodo] || d.pagamento.metodo}`);
  }

  function aceitar(d, min) {
    const m = Math.max(1, +min || lc().config.tempoPreparo);
    d.tempoPreparo = m; d.previsto = Date.now() + m * 60000;
    mudarStage(d, 'preparo', `Aceito · preparo em ${m} min`);
    enviarCozinha(d);
  }

  /* Porta de entrada única de pedidos — manual, PDV, testes e (na próxima etapa) a nuvem. */
  function criarPedido(p) {
    const L = lc();
    const pr = precificar(p.itens || []);
    if (pr.erros.length) throw new Error(pr.erros[0]);
    if (!pr.linhas.length) throw new Error('Adicione ao menos um item');
    if (!L.entrega[p.modalidade]) throw new Error(`A modalidade “${MODS[p.modalidade][0]}” está desativada`);
    if (p.origem === 'rms_order' || p.origem === 'qrcode') { const s = statusLoja(); if (!s.aberta) throw new Error(`Loja online indisponível — ${s.txt}. Pedidos por telefone e balcão continuam liberados.`); }
    const calc = calcular({ linhas: pr.linhas, modalidade: p.modalidade, zonaId: p.zonaId, cupom: p.cupom });
    if (p.cupom && calc.cupomErro) throw new Error(calc.cupomErro);
    if (!calc.minimoOk) throw new Error(`Pedido mínimo para entrega: ${brl(L.entrega.pedidoMinimo)}`);
    const tel = String(p.cliente.telefone || '').trim();
    if (L.config.exigirTelefone && p.modalidade !== 'mesa' && !tel) throw new Error('Informe o telefone do cliente');
    if (p.modalidade === 'entrega' && (!p.end || !String(p.end.rua || '').trim() || !String(p.end.numero || '').trim())) throw new Error('Informe rua e número para a entrega');
    if (p.modalidade === 'mesa' && !String(p.mesa || '').trim()) throw new Error('Informe o número da mesa');
    const metodo = p.pagamento.metodo;
    if (!metodosAtivos().includes(metodo)) throw new Error('Forma de pagamento não habilitada');

    return Store.tx(() => {
      // cliente: reaproveita o cadastro existente (por id ou telefone); cria se for novo
      let c = (p.cliente.id && CUSTOMERS.find(x => x.id === p.cliente.id)) || (tel && CUSTOMERS.find(x => String(x.phone || '').replace(/\D/g, '') === tel.replace(/\D/g, '')));
      const nome = String(p.cliente.nome || '').trim();
      if (!c && nome) {
        c = { id: uidD('c'), name: nome, phone: tel, tier: 'Bronze', visits: 0, spend: 0, last: 0, freq: 0, ltv: 0, nps: null, channel: p.modalidade === 'retirada' ? 'Retirada' : 'Delivery próprio', prefs: [], risk: 'baixo', pts: 0, enderecos: [], origem: 'delivery' };
        CUSTOMERS.push(c);
      }
      if (c) {
        if (tel && !c.phone) c.phone = tel;
        if (p.modalidade === 'entrega' && p.end) {
          c.enderecos = Array.isArray(c.enderecos) ? c.enderecos : [];
          const chave = e => `${e.rua}|${e.numero}`.toLowerCase();
          if (!c.enderecos.some(e => chave(e) === chave(p.end))) c.enderecos.unshift({ ...p.end, zonaId: p.zonaId || '' });
        }
      }
      const z = L.entrega.zonas.find(x => x.id === p.zonaId);
      const d = {
        v: 2, id: uidD('d'), code: proximoCodigo(), loja: CONFIG.unit, criadoEm: Date.now(),
        origem: p.origem, canalDetalhe: p.canal || '', teste: !!p.teste,
        modalidade: p.modalidade, mesa: p.modalidade === 'mesa' ? String(p.mesa).trim() : '',
        clienteId: c ? c.id : '', customer: c ? c.name : (nome || (p.modalidade === 'mesa' ? `Mesa ${p.mesa}` : 'Cliente')), telefone: tel,
        endereco: p.modalidade === 'entrega' ? { ...p.end } : null, zonaId: p.modalidade === 'entrega' ? (p.zonaId || '') : '',
        linhas: pr.linhas, subtotal: calc.sub, taxaEntrega: calc.taxa, desconto: calc.desconto, cupom: calc.cupomOk ? calc.cupomOk.codigo : '', total: calc.total,
        pagamento: { metodo, status: p.pagamento.pago ? 'pago' : 'pendente', troco: metodo === 'dinheiro' ? (+p.pagamento.troco || 0) : 0 },
        obs: String(p.obs || '').slice(0, 300), stage: 'novo', eventos: [{ st: 'novo', em: Date.now(), por: p.teste ? 'Pedido de teste' : (p.origem === 'tradicional' ? quem() : ORIGENS[p.origem][0]) }],
        lancado: false,
        // campos do modelo antigo (compatibilidade com telas e ações anteriores)
        channel: p.modalidade === 'retirada' ? 'Retirada' : 'Próprio',
        items: soma(pr.linhas, l => l.q), zone: p.modalidade === 'entrega' ? (z ? z.nome : (p.end.bairro || '—')) : p.modalidade === 'retirada' ? 'Balcão' : `Mesa ${p.mesa}`,
        km: 0, driver: null, eta: p.modalidade === 'entrega' ? (z ? +z.tempo : +L.entrega.tempoEntrega) : +L.entrega.tempoRetirada, placed: 0,
      };
      if (calc.cupomOk) calc.cupomOk.usos = (+calc.cupomOk.usos || 0) + 1;
      DELIVERY.unshift(d);
      if (p.cozinha || L.config.aceiteAuto) aceitar(d, p.tempo || L.config.tempoPreparo);
      else feed('bell', `Novo pedido ${d.code} · ${ORIGENS[d.origem][0]}${d.teste ? ' (teste)' : ''}`);
      return d;
    });
  }

  /* Pedidos lançados pelo PDV em modo delivery/retirada também entram na central
     (antes iam só para a cozinha e não apareciam no Delivery). */
  function registrarDoPdv(o, mode, lines) {
    const linhas = lines.map(l => { const p = PRODUCTS.find(x => x.id === l.pid) || {}; return { pid: l.pid, nome: p.name || '—', q: l.q, base: +p.price || 0, promoPct: 0, adicionais: [], preco: +p.price || 0, obs: l.note || '' }; });
    const sub = r2(soma(linhas, l => l.preco * l.q));
    DELIVERY.unshift({
      v: 2, id: uidD('d'), code: o.code, loja: CONFIG.unit, criadoEm: Date.now(), origem: 'tradicional', canalDetalhe: 'PDV', teste: false,
      modalidade: mode === 'retirada' ? 'retirada' : 'entrega', mesa: '', clienteId: '', customer: 'Cliente do PDV', telefone: '', endereco: null, zonaId: '',
      linhas, subtotal: sub, taxaEntrega: 0, desconto: 0, cupom: '', total: sub, pagamento: { metodo: 'pdv', status: 'pendente' }, obs: '',
      stage: 'preparo', orderId: o.id, finPdv: true, tempoPreparo: o.promise, previsto: Date.now() + (o.promise || 20) * 60000,
      eventos: [{ st: 'preparo', em: Date.now(), por: quem(), nota: 'Lançado pelo PDV' }], lancado: false,
      channel: mode === 'retirada' ? 'Retirada' : 'Próprio', items: soma(linhas, l => l.q), zone: mode === 'retirada' ? 'Balcão' : '—', km: 0, driver: null, eta: o.promise, placed: 0,
    });
    Store.touch();
  }

  /* ---------------------------------------------------------------- integrações com módulos existentes (sem editar seus arquivos) */
  const _bump = App.actions.kdsBump;
  if (_bump) App.actions.kdsBump = function (el, id) {
    const r = _bump.apply(this, arguments);
    const d = DELIVERY.find(x => x.orderId === id && (x.stage === 'preparo' || x.stage === 'recebido'));
    if (d) { mudarStage(d, 'pronto', 'Cozinha marcou pronto'); Store.touch(); }
    return r;
  };
  const _send = App.actions.posSend;
  if (_send) App.actions.posSend = function () {
    const P = App.pos || {}; const mode = P.mode; const lines = (P.lines || []).map(l => ({ ...l })); const antes = ORDERS.length;
    const r = _send.apply(this, arguments);
    if ((mode === 'delivery' || mode === 'retirada') && ORDERS.length > antes) registrarDoPdv(ORDERS[ORDERS.length - 1], mode, lines);
    return r;
  };
  const _load = Store.load.bind(Store);
  Store.load = function () {
    const r = _load();
    normalizarTodos(); aplicarAcesso();
    if (!DLV._vinculado) { // liga os adicionais de exemplo aos produtos de exemplo, uma única vez
      const p6 = PRODUCTS.find(p => p.id === 'p6'), p24 = PRODUCTS.find(p => p.id === 'p24');
      if (p6 && !p6.grupos) p6.grupos = ['g-ponto', 'g-molho'];
      if (p24 && !p24.grupos) p24.grupos = ['g-ponto', 'g-burger'];
      DLV._vinculado = 1;
    }
    return r;
  };
  aplicarAcesso();

  /* ---------------------------------------------------------------- recursos visuais */
  function bip() {
    if (!lc().config.som) return;
    try {
      const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      const ac = bip.ac || (bip.ac = new A());
      [[0, 784], [0.18, 1046]].forEach(([t, f]) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.setValueAtTime(0.0001, ac.currentTime + t); g.gain.exponentialRampToValueAtTime(0.22, ac.currentTime + t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t + 0.16); o.connect(g); g.connect(ac.destination); o.start(ac.currentTime + t); o.stop(ac.currentTime + t + 0.18); });
    } catch (e) { /* sem áudio */ }
  }
  function qrSvg(texto, px = 168) {
    if (typeof qrcode !== 'function') return '<div class="muted" style="font-size:12px">Gerador de QR indisponível</div>';
    const q = qrcode(0, 'M'); q.addData(texto); q.make();
    const n = q.getModuleCount(); let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + 2} ${r + 2}h1v1h-1z`;
    return `<svg viewBox="0 0 ${n + 4} ${n + 4}" width="${px}" height="${px}" shape-rendering="crispEdges" style="background:#fff;border-radius:10px;display:block"><path d="${d}" fill="#0b0930"/></svg>`;
  }
  /* Pix copia-e-cola (BR Code EMV) — mesma rotina do checkout do Lunor Launcher */
  const pixTxt = (id, v) => { const s = String(v); return id + String(s.length).padStart(2, '0') + s; };
  const pixCrc = s => { let c = 0xFFFF; for (let i = 0; i < s.length; i++) { c ^= s.charCodeAt(i) << 8; for (let j = 0; j < 8; j++) c = (c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1) & 0xFFFF; } return c.toString(16).toUpperCase().padStart(4, '0'); };
  const semAcento = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7E]/g, '');
  function pixBRCode({ chave, nome, cidade, valor, txid }) {
    const gui = pixTxt('00', 'br.gov.bcb.pix') + pixTxt('01', String(chave).trim());
    const n = (semAcento(nome || 'LOJA').toUpperCase() || 'LOJA').slice(0, 25);
    const ci = (semAcento(cidade || 'SAO PAULO').toUpperCase() || 'SAO PAULO').slice(0, 15);
    const tx = (semAcento(txid || '***').replace(/[^A-Za-z0-9]/g, '') || '***').slice(0, 25);
    const p = pixTxt('00', '01') + pixTxt('26', gui) + pixTxt('52', '0000') + pixTxt('53', '986') + (valor > 0 ? pixTxt('54', (+valor).toFixed(2)) : '') + pixTxt('58', 'BR') + pixTxt('59', n) + pixTxt('60', ci) + pixTxt('62', pixTxt('05', tx)) + '6304';
    return p + pixCrc(p);
  }
  function lerImagem(file, max = 360, q = 0.78) {
    return new Promise((res, rej) => {
      if (!file || !/^image\//.test(file.type)) return rej(new Error('Escolha um arquivo de imagem'));
      const fr = new FileReader();
      fr.onload = () => { const im = new Image(); im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)); const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(im.width * k)); cv.height = Math.max(1, Math.round(im.height * k)); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); res(cv.toDataURL('image/webp', q)); }; im.onerror = () => rej(new Error('Imagem inválida')); im.src = fr.result; };
      fr.onerror = () => rej(fr.error); fr.readAsDataURL(file);
    });
  }
  function imprimir(html) {
    const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0'; document.body.appendChild(f);
    const doc = f.contentWindow.document; doc.open(); doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>Impressão</title><style>body{font:13px/1.45 ui-monospace,Menlo,Consolas,monospace;margin:14px;color:#000}h1{font-size:16px;margin:0 0 4px}hr{border:0;border-top:1px dashed #000;margin:8px 0}table{width:100%;border-collapse:collapse}td{vertical-align:top;padding:1px 0}.r{text-align:right}.qr{display:inline-block;margin:10px;text-align:center;page-break-inside:avoid}</style></head><body>${html}</body></html>`); doc.close();
    setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { } setTimeout(() => f.remove(), 2000); }, 250);
  }
  let _salvoT = 0;
  function salvo() { Store.touch(); clearTimeout(_salvoT); _salvoT = setTimeout(() => App.toast('Alterações salvas', 'Gravadas na base do RMS', 'pos', 'check'), 500); }

  /* ---------------------------------------------------------------- estado da tela (sessão) */
  const DC = { periodo: 'hoje', de: '', ate: '', fOrigem: '', fMod: '', fSt: 'ativos', q: '', vis: 'kanban', cardTab: 'produtos', cardCat: '', cardQ: '', cliQ: '', pixValor: '10.00' };
  function abaAtual() {
    const m = location.hash.match(/#\/delivery\/([\w-]+)/); let a = m ? m[1] : '';
    const ok = TODAS.filter(x => pode(x));
    if (!ok.includes(a)) a = ok.includes('visao') ? 'visao' : ok[0] || '';
    return a;
  }
  function intervalo() {
    const now = new Date(); const ini = new Date(now); ini.setHours(0, 0, 0, 0);
    let a = ini.getTime(), b = now.getTime() + 1;
    if (DC.periodo === 'ontem') { a -= 864e5; b = ini.getTime(); }
    else if (DC.periodo === '7d') a -= 6 * 864e5;
    else if (DC.periodo === '30d') a -= 29 * 864e5;
    else if (DC.periodo === 'mes') a = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    else if (DC.periodo === 'custom') { if (DC.de) a = new Date(DC.de + 'T00:00:00').getTime(); if (DC.ate) b = new Date(DC.ate + 'T23:59:59').getTime() + 1; }
    return [a, b];
  }
  const noPeriodo = list => { const [a, b] = intervalo(); return list.filter(d => d.criadoEm >= a && d.criadoEm < b); };
  function filtroPeriodo() {
    return `<div class="row wrap" style="gap:10px;align-items:center;margin-bottom:14px">${UI.seg(PERIODOS, DC.periodo, 'dcPeriodo')}
      ${DC.periodo === 'custom' ? `<input class="input" type="date" id="dcDe" value="${DC.de}" style="width:auto"><span class="dim">até</span><input class="input" type="date" id="dcAte" value="${DC.ate}" style="width:auto"><button class="btn sm" data-action="dcPeriodoCustom">Aplicar</button>` : ''}</div>`;
  }

  function metricas(list) {
    const reais = list.filter(d => !d.teste);
    const concl = reais.filter(d => d.stage === 'entregue');
    const canc = reais.filter(d => d.stage === 'cancelado' || d.stage === 'recusado');
    const fat = r2(soma(concl, d => d.total));
    const prod = {};
    concl.forEach(d => d.linhas.forEach(l => { const k = l.pid; prod[k] = prod[k] || { nome: l.nome, q: 0, v: 0 }; prod[k].q += l.q; prod[k].v = r2(prod[k].v + l.preco * l.q); }));
    const conta = (arr, f) => arr.reduce((o, d) => { const k = f(d); o[k] = (o[k] || 0) + 1; return o; }, {});
    const tempo = (d, a, b) => { const ea = d.eventos.find(e => a.includes(e.st)), eb = d.eventos.find(e => b.includes(e.st)); return ea && eb && eb.em > ea.em ? (eb.em - ea.em) / 60000 : null; };
    const tp = concl.map(d => tempo(d, ['preparo', 'recebido'], ['pronto'])).filter(x => x != null);
    const te = concl.map(d => tempo(d, ['pronto'], ['entregue'])).filter(x => x != null);
    return {
      total: reais.length, andamento: reais.filter(d => ATIVOS.includes(d.stage)).length, concluidos: concl.length, cancelados: canc.length,
      fat, ticket: concl.length ? fat / concl.length : 0, top: Object.values(prod).sort((a, b) => b.q - a.q),
      porOrigem: conta(reais, d => d.origem), porMod: conta(reais, d => d.modalidade),
      porPag: concl.reduce((o, d) => { const k = d.pagamento.metodo; o[k] = r2((o[k] || 0) + d.total); return o; }, {}),
      motivos: conta(canc, d => (d.eventos.slice().reverse().find(e => e.st === d.stage) || {}).nota || 'Sem motivo'),
      cupons: concl.filter(d => d.cupom).reduce((o, d) => { o[d.cupom] = o[d.cupom] || { usos: 0, desc: 0 }; o[d.cupom].usos++; o[d.cupom].desc = r2(o[d.cupom].desc + d.desconto); return o; }, {}),
      tPreparo: tp.length ? soma(tp, x => x) / tp.length : null, tEntrega: te.length ? soma(te, x => x) / te.length : null,
      testes: list.length - reais.length, concl, canc,
    };
  }
  /* faturamento no tempo: por hora quando o período é um único dia, por dia nos demais */
  function serieFat(concl) {
    const [a, b] = intervalo(); const dias = Math.max(1, Math.ceil((b - a) / 864e5));
    if (dias <= 1) {
      const hs = concl.map(d => new Date(d.criadoEm).getHours());
      const h0 = Math.min(11, ...hs), h1 = Math.max(23, ...hs);
      return { titulo: 'Faturamento por hora', itens: Array.from({ length: h1 - h0 + 1 }, (_, i) => { const h = h0 + i; return { l: h + 'h', v: r2(soma(concl.filter(d => new Date(d.criadoEm).getHours() === h), d => d.total)) }; }) };
    }
    const n = Math.min(31, dias);
    return { titulo: 'Faturamento por dia', itens: Array.from({ length: n }, (_, i) => { const ini = a + i * 864e5; const dd = concl.filter(d => d.criadoEm >= ini && d.criadoEm < ini + 864e5); return { l: new Date(ini).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), v: r2(soma(dd, d => d.total)) }; }) };
  }
  const hb = (obj, rot, cor, f = v => v + ' ped.') => { const rows = Object.entries(obj).map(([k, v]) => ({ l: rot(k), v, color: cor && cor(k) })).sort((a, b) => b.v - a.v); return rows.length ? charts.hbars(rows, { fmtv: f, max: Math.max(1, ...rows.map(r => r.v)) }) : '<div class="muted" style="font-size:13px;padding:8px 0">Sem dados no período.</div>'; };
  const corOrigem = k => ({ rms_order: 'var(--violet)', tradicional: 'var(--info)', qrcode: 'var(--warn)' }[k] || 'var(--ink-3)');
  const tagOrigem = d => { const o = ORIGENS[d.origem] || ORIGENS.tradicional; return `<span class="dc-or ${o[1]}">${ic(o[2])}${o[0]}${d.canalDetalhe && d.origem === 'tradicional' ? ' · ' + esc(d.canalDetalhe) : ''}</span>`; };
  const tagSt = st => `<span class="tag ${(ST[st] || [, ''])[1]}"><span class="dotc"></span>${(ST[st] || [st])[0]}</span>`;
  const tagPag = d => d.pagamento.metodo === 'pdv' ? '<span class="tag info">Cobrança pelo PDV</span>' : `<span class="tag ${d.pagamento.status === 'pago' ? 'pos' : 'warn'}">${PAGS[d.pagamento.metodo] || esc(d.pagamento.metodo)} · ${d.pagamento.status === 'pago' ? 'pago' : 'a receber'}</span>`;
  const desde = d => `<span data-dc-since="${d.criadoEm}" data-dc-ativo="${ATIVOS.includes(d.stage) ? 1 : 0}">${Math.max(0, Math.floor((Date.now() - d.criadoEm) / 60000))} min</span>`;
  const atrasado = d => ATIVOS.includes(d.stage) && (Date.now() - d.criadoEm) / 60000 > (+lc().config.alertaAtraso || 40);

  /* ================================================================ ÁREAS ================================================================ */

  /* ---------- 1. Visão geral ---------- */
  function rVisao() {
    const todos = pedidos(); const lista = noPeriodo(todos); const m = metricas(lista);
    const novos = todos.filter(d => d.stage === 'novo');
    const atrasos = todos.filter(atrasado);
    const serie = serieFat(m.concl);
    return filtroPeriodo() + `
      <div class="dc-kpis">
        ${UI.kpi({ label: 'Pedidos recebidos', icon: 'receipt', value: String(m.total), foot: m.testes ? `+ ${m.testes} de teste (fora das métricas)` : 'no período' })}
        ${UI.kpi({ label: 'Em andamento', icon: 'flame', value: String(m.andamento), foot: `${novos.length} aguardando aceite` })}
        ${UI.kpi({ label: 'Concluídos', icon: 'check', value: String(m.concluidos), foot: m.tEntrega != null ? `entrega média ${fmt.n(m.tEntrega)} min` : 'no período' })}
        ${UI.kpi({ label: 'Cancelados', icon: 'x', value: `<span class="${m.cancelados ? 'neg' : ''}">${m.cancelados}</span>`, foot: m.total ? `${fmt.pct(m.cancelados / m.total, 0)} dos pedidos` : '—' })}
        ${UI.kpi({ label: 'Faturamento', icon: 'cash', value: fmt.k(m.fat).replace('R$ ', ''), unit: 'R$', foot: 'pedidos concluídos' })}
        ${UI.kpi({ label: 'Ticket médio', icon: 'percent', value: fmt.brl(m.ticket).replace('R$ ', ''), unit: 'R$', foot: m.tPreparo != null ? `preparo médio ${fmt.n(m.tPreparo)} min` : '—' })}
      </div>
      <div class="grid" style="margin-top:14px">
        <div class="c-4 glass card"><div class="card-h"><h3>${ic('bell')} Agora</h3><span class="tag ${novos.length ? 'warn' : ''}">${novos.length} novo(s)</span></div>
          ${novos.length ? `<div class="list">${novos.slice(0, 5).map(d => `<div class="li clickable" data-action="dcDetalhe" data-id="${d.id}"><div class="li-main"><div class="li-t">${d.code} · ${esc(d.customer)}</div><div class="li-s">${ORIGENS[d.origem][0]} · ${MODS[d.modalidade][0]} · ${brl(d.total)}</div></div><button class="btn sm primary" data-action="dcAceitar" data-id="${d.id}">Aceitar</button></div>`).join('')}</div>` : '<p class="muted" style="font-size:13px">Nenhum pedido aguardando aceite.</p>'}
          ${atrasos.length ? `<p style="font-size:13px;margin:10px 0 0" class="neg">${ic('alert')} ${atrasos.length} pedido(s) acima de ${lc().config.alertaAtraso} min</p>` : ''}</div>
        <div class="c-4 glass card"><div class="card-h"><h3>${ic('link')} Pedidos por canal</h3></div>${hb(m.porOrigem, k => (ORIGENS[k] || [k])[0], corOrigem)}</div>
        <div class="c-4 glass card"><div class="card-h"><h3>${ic('bag')} Pedidos por modalidade</h3></div>${hb(m.porMod, k => (MODS[k] || [k])[0], null)}</div>
        <div class="c-8 glass card"><div class="card-h"><h3>${ic('trend')} ${esc(serie.titulo)}</h3><span class="tag">${brl(m.fat)}</span></div>${m.fat ? charts.bars({ items: serie.itens, h: 200, yfmt: v => fmt.k(v), color: 'var(--pos)' }) : '<p class="muted" style="font-size:13px">Sem pedidos concluídos no período.</p>'}</div>
        <div class="c-4 glass card"><div class="card-h"><h3>${ic('star')} Mais vendidos</h3></div>
          ${m.top.length ? `<div class="list">${m.top.slice(0, 6).map((p, i) => `<div class="li"><span class="li-ic">${i + 1}</span><div class="li-main"><div class="li-t">${esc(p.nome)}</div><div class="li-s">${p.q} un · ${brl(p.v)}</div></div></div>`).join('')}</div>` : '<p class="muted" style="font-size:13px">Sem vendas concluídas no período.</p>'}</div>
      </div>`;
  }

  /* ---------- 2. Gerenciamento de pedidos ---------- */
  function botoesPedido(d) {
    const ent = App.state.role === 'entregador';
    const b = [];
    if (d.stage === 'novo' && !ent) b.push(`<button class="btn sm primary" data-action="dcAceitar" data-id="${d.id}">${ic('check')} Aceitar</button>`, `<button class="btn sm" data-action="dcRecusar" data-id="${d.id}">Recusar</button>`);
    if (d.stage === 'recebido' && !ent) b.push(`<button class="btn sm primary" data-action="dcAceitar" data-id="${d.id}">${ic('flame')} Iniciar preparo</button>`);
    if (d.stage === 'preparo' && !ent) b.push(`<button class="btn sm primary" data-action="dcPronto" data-id="${d.id}">${ic('check')} Pronto</button>`);
    if (d.stage === 'pronto') b.push(d.modalidade === 'entrega' ? `<button class="btn sm primary" data-action="dcDespachar" data-id="${d.id}">${ic('bike')} Despachar</button>` : `<button class="btn sm primary" data-action="dcConcluir" data-id="${d.id}">${ic('check')} ${d.modalidade === 'mesa' ? 'Servido' : 'Retirado'}</button>`);
    if (d.stage === 'rota') b.push(`<button class="btn sm primary" data-action="dcConcluir" data-id="${d.id}">${ic('check')} Entregue</button>`);
    return b.join('');
  }
  function cardPedido(d) {
    const o = ORIGENS[d.origem] || ORIGENS.tradicional;
    const res = d.linhas.length ? d.linhas.slice(0, 2).map(l => `${l.q}× ${esc(l.nome)}`).join(', ') + (d.linhas.length > 2 ? ` +${d.linhas.length - 2}` : '') : `${d.items || 0} item(ns)`;
    return `<div class="dc-card ${o[1]} ${atrasado(d) ? 'atraso' : ''}" data-action="dcDetalhe" data-id="${d.id}">
      <div class="row between" style="gap:6px"><b>${d.code}</b>${tagOrigem(d)}</div>
      ${d.teste ? '<span class="tag warn" style="margin-top:6px">TESTE</span>' : ''}
      <div style="font-size:13px;margin-top:6px">${ic(MODS[d.modalidade][1])} ${esc(d.customer)}${d.modalidade === 'mesa' ? '' : ' · ' + MODS[d.modalidade][0]}</div>
      <div class="muted" style="font-size:12px;margin-top:2px">${res}</div>
      <div class="row between" style="margin-top:7px;font-size:12px"><b class="num">${brl(d.total)}</b><span class="muted">${ic('clock')} ${desde(d)}${d.previsto && ATIVOS.includes(d.stage) ? ` · prev. ${hhmm(d.previsto)}` : ''}</span></div>
      <div style="margin-top:6px">${tagPag(d)}${d.driver ? ` <span class="tag">${ic('bike')} ${esc(d.driver)}</span>` : ''}</div>
      <div class="dc-acts">${botoesPedido(d)}</div></div>`;
  }
  function rPedidos() {
    let todos = pedidos();
    if (App.state.role === 'entregador') todos = todos.filter(d => d.modalidade === 'entrega');
    const filtra = l => l.filter(d => (!DC.fOrigem || d.origem === DC.fOrigem) && (!DC.fMod || d.modalidade === DC.fMod) && (!DC.q || `${d.code} ${esc(d.customer)} ${d.telefone || ''}`.toLowerCase().includes(DC.q.toLowerCase())));
    const filtros = `<div class="row wrap" style="gap:10px;margin-bottom:12px;align-items:center">
      ${UI.seg([['kanban', 'Quadro'], ['lista', 'Lista']], DC.vis, 'dcVis')}
      <select class="select" id="dcFOrigem" style="width:auto"><option value="">Todas as origens</option>${Object.entries(ORIGENS).map(([k, o]) => `<option value="${k}" ${DC.fOrigem === k ? 'selected' : ''}>${o[0]}</option>`).join('')}</select>
      <select class="select" id="dcFMod" style="width:auto"><option value="">Todas as modalidades</option>${Object.entries(MODS).map(([k, o]) => `<option value="${k}" ${DC.fMod === k ? 'selected' : ''}>${o[0]}</option>`).join('')}</select>
      <input class="input" id="dcQ" placeholder="Buscar código, cliente ou telefone" value="${esc(DC.q)}" style="flex:1;min-width:200px">
      <span class="row" style="gap:6px;font-size:12px">${Object.entries(ORIGENS).map(([, o]) => `<span class="dc-or ${o[1]}">${ic(o[2])}${o[0]}</span>`).join('')}</span></div>`;
    if (DC.vis === 'kanban') {
      const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
      const cols = [['novo', 'Novos', l => l.filter(d => d.stage === 'novo')], ['preparo', 'Aceitos / em preparo', l => l.filter(d => d.stage === 'preparo' || d.stage === 'recebido')], ['pronto', 'Prontos', l => l.filter(d => d.stage === 'pronto')], ['rota', 'Em rota', l => l.filter(d => d.stage === 'rota')], ['entregue', 'Concluídos hoje', l => l.filter(d => d.stage === 'entregue' && d.criadoEm >= hoje.getTime()).slice(0, 12)]];
      const base = filtra(todos);
      return filtros + `<div class="dc-kb">${cols.map(([k, n, f]) => { const l = f(base); return `<div class="dc-col"><h4>${n}<span class="tag ${k === 'novo' && l.length ? 'warn' : ''}">${l.length}</span></h4>${l.map(cardPedido).join('') || '<div class="muted" style="font-size:12px;padding:6px">—</div>'}</div>`; }).join('')}</div>`;
    }
    const stF = { ativos: d => ATIVOS.includes(d.stage), todos: () => true, concluidos: d => d.stage === 'entregue', cancelados: d => d.stage === 'cancelado' || d.stage === 'recusado' };
    const lista = filtra(DC.fSt === 'ativos' ? todos : noPeriodo(todos)).filter(stF[DC.fSt]).sort((a, b) => b.criadoEm - a.criadoEm);
    return filtros + `<div class="row wrap" style="gap:10px;margin-bottom:12px">${UI.seg([['ativos', 'Ativos'], ['todos', 'Todos'], ['concluidos', 'Concluídos'], ['cancelados', 'Cancelados']], DC.fSt, 'dcFSt')}</div>
      ${DC.fSt !== 'ativos' ? filtroPeriodo() : ''}
      <div class="glass card" style="padding:0"><table class="table"><thead><tr><th>Pedido</th><th>Origem</th><th>Cliente</th><th>Modalidade</th><th>Status</th><th>Pagamento</th><th class="r">Total</th><th>Há</th></tr></thead><tbody>
      ${lista.map(d => `<tr class="clickable" data-action="dcDetalhe" data-id="${d.id}"><td><b>${d.code}</b>${d.teste ? ' <span class="tag warn">TESTE</span>' : ''}</td><td>${tagOrigem(d)}</td><td>${esc(d.customer)}</td><td>${MODS[d.modalidade][0]}</td><td>${tagSt(d.stage)}</td><td>${tagPag(d)}</td><td class="r num">${brl(d.total)}</td><td class="muted">${desde(d)}</td></tr>`).join('') || '<tr><td colspan="8" class="muted" style="text-align:center;padding:20px">Nenhum pedido encontrado.</td></tr>'}
      </tbody></table></div>`;
  }

  function detalhe(d) {
    const z = d.zonaId && lc().entrega.zonas.find(x => x.id === d.zonaId);
    const e = d.endereco;
    const proximos = { novo: ['preparo', 'recusado', 'cancelado'], recebido: ['preparo', 'cancelado'], preparo: ['pronto', 'cancelado'], pronto: d.modalidade === 'entrega' ? ['rota', 'entregue', 'cancelado'] : ['entregue', 'cancelado'], rota: ['entregue', 'cancelado'] }[d.stage] || [];
    const podeGerir = App.state.role !== 'entregador' && pode('pedidos');
    App.modal({
      title: `Pedido ${d.code}`, size: 'wide',
      body: `<div class="row wrap" style="gap:8px;margin-bottom:12px">${tagOrigem(d)} ${tagSt(d.stage)} ${tagPag(d)} ${d.teste ? '<span class="tag warn">PEDIDO DE TESTE</span>' : ''} ${d.legado ? '<span class="tag">registro anterior</span>' : ''}</div>
        <div class="grid">
          <div class="c-7">
            <div class="glass card tight"><div class="card-h"><h3>${ic('receipt')} Itens</h3></div>
              ${d.linhas.length ? `<table class="table no-cards"><tbody>${d.linhas.map(l => `<tr><td style="width:36px"><b>${l.q}×</b></td><td>${esc(l.nome)}${l.promoPct ? ` <span class="tag pos">−${l.promoPct}%</span>` : ''}${l.adicionais.length ? `<div class="muted" style="font-size:12px">${l.adicionais.map(a => `+ ${esc(a.nome)}${a.preco ? ' ' + brl(a.preco) : ''}`).join(' · ')}</div>` : ''}${l.obs ? `<div class="muted" style="font-size:12px">Obs.: ${esc(l.obs)}</div>` : ''}</td><td class="r num">${brl(l.preco * l.q)}</td></tr>`).join('')}</tbody></table>` : `<p class="muted" style="font-size:13px">${d.items || 0} item(ns) — registro anterior sem detalhamento dos itens.</p>`}
              <div class="dc-tot" style="margin-top:8px">
                <div class="row between"><span class="dim">Subtotal</span><span class="num">${brl(d.subtotal)}</span></div>
                ${d.taxaEntrega ? `<div class="row between"><span class="dim">Taxa de entrega${z ? ' · ' + esc(z.nome) : ''}</span><span class="num">${brl(d.taxaEntrega)}</span></div>` : ''}
                ${d.desconto ? `<div class="row between"><span class="dim">Desconto${d.cupom ? ' · cupom ' + esc(d.cupom) : ''}</span><span class="num pos">−${brl(d.desconto)}</span></div>` : ''}
                <div class="row between tt"><span>Total</span><span class="num">${brl(d.total)}</span></div>
                ${d.pagamento.troco ? `<div class="row between"><span class="dim">Troco para</span><span class="num">${brl(d.pagamento.troco)} (devolver ${brl(Math.max(0, d.pagamento.troco - d.total))})</span></div>` : ''}
              </div></div>
            ${d.obs ? `<div class="glass card tight" style="margin-top:12px"><b>Observação do pedido</b><p style="margin:4px 0 0">${esc(d.obs)}</p></div>` : ''}
          </div>
          <div class="c-5">
            <div class="glass card tight"><div class="card-h"><h3>${ic('user')} Cliente</h3></div>
              <div><b>${esc(d.customer)}</b></div>${d.telefone ? `<div class="muted">${esc(d.telefone)}</div>` : ''}
              <div class="dc-inl" style="margin-top:6px;font-size:13px">${ic(MODS[d.modalidade][1])} ${MODS[d.modalidade][0]}${d.mesa ? ' · Mesa ' + esc(d.mesa) : ''}</div>
              ${e ? `<div style="font-size:13px;margin-top:4px">${esc([e.rua, e.numero].filter(Boolean).join(', '))}${e.complemento ? ' · ' + esc(e.complemento) : ''}<br>${esc(e.bairro || '')}${e.referencia ? `<br><span class="muted">Ref.: ${esc(e.referencia)}</span>` : ''}</div>` : ''}
              ${d.driver ? `<div class="dc-inl" style="font-size:13px;margin-top:6px">${ic('bike')} Entregador: <b>${esc(d.driver)}</b></div>` : ''}
              <div class="muted" style="font-size:12px;margin-top:6px">Recebido em ${dataHora(d.criadoEm)}${d.previsto ? ` · previsão ${hhmm(d.previsto)}` : ''}${d.tempoPreparo ? ` · preparo ${d.tempoPreparo} min` : ''}</div>
            </div>
            <div class="glass card tight" style="margin-top:12px"><div class="card-h"><h3>${ic('history')} Histórico</h3></div>
              <ul class="dc-tl">${d.eventos.map(ev => `<li><b>${(ST[ev.st] || [ev.st])[0]}</b> · ${dataHora(ev.em)}<div class="muted" style="font-size:12px">${esc(ev.por || '')}${ev.nota ? ' — ' + esc(ev.nota) : ''}</div></li>`).join('')}</ul></div>
            ${podeGerir && ATIVOS.includes(d.stage) ? `<div class="glass card tight" style="margin-top:12px"><div class="card-h"><h3>${ic('sliders')} Ações</h3></div>
              <div class="field"><label>Alterar status</label><div class="row" style="gap:8px"><select class="select" id="dtSt">${proximos.map(s => `<option value="${s}">${ST[s][0]}</option>`).join('')}</select><button class="btn" id="dtStOk">Aplicar</button></div></div>
              <div class="field" style="margin-top:10px"><label>Tempo de preparo (min)</label><div class="row" style="gap:8px"><input class="input" id="dtTempo" type="number" min="1" value="${d.tempoPreparo || lc().config.tempoPreparo}"><button class="btn" id="dtTempoOk">Informar</button></div></div>
            </div>` : ''}
          </div>
        </div>`,
      foot: `<button class="btn ghost" data-action="dcImprimir" data-id="${d.id}">${ic('file')} Imprimir comanda</button>
        ${d.pagamento.status !== 'pago' && pode('pagamentos') && !['cancelado', 'recusado'].includes(d.stage) && d.pagamento.metodo !== 'pdv' ? `<button class="btn" data-action="dcPago" data-id="${d.id}">${ic('cash')} Marcar como pago</button>` : ''}
        ${podeGerir && ATIVOS.includes(d.stage) ? `<button class="btn neg" data-action="dcCancelar" data-id="${d.id}">Cancelar pedido</button>` : ''}
        <span style="flex:1"></span>${botoesPedido(d)}`,
      onMount: el => {
        const ok = $('#dtStOk', el); if (ok) ok.onclick = () => { const st = $('#dtSt', el).value; App.closeOverlay(); acaoStatus(d, st); };
        const tk = $('#dtTempoOk', el); if (tk) tk.onclick = () => { const m = Math.max(1, +$('#dtTempo', el).value || 0); d.tempoPreparo = m; d.previsto = Date.now() + m * 60000; d.eventos.push({ st: d.stage, em: Date.now(), por: quem(), nota: `Tempo de preparo informado: ${m} min` }); Store.touch(); App.toast('Tempo de preparo atualizado', `${d.code} · previsão ${hhmm(d.previsto)}`, 'pos', 'clock'); App.closeOverlay(); App.rerender(); };
      },
    });
  }
  function acaoStatus(d, st) {
    if (st === 'preparo') return pedirTempo(d);
    if (st === 'recusado') return pedirMotivo(d, 'recusado');
    if (st === 'cancelado') return pedirMotivo(d, 'cancelado');
    if (st === 'rota') return pedirEntregador(d);
    if (st === 'entregue') { if (!confirmarPagamento(d)) return; }
    mudarStage(d, st); Store.save(); App.rerender(); App.dock();
    App.toast(`${d.code} · ${ST[st][0]}`, st === 'entregue' && !d.teste ? 'Lançado no caixa, estoque e CRM' : '', 'pos', 'check');
  }
  function confirmarPagamento() { return true; }
  function pedirTempo(d) {
    const pad = lc().config.tempoPreparo;
    App.modal({
      title: `Aceitar ${d.code}`, size: 'narrow',
      body: `<p class="dim" style="margin:0 0 10px">Informe o tempo de preparo. O pedido vai para a cozinha agora.</p>
        <div class="row wrap" style="gap:6px">${[15, 25, 35, 45, 60].map(m => `<button class="btn ${m === pad ? 'primary' : ''}" data-tm="${m}">${m} min</button>`).join('')}</div>
        <div class="field" style="margin-top:12px"><label>Outro tempo (min)</label><input class="input" id="tmV" type="number" min="1" value="${pad}"></div>`,
      foot: `<button class="btn ghost" data-action="close">Voltar</button><button class="btn primary" id="tmOk">Aceitar e enviar à cozinha</button>`,
      onMount: el => {
        $$('[data-tm]', el).forEach(b => b.onclick = () => { $('#tmV', el).value = b.dataset.tm; $$('[data-tm]', el).forEach(x => x.classList.toggle('primary', x === b)); });
        $('#tmOk', el).onclick = () => { const m = +$('#tmV', el).value || pad; App.closeOverlay(); Store.tx(() => aceitar(d, m)); App.toast(`${d.code} aceito`, `Na cozinha · previsão ${hhmm(d.previsto)}`, 'pos', 'flame'); App.rerender(); App.dock(); };
      },
    });
  }
  function pedirMotivo(d, tipo) {
    const lista = tipo === 'recusado' ? lc().config.motivosRecusa : lc().config.motivosCancel;
    App.modal({
      title: `${tipo === 'recusado' ? 'Recusar' : 'Cancelar'} ${d.code}`, size: 'narrow',
      body: `<div class="field"><label>Motivo</label><select class="select" id="mtSel">${lista.map(m => `<option>${esc(m)}</option>`).join('')}<option value="__outro">Outro…</option></select></div>
        <div class="field" style="margin-top:10px"><label>Detalhe (opcional)</label><input class="input" id="mtTxt" maxlength="160"></div>
        ${d.lancado ? '<p class="neg" style="font-size:13px">Este pedido já foi concluído e lançado.</p>' : ''}`,
      foot: `<button class="btn ghost" data-action="close">Voltar</button><button class="btn neg" id="mtOk">${tipo === 'recusado' ? 'Recusar pedido' : 'Cancelar pedido'}</button>`,
      onMount: el => {
        $('#mtOk', el).onclick = () => {
          const s = $('#mtSel', el).value, t = $('#mtTxt', el).value.trim();
          const motivo = s === '__outro' ? (t || 'Outro') : (t ? `${s} — ${t}` : s);
          App.closeOverlay(); Store.tx(() => mudarStage(d, tipo, motivo));
          App.toast(`${d.code} ${tipo}`, motivo, 'warn', 'x'); App.rerender(); App.dock();
        };
      },
    });
  }
  function pedirEntregador(d) {
    const livres = DRIVERS.filter(x => x.status === 'disponível');
    App.modal({
      title: `Despachar ${d.code}`, size: 'narrow',
      body: `${DRIVERS.length ? `<div class="list">${DRIVERS.map(x => `<label class="li" style="cursor:pointer"><input type="radio" name="drv" value="${esc(x.name)}" ${x === livres[0] ? 'checked' : ''} ${x.status === 'folga' ? 'disabled' : ''}><span class="avatar" style="width:30px;height:30px;font-size:11px">${esc(x.avatar || x.name.slice(0, 2).toUpperCase())}</span><div class="li-main"><div class="li-t">${esc(x.name)}</div><div class="li-s">${esc(x.status)} · ${x.today || 0} entregas hoje</div></div></label>`).join('')}</div>` : '<p class="muted">Nenhum entregador cadastrado. Cadastre em “Entrega e retirada”.</p>'}
        <p class="muted" style="font-size:12px;margin:10px 0 0">Entregadores “em rota” podem levar mais de um pedido.</p>`,
      foot: `<button class="btn ghost" data-action="close">Voltar</button><button class="btn primary" id="drOk" ${DRIVERS.length ? '' : 'disabled'}>Despachar</button>`,
      onMount: el => {
        $('#drOk', el).onclick = () => {
          const r = $('input[name=drv]:checked', el); if (!r) return App.toast('Escolha um entregador', '', 'warn', 'bike');
          const dr = DRIVERS.find(x => x.name === r.value); App.closeOverlay();
          Store.tx(() => { d.driver = dr.name; dr.status = 'em rota'; mudarStage(d, 'rota', `Entregador: ${esc(dr.name)}`); });
          App.toast(`${d.code} em rota`, `${dr.name} · cliente avisado`, 'pos', 'bike'); App.rerender(); App.dock();
        };
      },
    });
  }

  /* ---------- construtor de pedido (manual, telefone/WhatsApp e testes) ---------- */
  function abrirConstrutor(opts = {}) {
    if (!exigir('pedidos')) return;
    const L = lc();
    const mods = Object.keys(MODS).filter(k => L.entrega[k]);
    if (!mods.length) return App.toast('Nenhuma modalidade ativa', 'Ative entrega, retirada ou consumo no local em “Entrega e retirada”.', 'warn', 'alert');
    const S = {
      origem: opts.origem || 'tradicional', canal: opts.canal || 'Telefone', teste: !!opts.teste,
      modalidade: opts.modalidade && L.entrega[opts.modalidade] ? opts.modalidade : mods[0], mesa: opts.mesa || '',
      cli: { id: '', nome: '', telefone: '' }, end: { rua: '', numero: '', bairro: '', complemento: '', referencia: '' },
      zonaId: (L.entrega.zonas.find(z => z.on) || {}).id || '', itens: [], cupom: '', pag: { metodo: metodosAtivos()[0] || '', troco: '', pago: false },
      obs: '', cozinha: !opts.teste, busca: '', cat: '', sel: null,
    };
    const titulo = S.teste ? (S.origem === 'qrcode' ? 'Pedido de teste · QR Code da mesa' : 'Pedido de teste · RMS Order') : 'Novo pedido';
    const linhasPreview = () => precificar(S.itens.map(i => ({ ...i }))).linhas;
    const tot = () => calcular({ linhas: linhasPreview(), modalidade: S.modalidade, zonaId: S.zonaId, cupom: S.cupom });
    App.modal({
      title: titulo, size: 'wide', body: '<div id="cb"></div>',
      foot: `<button class="btn ghost" data-action="close">Cancelar</button><span style="flex:1"></span><span id="cbTot" class="num" style="font-weight:700;margin-right:10px"></span><button class="btn primary" id="cbOk">${ic('check')} Registrar pedido</button>`,
      onMount: m => {
        const box = $('#cb', m);
        const pintaTot = () => {
          const t = tot(); $('#cbTot', m).textContent = brl(t.total);
          const el = $('#cbTotais', m); if (!el) return;
          el.innerHTML = `<div class="row between"><span class="dim">Subtotal</span><span class="num">${brl(t.sub)}</span></div>
            ${S.modalidade === 'entrega' ? `<div class="row between"><span class="dim">Taxa de entrega</span><span class="num">${t.taxa ? brl(t.taxa) : 'Grátis'}</span></div>` : ''}
            ${t.desconto ? `<div class="row between"><span class="dim">Desconto (${esc(S.cupom.toUpperCase())})</span><span class="num pos">−${brl(t.desconto)}</span></div>` : ''}
            ${t.cupomErro ? `<div class="neg" style="font-size:12px">${esc(t.cupomErro)}</div>` : ''}
            ${!t.minimoOk ? `<div class="warn" style="font-size:12px">Pedido mínimo para entrega: ${brl(L.entrega.pedidoMinimo)}</div>` : ''}
            <div class="row between tt"><span>Total</span><span class="num">${brl(t.total)}</span></div>`;
        };
        const listaProdutos = () => {
          const q = S.busca.toLowerCase();
          const prods = produtosDlv().filter(p => (!S.cat || p.cat === S.cat) && (!q || p.name.toLowerCase().includes(q)));
          return prods.map(p => { const pb = precoBase(p); const off = p.on === false; return `<div class="dc-pi ${off ? 'off' : ''}" data-cb-add="${p.id}">${p.foto ? `<img class="dc-thumb" src="${p.foto}" alt="">` : `<span class="dc-thumb">${ic('utensils')}</span>`}<div style="flex:1;min-width:0"><div style="font-size:13.5px;font-weight:500">${esc(p.name)}</div><div class="muted" style="font-size:12px">${off ? 'Indisponível' : gruposDe(p).length ? 'com opções' : (CATEGORIES.find(c => c.id === p.cat) || {}).name || ''}</div></div><div class="num" style="text-align:right">${pb.promo ? `<s class="muted" style="font-size:11px">${brl(pb.base)}</s><br>` : ''}${brl(pb.final)}</div></div>`; }).join('') || '<p class="muted" style="font-size:13px;padding:8px">Nenhum produto encontrado.</p>';
        };
        const painelAdicionais = () => {
          const p = PRODUCTS.find(x => x.id === S.sel.pid); const pb = precoBase(p);
          return `<div class="glass card tight"><div class="row between"><b>${esc(p.name)}</b><button class="btn sm ghost" data-cb="selX">${ic('x')}</button></div>
            <div class="muted" style="font-size:12px;margin-bottom:8px">${brl(pb.final)} · escolha as opções</div>
            ${gruposDe(p).map(g => { const multi = !(+g.max === 1); return `<div style="margin:10px 0"><div class="row between"><b style="font-size:13px">${esc(g.nome)}</b><span class="tag ${+g.min ? 'warn' : ''}">${+g.min ? `obrigatório · ${g.min}` : 'opcional'}${+g.max ? ` · até ${g.max}` : ''}</span></div>
              ${g.opcoes.filter(o => o.on !== false).map(o => `<label class="row" style="gap:8px;padding:5px 0;font-size:13px;cursor:pointer"><input type="${multi ? 'checkbox' : 'radio'}" name="ad-${g.id}" value="${o.id}" ${S.sel.ad.includes(o.id) ? 'checked' : ''} data-cb-ad="${g.id}"><span style="flex:1">${esc(o.nome)}</span><span class="num muted">${o.preco ? '+ ' + brl(o.preco) : ''}</span></label>`).join('')}</div>`; }).join('')}
            ${L.config.permitirObs ? `<div class="field"><label>Observação do item</label><input class="input" id="cbSelObs" maxlength="140" value="${esc(S.sel.obs)}" placeholder="ex.: sem cebola"></div>` : ''}
            <div class="row between" style="margin-top:10px"><span class="t-qty"><button data-cb="selMenos">${ic('minus')}</button><span>${S.sel.q}</span><button data-cb="selMais">${ic('plus')}</button></span><button class="btn primary" data-cb="selOk">Adicionar ao pedido</button></div></div>`;
        };
        const carrinho = () => {
          const ls = linhasPreview();
          if (!S.itens.length) return '<p class="muted" style="font-size:13px">Nenhum item ainda. Toque em um produto para adicionar.</p>';
          return S.itens.map((it, i) => { const l = ls.find((x, j) => j === i) || {}; const p = PRODUCTS.find(x => x.id === it.pid) || {}; const ads = gruposDe(p).flatMap(g => g.opcoes.filter(o => it.ad.includes(o.id)).map(o => o.nome)); return `<div class="row between" style="padding:6px 0;border-bottom:1px solid var(--line);gap:8px"><div style="min-width:0;flex:1"><div style="font-size:13px"><b>${it.q}×</b> ${esc(p.name || '—')}</div>${ads.length ? `<div class="muted" style="font-size:11.5px">+ ${esc(ads.join(', '))}</div>` : ''}${it.obs ? `<div class="muted" style="font-size:11.5px">Obs.: ${esc(it.obs)}</div>` : ''}</div><span class="num" style="font-size:13px">${l.preco != null ? brl(l.preco * it.q) : ''}</span><span class="t-qty"><button data-cb-menos="${i}">${ic('minus')}</button><button data-cb-mais="${i}">${ic('plus')}</button></span></div>`; }).join('');
        };
        const paint = () => {
          const zonas = L.entrega.zonas.filter(z => z.on);
          box.innerHTML = `<div class="dc-cb">
            <div>
              ${S.teste ? `<div class="glass card tight" style="margin-bottom:12px;border-left:3px solid var(--warn)"><b>${ic('info')} Pedido de teste</b><div class="muted" style="font-size:12.5px">Simula a chegada de um pedido ${S.origem === 'qrcode' ? 'pelo QR Code da mesa' : 'pelo RMS Order'}. Ele percorre o fluxo inteiro, mas fica marcado como TESTE e não entra no caixa, no estoque nem nos relatórios.</div></div>` : `<div class="field"><label>Origem do pedido</label>${UI.seg([['Telefone', 'Telefone'], ['WhatsApp', 'WhatsApp'], ['Balcão', 'Balcão']], S.canal, '').replace(/data-action=""/g, 'data-cb="canal"')}</div>`}
              <div class="field" style="margin-top:10px"><label>Modalidade</label>${UI.seg(mods.map(k => [k, MODS[k][0]]), S.modalidade, '').replace(/data-action=""/g, 'data-cb="mod"')}</div>
              ${S.modalidade === 'mesa' ? `<div class="field" style="margin-top:10px"><label>Número da mesa</label><input class="input" data-cb-in="mesa" value="${esc(S.mesa)}" inputmode="numeric"></div>` : ''}
              <div class="field" style="margin-top:10px;position:relative"><label>Cliente ${S.cli.id ? '<span class="tag pos">cadastrado</span>' : ''}</label>
                <input class="input" data-cb-in="cli.nome" id="cbCliNome" placeholder="Nome (busque pelo nome ou telefone)" value="${esc(S.cli.nome)}" autocomplete="off">
                <div id="cbSug" class="dc-sug"></div></div>
              <div class="field" style="margin-top:8px"><label>Telefone${L.config.exigirTelefone && S.modalidade !== 'mesa' ? ' *' : ''}</label><input class="input" data-cb-in="cli.telefone" placeholder="(00) 00000-0000" value="${esc(S.cli.telefone)}" inputmode="tel"></div>
              ${S.modalidade === 'entrega' ? `<div class="row" style="gap:8px;margin-top:8px"><div class="field" style="flex:3"><label>Rua *</label><input class="input" data-cb-in="end.rua" value="${esc(S.end.rua)}"></div><div class="field" style="flex:1"><label>Número *</label><input class="input" data-cb-in="end.numero" value="${esc(S.end.numero)}"></div></div>
                <div class="row" style="gap:8px;margin-top:8px"><div class="field" style="flex:1"><label>Bairro</label><input class="input" data-cb-in="end.bairro" value="${esc(S.end.bairro)}"></div><div class="field" style="flex:1"><label>Complemento</label><input class="input" data-cb-in="end.complemento" value="${esc(S.end.complemento)}"></div></div>
                <div class="field" style="margin-top:8px"><label>Ponto de referência</label><input class="input" data-cb-in="end.referencia" value="${esc(S.end.referencia)}"></div>
                <div class="field" style="margin-top:8px"><label>Zona de entrega (define a taxa)</label><select class="select" data-cb-sel="zonaId">${zonas.map(z => `<option value="${z.id}" ${z.id === S.zonaId ? 'selected' : ''}>${esc(z.nome)} · ${brl(z.taxa)} · ~${z.tempo} min</option>`).join('')}<option value="" ${!S.zonaId ? 'selected' : ''}>Outra região · taxa padrão ${brl(L.entrega.taxaPadrao)}</option></select></div>` : ''}
              <div class="field" style="margin-top:10px"><label>Forma de pagamento</label><select class="select" data-cb-sel="pag.metodo">${metodosAtivos().map(k => `<option value="${k}" ${k === S.pag.metodo ? 'selected' : ''}>${PAGS[k]}</option>`).join('')}</select></div>
              ${S.pag.metodo === 'dinheiro' && L.pagamentos.troco ? `<div class="field" style="margin-top:8px"><label>Troco para (R$)</label><input class="input" data-cb-in="pag.troco" type="number" step="0.01" value="${esc(S.pag.troco)}"></div>` : ''}
              <label class="row" style="gap:8px;margin-top:10px;font-size:13px"><input type="checkbox" data-cb-chk="pag.pago" ${S.pag.pago ? 'checked' : ''}> Pagamento já recebido</label>
              ${L.config.permitirObs ? `<div class="field" style="margin-top:10px"><label>Observação do pedido</label><input class="input" data-cb-in="obs" value="${esc(S.obs)}" maxlength="300"></div>` : ''}
              ${!S.teste ? `<label class="row" style="gap:8px;margin-top:10px;font-size:13px"><input type="checkbox" data-cb-chk="cozinha" ${S.cozinha ? 'checked' : ''}> Aceitar e enviar direto para a cozinha</label>` : ''}
            </div>
            <div>
              ${S.sel ? painelAdicionais() : `<input class="input" id="cbBusca" placeholder="Buscar produto" value="${esc(S.busca)}" style="margin-bottom:8px">
                <div class="dc-chips"><button class="${!S.cat ? 'on' : ''}" data-cb-cat="">Todos</button>${CATEGORIES.filter(c => !c.dlvOculta).map(c => `<button class="${S.cat === c.id ? 'on' : ''}" data-cb-cat="${c.id}">${esc(c.name)}</button>`).join('')}</div>
                <div class="dc-prod-list" id="cbProd">${listaProdutos()}</div>`}
              <div class="card-h" style="margin-top:12px"><h3>${ic('bag')} Pedido</h3></div>
              <div id="cbCarr">${carrinho()}</div>
              <div class="row" style="gap:8px;margin-top:10px"><input class="input" id="cbCupom" placeholder="Cupom de desconto" value="${esc(S.cupom)}" style="text-transform:uppercase"><button class="btn" data-cb="cupom">Aplicar</button></div>
              <div class="dc-tot" id="cbTotais" style="margin-top:8px"></div>
            </div></div>`;
          pintaTot();
        };
        const sug = () => {
          const el = $('#cbSug', m); if (!el) return;
          const q = (S.cli.nome || '').trim().toLowerCase(); if (q.length < 2 || S.cli.id) { el.innerHTML = ''; return; }
          const qd = q.replace(/\D/g, '');
          const r = CUSTOMERS.filter(c => c.name.toLowerCase().includes(q) || (qd.length > 3 && String(c.phone || '').replace(/\D/g, '').includes(qd))).slice(0, 5);
          el.innerHTML = r.map(c => `<button data-cb-cli="${c.id}"><b>${esc(c.name)}</b> <span class="muted">${esc(c.phone || 'sem telefone')} · ${esc(c.tier || '')}</span></button>`).join('');
        };
        m.addEventListener('input', e => {
          const t = e.target;
          if (t.dataset.cbIn) { setPath(S, t.dataset.cbIn, t.value); if (t.dataset.cbIn === 'cli.nome') { S.cli.id = ''; sug(); } return; }
          if (t.id === 'cbBusca') { S.busca = t.value; const pl = $('#cbProd', m); if (pl) pl.innerHTML = listaProdutos(); return; }
          if (t.id === 'cbCupom') { S.cupom = t.value.trim(); return; }
          if (t.id === 'cbSelObs' && S.sel) { S.sel.obs = t.value; }
        });
        m.addEventListener('change', e => {
          const t = e.target;
          if (t.dataset.cbSel) { setPath(S, t.dataset.cbSel, t.value); paint(); return; }
          if (t.dataset.cbChk) { setPath(S, t.dataset.cbChk, t.checked); return; }
          if (t.dataset.cbAd && S.sel) {
            const g = DLV.adicionais.find(x => x.id === t.dataset.cbAd); const ids = g.opcoes.map(o => o.id);
            if (t.type === 'radio') S.sel.ad = S.sel.ad.filter(x => !ids.includes(x)).concat(t.value);
            else if (t.checked) { const ja = S.sel.ad.filter(x => ids.includes(x)); if (+g.max > 0 && ja.length >= +g.max) { t.checked = false; return App.toast('Limite de opções', `Até ${g.max} em “${g.nome}”`, 'warn', 'alert'); } S.sel.ad.push(t.value); }
            else S.sel.ad = S.sel.ad.filter(x => x !== t.value);
          }
        });
        m.addEventListener('click', e => {
          const t = e.target.closest('[data-cb],[data-cb-add],[data-cb-cat],[data-cb-cli],[data-cb-menos],[data-cb-mais],[data-id]');
          if (!t || !m.contains(t)) return;
          if (t.dataset.cbAdd) {
            const p = PRODUCTS.find(x => x.id === t.dataset.cbAdd); if (!p || p.on === false) return App.toast('Produto indisponível', p ? p.name : '', 'warn', 'alert');
            if (gruposDe(p).length) { S.sel = { pid: p.id, q: 1, ad: [], obs: '' }; paint(); }
            else { const ex = S.itens.find(i => i.pid === p.id && !i.ad.length && !i.obs); if (ex) ex.q++; else S.itens.push({ pid: p.id, q: 1, ad: [], obs: '' }); $('#cbCarr', m).innerHTML = carrinho(); pintaTot(); }
            return;
          }
          if (t.dataset.cbCat !== undefined) { S.cat = t.dataset.cbCat; paint(); return; }
          if (t.dataset.cbCli) { const c = CUSTOMERS.find(x => x.id === t.dataset.cbCli); S.cli = { id: c.id, nome: c.name, telefone: c.phone || '' }; const en = (c.enderecos || [])[0]; if (en) { S.end = { rua: en.rua || '', numero: en.numero || '', bairro: en.bairro || '', complemento: en.complemento || '', referencia: en.referencia || '' }; if (en.zonaId) S.zonaId = en.zonaId; } paint(); return; }
          if (t.dataset.cbMenos !== undefined) { const i = +t.dataset.cbMenos; S.itens[i].q--; if (S.itens[i].q <= 0) S.itens.splice(i, 1); $('#cbCarr', m).innerHTML = carrinho(); pintaTot(); return; }
          if (t.dataset.cbMais !== undefined) { S.itens[+t.dataset.cbMais].q++; $('#cbCarr', m).innerHTML = carrinho(); pintaTot(); return; }
          const a = t.dataset.cb;
          if (a === 'canal' || a === 'mod') { const v = t.dataset.id; if (a === 'canal') S.canal = v; else S.modalidade = v; paint(); return; }
          if (a === 'selX') { S.sel = null; paint(); return; }
          if (a === 'selMenos') { S.sel.q = Math.max(1, S.sel.q - 1); paint(); return; }
          if (a === 'selMais') { S.sel.q++; paint(); return; }
          if (a === 'selOk') {
            const p = PRODUCTS.find(x => x.id === S.sel.pid);
            const r = precificar([{ pid: p.id, q: S.sel.q, ad: S.sel.ad, obs: S.sel.obs }]);
            if (r.erros.length) return App.toast('Confira as opções', r.erros[0], 'warn', 'alert');
            S.itens.push({ pid: p.id, q: S.sel.q, ad: S.sel.ad.slice(), obs: S.sel.obs }); S.sel = null; paint(); return;
          }
          if (a === 'cupom') { const v = ($('#cbCupom', m).value || '').trim(); S.cupom = v; pintaTot(); const t2 = tot(); if (v && t2.cupomOk) App.toast('Cupom aplicado', `${t2.cupomOk.codigo} · −${brl(t2.desconto)}`, 'pos', 'gift'); return; }
        });
        $('#cbOk', m).onclick = () => {
          try {
            const d = criarPedido({ origem: S.origem, canal: S.teste ? (S.origem === 'qrcode' ? 'QR Code' : 'RMS Order') : S.canal, teste: S.teste, modalidade: S.modalidade, mesa: S.mesa, cliente: S.cli, end: S.end, zonaId: S.zonaId, itens: S.itens, cupom: S.cupom, pagamento: S.pag, obs: S.obs, cozinha: S.cozinha });
            App.closeOverlay();
            if (d.stage === 'novo') { bip(); App.toast(`Novo pedido ${d.code}`, `${ORIGENS[d.origem][0]} · ${brl(d.total)} · aguardando aceite`, 'info', 'bell'); }
            else App.toast(`Pedido ${d.code} registrado`, `Na cozinha · previsão ${hhmm(d.previsto)}`, 'pos', 'flame');
            if (App.current === 'delivery') App.rerender(); App.dock();
          } catch (err) { App.toast('Não foi possível registrar', err.message, 'warn', 'alert'); }
        };
        paint();
      },
    });
  }

  /* ---------- 3. Cardápio digital ---------- */
  function rCardapio() {
    const tabs = UI.seg([['produtos', 'Produtos'], ['categorias', 'Categorias'], ['adicionais', 'Adicionais e variações'], ['combos', 'Combos']], DC.cardTab, 'dcCardTab');
    const novoBtn = { produtos: `<button class="btn primary" data-action="dcProdNovo">${ic('plus')} Novo produto</button>`, adicionais: `<button class="btn primary" data-action="dcGrupoNovo">${ic('plus')} Novo grupo</button>`, combos: `<button class="btn primary" data-action="dcComboNovo">${ic('plus')} Novo combo</button>` }[DC.cardTab] || '';
    const head = `<div class="row wrap between" style="gap:10px;margin-bottom:12px">${tabs}<div class="row wrap" style="gap:8px"><button class="btn" data-action="iaCardapio">${ic('sparkles')} Importar cardápio inteligente</button><button class="btn" data-action="dcPreview">${ic('eye')} Pré-visualizar loja</button>${novoBtn}</div></div>
      <p class="muted" style="font-size:12.5px;margin:-4px 0 12px">O cardápio digital usa os mesmos produtos do PDV e da cozinha — não existe cadastro paralelo. “Pausado” vale para toda a casa; “No delivery” controla o que aparece nos canais de pedido e na loja virtual.</p>`;
    if (DC.cardTab === 'combos') return head + (window.RMSOrder ? RMSOrder.rCombos() : '');
    if (DC.cardTab === 'categorias') {
      const cats = CATEGORIES.slice().sort((a, b) => (a.ordemDlv ?? 99) - (b.ordemDlv ?? 99));
      return head + `<div class="glass card" style="padding:0"><table class="table"><thead><tr><th>Categoria</th><th>Produtos</th><th>No delivery</th><th>Ordem no cardápio</th></tr></thead><tbody>
        ${cats.map((c, i) => `<tr><td><b>${esc(c.name)}</b></td><td>${PRODUCTS.filter(p => p.cat === c.id).length}</td><td><button class="toggle ${c.dlvOculta ? '' : 'on'}" data-action="dcCatOculta" data-id="${c.id}" aria-label="Mostrar no delivery"></button></td><td><button class="btn sm ghost" data-action="dcCatMover" data-id="${c.id}:-1" ${i === 0 ? 'disabled' : ''}>${ic('up')}</button><button class="btn sm ghost" data-action="dcCatMover" data-id="${c.id}:1" ${i === cats.length - 1 ? 'disabled' : ''}>${ic('down')}</button></td></tr>`).join('')}
        </tbody></table></div><p class="muted" style="font-size:12px">Para criar ou renomear categorias, use Cadastros → Categorias (mesma base).</p>`;
    }
    if (DC.cardTab === 'adicionais') {
      return head + (DLV.adicionais.length ? `<div class="grid">${DLV.adicionais.map(g => { const usados = PRODUCTS.filter(p => (p.grupos || []).includes(g.id)); return `<div class="c-6 glass card"><div class="card-h"><h3>${esc(g.nome)}</h3><span class="tag ${+g.min ? 'warn' : ''}">${+g.min ? 'obrigatório' : 'opcional'} · ${g.min}–${+g.max || '∞'}</span></div>
        <div class="list">${g.opcoes.map(o => `<div class="li"><div class="li-main"><div class="li-t">${esc(o.nome)}</div></div><span class="num">${o.preco ? '+ ' + brl(o.preco) : 'grátis'}</span>${o.on === false ? '<span class="tag">pausado</span>' : ''}</div>`).join('')}</div>
        <p class="muted" style="font-size:12px;margin:8px 0">Usado em: ${usados.map(p => esc(p.name)).join(', ') || 'nenhum produto'}</p>
        <div class="row" style="gap:8px"><button class="btn sm" data-action="dcGrupoEditar" data-id="${g.id}">${ic('sliders')} Editar</button><button class="btn sm ghost" data-action="dcGrupoExcluir" data-id="${g.id}">${ic('x')} Excluir</button></div></div>`; }).join('')}</div>` : '<div class="glass card empty"><span class="serif">Nenhum grupo de adicionais</span>Crie grupos como “Ponto da carne” ou “Molhos” e associe aos produtos.</div>');
    }
    const q = DC.cardQ.toLowerCase();
    const lista = PRODUCTS.filter(p => (!DC.cardCat || p.cat === DC.cardCat) && (!q || p.name.toLowerCase().includes(q)));
    return head + `<div class="row wrap" style="gap:10px;margin-bottom:12px"><input class="input" id="dcCardQ" placeholder="Buscar produto" value="${esc(DC.cardQ)}" style="flex:1;min-width:200px"><select class="select" id="dcCardCat" style="width:auto"><option value="">Todas as categorias</option>${CATEGORIES.map(c => `<option value="${c.id}" ${DC.cardCat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
      <div class="glass card" style="padding:0"><table class="table"><thead><tr><th>Produto</th><th>Categoria</th><th class="r">Preço</th><th>Adicionais</th><th>No delivery</th><th>Disponível</th><th></th></tr></thead><tbody>
      ${lista.map(p => { const pb = precoBase(p); return `<tr><td><div class="row" style="gap:10px">${p.foto ? `<img class="dc-thumb" src="${p.foto}" alt="">` : `<span class="dc-thumb">${ic('utensils')}</span>`}<div style="min-width:0;flex:1"><b>${esc(p.name)}</b>${p.destaque ? ' <span class="tag violet">destaque</span>' : ''}<div class="muted dc-clamp" style="font-size:12px;max-width:340px">${esc(p.pitch || 'sem descrição')}</div></div></div></td>
        <td>${esc((CATEGORIES.find(c => c.id === p.cat) || {}).name || '—')}</td><td class="r num">${pb.promo ? `<s class="muted">${brl(pb.base)}</s> ` : ''}${brl(pb.final)}${pb.promo ? ` <span class="tag pos">−${pb.promo.pct}%</span>` : ''}</td>
        <td>${gruposDe(p).length ? gruposDe(p).map(g => `<span class="tag">${esc(g.nome)}</span>`).join(' ') : '<span class="muted">—</span>'}</td>
        <td><button class="toggle ${p.dlv !== false ? 'on' : ''}" data-action="dcProdDlv" data-id="${p.id}" aria-label="No delivery"></button></td>
        <td><button class="toggle ${p.on !== false ? 'on' : ''}" data-action="dcProdOn" data-id="${p.id}" aria-label="Disponível"></button></td>
        <td><button class="btn sm" data-action="dcProdEditar" data-id="${p.id}">Editar</button></td></tr>`; }).join('') || '<tr><td colspan="7" class="muted" style="text-align:center;padding:20px">Nenhum produto.</td></tr>'}
      </tbody></table></div>`;
  }
  function editarProduto(p, novo) {
    if (!exigir('cardapio')) return;
    let foto = p.foto || '';
    App.modal({
      title: novo ? 'Novo produto' : `Editar · ${esc(p.name)}`, size: 'wide',
      body: `<div class="grid"><div class="c-8"><div class="stack">
          <div class="field"><label>Nome *</label><input class="input" id="peNome" value="${esc(p.name)}"></div>
          <div class="row" style="gap:10px"><div class="field" style="flex:1"><label>Categoria</label><select class="select" id="peCat">${CATEGORIES.map(c => `<option value="${c.id}" ${c.id === p.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
            <div class="field" style="flex:1"><label>Preço de venda (R$) *</label><input class="input" id="pePreco" type="number" step="0.01" min="0" value="${p.price}"></div></div>
          <div class="field"><label>Descrição no cardápio</label><textarea class="input" id="peDesc" rows="3" maxlength="300">${esc(p.pitch || '')}</textarea></div>
          <div class="row" style="gap:10px"><div class="field" style="flex:1"><label>Praça de preparo (cozinha)</label><select class="select" id="peSt">${Object.entries(STATIONS).map(([k, s]) => `<option value="${k}" ${k === p.st ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>
            <div class="field" style="flex:1"><label>Tempo de preparo (min)</label><input class="input" id="pePrep" type="number" min="1" value="${p.prep || 10}"></div></div>
          <div class="field"><label>Grupos de adicionais</label>${DLV.adicionais.length ? DLV.adicionais.map(g => `<label class="row" style="gap:8px;font-size:13px;padding:3px 0"><input type="checkbox" class="peG" value="${g.id}" ${(p.grupos || []).includes(g.id) ? 'checked' : ''}> ${esc(g.nome)} <span class="muted">(${g.opcoes.length} opções)</span></label>`).join('') : '<span class="muted" style="font-size:13px">Nenhum grupo criado ainda (aba Adicionais).</span>'}</div>
          <div class="row wrap" style="gap:18px;font-size:13px"><label class="row" style="gap:8px"><input type="checkbox" id="peDlv" ${p.dlv !== false ? 'checked' : ''}> Mostrar no delivery e na loja virtual</label><label class="row" style="gap:8px"><input type="checkbox" id="peOn" ${p.on !== false ? 'checked' : ''}> Disponível (não pausado)</label><label class="row" style="gap:8px"><input type="checkbox" id="peDest" ${p.destaque ? 'checked' : ''}> Destaque na loja virtual</label></div>
          <div class="field" style="max-width:220px"><label>Ordem no cardápio (menor aparece antes)</label><input class="input" id="peOrdem" type="number" min="0" value="${+p.ordemDlv || 0}"></div>
        </div></div>
        <div class="c-4"><div class="field"><label>Foto</label><div id="peFotoBox" class="dc-foto">${foto ? `<img src="${foto}" alt="">` : ic('utensils')}</div>
          <label class="btn sm" style="margin-top:8px;width:100%;justify-content:center;cursor:pointer">${ic('upload')} Escolher imagem<input type="file" accept="image/*" id="peFoto" hidden></label>
          <button class="btn sm ghost" id="peFotoX" style="margin-top:6px;width:100%;justify-content:center">Remover foto</button>
          <p class="muted" style="font-size:11.5px">A imagem é reduzida automaticamente para não pesar no sistema.</p></div></div></div>`,
      foot: `${!novo ? `<button class="btn ghost neg" id="peDel">Excluir</button>` : ''}<span style="flex:1"></span><button class="btn ghost" data-action="close">Cancelar</button><button class="btn primary" id="peOk">Salvar</button>`,
      onMount: el => {
        $('#peFoto', el).onchange = async e => { try { foto = await lerImagem(e.target.files[0], 420); $('#peFotoBox', el).innerHTML = `<img src="${foto}" alt="">`; } catch (err) { App.toast('Imagem não carregada', err.message, 'warn', 'alert'); } };
        $('#peFotoX', el).onclick = () => { foto = ''; $('#peFotoBox', el).innerHTML = ic('utensils'); };
        const del = $('#peDel', el); if (del) del.onclick = () => {
          if (ORDERS.some(o => o.items.some(i => i.pid === p.id) && o.status !== 'pronto')) return App.toast('Produto em uso', 'Há pedidos na cozinha com este produto.', 'warn', 'alert');
          App.closeOverlay(); App.confirm({ title: 'Excluir produto', kind: 'neg', ok: 'Excluir', text: `Excluir “${p.name}” do cardápio de toda a casa (PDV, cozinha e delivery)?`, onOk: () => { const i = PRODUCTS.indexOf(p); if (i >= 0) PRODUCTS.splice(i, 1); AUDIT.unshift({ t: fmt.time(new Date()), who: quem(), what: 'Exclusão de produto', obj: p.name, why: 'Cardápio digital', before: brl(p.price), after: '—', ok: '—' }); Store.save(); App.rerender(); App.toast('Produto excluído', p.name, 'pos', 'check'); } });
        };
        $('#peOk', el).onclick = () => {
          const nome = $('#peNome', el).value.trim(); const preco = r2(+$('#pePreco', el).value);
          if (!nome) return App.toast('Informe o nome', '', 'warn', 'alert');
          if (!(preco >= 0)) return App.toast('Preço inválido', '', 'warn', 'alert');
          const antes = brl(p.price);
          Object.assign(p, { name: nome, cat: $('#peCat', el).value, price: preco, pitch: $('#peDesc', el).value.trim(), st: $('#peSt', el).value, prep: Math.max(1, +$('#pePrep', el).value || 10), grupos: $$('.peG', el).filter(x => x.checked).map(x => x.value), dlv: $('#peDlv', el).checked, on: $('#peOn', el).checked, destaque: $('#peDest', el).checked, ordemDlv: Math.max(0, Math.floor(+$('#peOrdem', el).value || 0)), foto });
          if (novo) PRODUCTS.push(p);
          AUDIT.unshift({ t: fmt.time(new Date()), who: quem(), what: novo ? 'Novo produto' : 'Edição de produto', obj: p.name, why: 'Cardápio digital', before: novo ? '—' : antes, after: brl(p.price), ok: '—' });
          App.closeOverlay(); Store.save(); App.rerender(); App.toast(novo ? 'Produto criado' : 'Produto salvo', `${p.name} · ${brl(p.price)}`, 'pos', 'check');
        };
      },
    });
  }
  function editarGrupo(g, novo) {
    if (!exigir('cardapio')) return;
    const op = JSON.parse(JSON.stringify(g.opcoes));
    App.modal({
      title: novo ? 'Novo grupo de adicionais' : `Editar · ${esc(g.nome)}`, size: 'wide',
      body: `<div class="row wrap" style="gap:10px"><div class="field" style="flex:2;min-width:200px"><label>Nome do grupo *</label><input class="input" id="geNome" value="${esc(g.nome)}" placeholder="ex.: Escolha o molho"></div>
        <div class="field" style="flex:1;min-width:110px"><label>Mínimo (0 = opcional)</label><input class="input" id="geMin" type="number" min="0" value="${g.min}"></div>
        <div class="field" style="flex:1;min-width:110px"><label>Máximo (0 = sem limite)</label><input class="input" id="geMax" type="number" min="0" value="${g.max}"></div></div>
        <div class="row wrap" style="gap:10px;margin-top:10px"><div class="field" style="flex:1;min-width:180px"><label>Tipo</label><select class="select" id="geTipo">${[['adicional', 'Adicional'], ['complemento', 'Complemento'], ['tamanho', 'Tamanho'], ['sabor', 'Sabor'], ['variacao', 'Variação']].map(([k, n]) => `<option value="${k}" ${(g.tipo || 'adicional') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
          <div class="field" style="flex:2;min-width:220px"><label>Como cobrar as opções escolhidas</label><select class="select" id="geCob"><option value="soma" ${g.cobranca !== 'maior' ? 'selected' : ''}>Somar o preço de todas as opções</option><option value="maior" ${g.cobranca === 'maior' ? 'selected' : ''}>Cobrar só a opção de maior valor (ex.: pizza meio a meio)</option></select></div></div>
        <div class="card-h" style="margin-top:14px"><h3>Opções</h3><button class="btn sm" id="geAdd">${ic('plus')} Opção</button></div><div id="geOps"></div>`,
      foot: `<button class="btn ghost" data-action="close">Cancelar</button><button class="btn primary" id="geOk">Salvar grupo</button>`,
      onMount: el => {
        const pinta = () => { $('#geOps', el).innerHTML = op.map((o, i) => `<div class="row" style="gap:8px;margin-bottom:6px"><input class="input" data-go-n="${i}" value="${esc(o.nome)}" placeholder="Nome da opção" style="flex:2"><input class="input" data-go-p="${i}" type="number" step="0.01" min="0" value="${o.preco}" style="flex:1" placeholder="Preço"><button class="toggle ${o.on !== false ? 'on' : ''}" data-go-t="${i}" aria-label="Ativa"></button><button class="btn sm ghost" data-go-x="${i}">${ic('x')}</button></div>`).join('') || '<p class="muted" style="font-size:13px">Adicione ao menos uma opção.</p>'; };
        el.addEventListener('input', e => { const t = e.target; if (t.dataset.goN) op[+t.dataset.goN].nome = t.value; if (t.dataset.goP) op[+t.dataset.goP].preco = r2(+t.value); });
        el.addEventListener('click', e => { const t = e.target.closest('[data-go-t],[data-go-x]'); if (!t) return; if (t.dataset.goT) { const o = op[+t.dataset.goT]; o.on = o.on === false; pinta(); } else { op.splice(+t.dataset.goX, 1); pinta(); } });
        $('#geAdd', el).onclick = () => { op.push({ id: uidD('o'), nome: '', preco: 0, on: true }); pinta(); };
        $('#geOk', el).onclick = () => {
          const nome = $('#geNome', el).value.trim(); const min = Math.max(0, +$('#geMin', el).value || 0); const max = Math.max(0, +$('#geMax', el).value || 0);
          const ops = op.filter(o => o.nome.trim());
          if (!nome) return App.toast('Informe o nome do grupo', '', 'warn', 'alert');
          if (!ops.length) return App.toast('Adicione ao menos uma opção', '', 'warn', 'alert');
          if (max && min > max) return App.toast('Mínimo maior que o máximo', '', 'warn', 'alert');
          Object.assign(g, { nome, min, max, tipo: $('#geTipo', el).value, cobranca: $('#geCob', el).value === 'maior' ? 'maior' : 'soma', opcoes: ops.map(o => ({ ...o, nome: o.nome.trim() })) });
          if (novo) DLV.adicionais.push(g);
          App.closeOverlay(); Store.save(); App.rerender(); App.toast('Grupo salvo', nome, 'pos', 'check');
        };
        pinta();
      },
    });
  }

  /* pré-visualização do cardápio como o cliente verá (vitrine do RMS Order) */
  function vitrine() {
    const L = lc(), lj = L.loja, s = statusLoja();
    const cats = CATEGORIES.filter(c => !c.dlvOculta).sort((a, b) => (a.ordemDlv ?? 99) - (b.ordemDlv ?? 99));
    const mods = Object.keys(MODS).filter(k => L.entrega[k]).map(k => MODS[k][0]).join(' · ');
    return `<div class="dc-phone" style="--lc:${esc(lj.cor || '#7a55c9')}"><div class="dc-ph-scroll">
      <div class="dc-ph-capa" style="${lj.capa ? `background-image:url(${lj.capa})` : ''}"></div>
      <div class="dc-ph-head">${lj.logo ? `<img class="dc-ph-logo" src="${lj.logo}" alt="">` : `<span class="dc-ph-logo">${esc((lj.nome || 'L').slice(0, 1))}</span>`}
        <div><b>${esc(lj.nome || CONFIG.restaurant)}</b><div class="dc-ph-st ${s.aberta ? 'on' : ''}"><i></i>${esc(s.txt)}</div></div></div>
      ${lj.descricao ? `<p class="dc-ph-desc">${esc(lj.descricao)}</p>` : ''}
      <div class="dc-ph-info">${esc(mods || 'sem modalidade ativa')}${L.entrega.entrega ? ` · mínimo ${brl(L.entrega.pedidoMinimo)}` : ''}</div>
      ${cats.map(c => { const ps = produtosDlv().filter(p => p.cat === c.id); if (!ps.length) return ''; return `<div class="dc-ph-cat">${esc(c.name)}</div>${ps.map(p => { const pb = precoBase(p); return `<div class="dc-ph-prod ${p.on === false ? 'off' : ''}"><div style="flex:1;min-width:0"><b>${esc(p.name)}</b><p>${esc((p.pitch || '').slice(0, 90))}</p><span>${pb.promo ? `<s>${brl(pb.base)}</s> ` : ''}${brl(pb.final)}${p.on === false ? ' · esgotado' : ''}</span></div>${p.foto ? `<img src="${p.foto}" alt="">` : ''}</div>`; }).join('')}`; }).join('')}
    </div></div>`;
  }
  function abrirPreview() {
    if (window.RMSOrder) return RMSOrder.abrirPreview();
    App.modal({
      title: 'Pré-visualização do cardápio digital', size: 'narrow',
      body: `${vitrine()}<p class="muted" style="font-size:12px;text-align:center;margin:12px 0 0">É assim que o cliente verá a sua loja no RMS Order. A publicação online chega na próxima etapa.</p>`,
      foot: `<button class="btn ghost" data-action="close">Fechar</button><button class="btn primary" data-action="dcTeste" data-id="rms_order">${ic('sparkles')} Fazer pedido de teste</button>`,
    });
  }

  /* ---------- 4. RMS Order — Minha loja ---------- */
  function rLoja() {
    const L = lc(), lj = L.loja, s = statusLoja();
    const url = (lj.site || 'https://lunorsistemas.online').replace(/\/+$/, '');
    return `<div class="grid">
      <div class="c-7">
        <div class="glass card"><div class="card-h"><h3>${ic('bag')} Situação da loja</h3><span class="dc-status ${s.aberta ? 'on' : ''}"><i></i>${esc(s.txt)}</span></div>
          <div class="row wrap" style="gap:8px">${s.pausa ? `<button class="btn primary" data-action="dcReabrir">${ic('play')} Reabrir agora</button>` : `<button class="btn" data-action="dcPausar" data-id="15">Pausar 15 min</button><button class="btn" data-action="dcPausar" data-id="30">Pausar 30 min</button><button class="btn" data-action="dcPausar" data-id="60">Pausar 1 h</button><button class="btn warn" data-action="dcPausar" data-id="-1">Fechar até reabrir</button>`}</div>
          <p class="muted" style="font-size:12px;margin:10px 0 0">A abertura automática segue os “Horários de funcionamento”. A pausa vale para todos os canais de pedido desta unidade (${esc(CONFIG.unit)}).</p></div>
        <div class="glass card" style="margin-top:14px"><div class="card-h"><h3>${ic('sparkles')} Identidade visual</h3><span class="muted" style="font-size:12px">salvo automaticamente</span></div>
          <div class="stack">
            <div class="row wrap" style="gap:10px"><div class="field" style="flex:2;min-width:200px"><label>Nome da loja</label><input class="input" data-bind="loja.nome" data-rr="1" value="${esc(lj.nome)}"></div><div class="field" style="flex:1;min-width:120px"><label>Cor da marca</label><input class="input" type="color" data-bind="loja.cor" data-rr="1" value="${esc(lj.cor)}" style="height:40px;padding:4px"></div></div>
            <div class="field"><label>Descrição curta</label><textarea class="input" rows="2" data-bind="loja.descricao" data-rr="1" maxlength="200" placeholder="ex.: Cozinha espanhola contemporânea, delivery no Centro e Jardins">${esc(lj.descricao)}</textarea></div>
            <div class="row wrap" style="gap:10px"><div class="field" style="flex:1;min-width:160px"><label>Telefone</label><input class="input" data-bind="loja.telefone" value="${esc(lj.telefone)}"></div><div class="field" style="flex:1;min-width:160px"><label>WhatsApp</label><input class="input" data-bind="loja.whatsapp" value="${esc(lj.whatsapp)}"></div></div>
            <div class="field"><label>Endereço da loja (retirada)</label><input class="input" data-bind="loja.endereco" value="${esc(lj.endereco)}"></div>
            <div class="row wrap" style="gap:14px">
              <div class="field"><label>Logo</label><div class="row" style="gap:8px"><span class="dc-foto sm">${lj.logo ? `<img src="${lj.logo}" alt="">` : ic('bag')}</span><label class="btn sm" style="cursor:pointer">${ic('upload')} Enviar<input type="file" accept="image/*" data-upload="loja.logo" data-max="320" hidden></label>${lj.logo ? `<button class="btn sm ghost" data-action="dcLimparImg" data-id="loja.logo">Remover</button>` : ''}</div></div>
              <div class="field"><label>Capa</label><div class="row" style="gap:8px"><span class="dc-foto sm wide">${lj.capa ? `<img src="${lj.capa}" alt="">` : ic('eye')}</span><label class="btn sm" style="cursor:pointer">${ic('upload')} Enviar<input type="file" accept="image/*" data-upload="loja.capa" data-max="900" hidden></label>${lj.capa ? `<button class="btn sm ghost" data-action="dcLimparImg" data-id="loja.capa">Remover</button>` : ''}</div></div>
            </div></div></div>
        ${window.RMSOrder ? RMSOrder.cardPublicacao(lj, url, qrSvg) : ''}
        <div class="glass card" style="margin-top:14px"><div class="card-h"><h3>${ic('play')} Testar o fluxo</h3></div>
          <p class="muted" style="font-size:12.5px;margin-top:0">Simule a chegada de pedidos de cada origem. Eles passam por aceite, cozinha e entrega como um pedido real, mas ficam marcados como TESTE e não entram no caixa, estoque ou relatórios.</p>
          <div class="row wrap" style="gap:8px"><button class="btn" data-action="dcTeste" data-id="rms_order">${ic('sparkles')} Pedido de teste · RMS Order</button><button class="btn" data-action="dcTeste" data-id="qrcode">${ic('qr')} Pedido de teste · QR da mesa</button><button class="btn ghost" data-action="dcLimparTestes">Excluir pedidos de teste</button></div></div>
      </div>
      <div class="c-5"><div class="glass card" style="position:sticky;top:84px"><div class="card-h"><h3>${ic('eye')} Como o cliente vê</h3></div>${window.RMSOrder ? RMSOrder.iframePreview() : vitrine()}</div></div>
    </div>`;
  }

  /* ---------- 5. Entrega e retirada ---------- */
  function rEntrega() {
    const L = lc(), E = L.entrega;
    const tg = (k, rot, sub) => `<div class="li"><div class="li-main"><div class="li-t">${rot}</div><div class="li-s">${sub}</div></div><button class="toggle ${E[k] ? 'on' : ''}" data-action="dcTgl" data-id="entrega.${k}" aria-label="${rot}"></button></div>`;
    const emRota = pedidos().filter(d => d.stage === 'rota');
    return `<div class="grid">
      <div class="c-5 glass card"><div class="card-h"><h3>${ic('bag')} Modalidades</h3></div><div class="list">
        ${tg('entrega', 'Entrega (delivery)', 'O cliente recebe no endereço')}${tg('retirada', 'Retirada no balcão', 'O cliente busca na loja')}${tg('mesa', 'Consumo no local (QR da mesa)', 'Pedido feito pela mesa')}</div>
        <div class="card-h" style="margin-top:14px"><h3>${ic('sliders')} Regras</h3></div>
        <div class="row wrap" style="gap:10px">
          <div class="field" style="flex:1;min-width:130px"><label>Pedido mínimo (R$)</label><input class="input" type="number" step="0.01" min="0" data-bind="entrega.pedidoMinimo" data-t="num" value="${E.pedidoMinimo}"></div>
          <div class="field" style="flex:1;min-width:130px"><label>Frete grátis acima de (R$, 0 = nunca)</label><input class="input" type="number" step="0.01" min="0" data-bind="entrega.freteGratis" data-t="num" value="${E.freteGratis}"></div>
          <div class="field" style="flex:1;min-width:130px"><label>Taxa padrão (fora das zonas)</label><input class="input" type="number" step="0.01" min="0" data-bind="entrega.taxaPadrao" data-t="num" value="${E.taxaPadrao}"></div>
          <div class="field" style="flex:1;min-width:130px"><label>Tempo de entrega padrão (min)</label><input class="input" type="number" min="1" data-bind="entrega.tempoEntrega" data-t="num" value="${E.tempoEntrega}"></div>
          <div class="field" style="flex:1;min-width:130px"><label>Tempo para retirada (min)</label><input class="input" type="number" min="1" data-bind="entrega.tempoRetirada" data-t="num" value="${E.tempoRetirada}"></div>
        </div></div>
      <div class="c-7 glass card"><div class="card-h"><h3>${ic('pin')} Zonas e taxas de entrega</h3><button class="btn sm primary" data-action="dcZonaNova">${ic('plus')} Zona</button></div>
        <table class="table no-cards"><thead><tr><th>Bairro / região</th><th>Taxa (R$)</th><th>Tempo (min)</th><th>Ativa</th><th></th></tr></thead><tbody>
        ${E.zonas.map((z, i) => `<tr><td><input class="input" data-bind="entrega.zonas.${i}.nome" value="${esc(z.nome)}"></td><td><input class="input" type="number" step="0.01" min="0" data-bind="entrega.zonas.${i}.taxa" data-t="num" value="${z.taxa}" style="width:100px"></td><td><input class="input" type="number" min="1" data-bind="entrega.zonas.${i}.tempo" data-t="num" value="${z.tempo}" style="width:90px"></td><td><button class="toggle ${z.on ? 'on' : ''}" data-action="dcTgl" data-id="entrega.zonas.${i}.on"></button></td><td><button class="btn sm ghost" data-action="dcZonaExcluir" data-id="${z.id}">${ic('x')}</button></td></tr>`).join('') || '<tr><td colspan="5" class="muted">Nenhuma zona. Pedidos usarão a taxa padrão.</td></tr>'}
        </tbody></table></div>
      <div class="c-7 glass card"><div class="card-h"><h3>${ic('users')} Entregadores</h3><button class="btn sm primary" data-action="dcDriverNovo">${ic('plus')} Entregador</button></div>
        <div class="list">${DRIVERS.map((x, i) => `<div class="li"><span class="avatar" style="width:32px;height:32px;font-size:11px">${esc(x.avatar || x.name.slice(0, 2).toUpperCase())}</span><div class="li-main"><div class="li-t">${esc(x.name)}</div><div class="li-s">${x.today || 0} entregas hoje${x.rating ? ' · ★ ' + x.rating : ''}</div></div>
          <select class="select" data-dc-driver="${i}" style="width:auto">${['disponível', 'em rota', 'folga'].map(st => `<option ${x.status === st ? 'selected' : ''}>${st}</option>`).join('')}</select><button class="btn sm ghost" data-action="dcDriverExcluir" data-id="${i}">${ic('x')}</button></div>`).join('') || '<p class="muted">Nenhum entregador.</p>'}</div>
        <p class="muted" style="font-size:12px">Mesma lista de Cadastros → Entregadores.</p></div>
      <div class="c-5 glass card"><div class="card-h"><h3>${ic('bike')} Em rota agora</h3><span class="tag">${emRota.length}</span></div>
        ${emRota.length ? `<div class="list">${emRota.map(d => `<div class="li clickable" data-action="dcDetalhe" data-id="${d.id}"><div class="li-main"><div class="li-t">${d.code} · ${esc(d.customer)}</div><div class="li-s">${esc(d.driver || '—')} · ${esc((d.endereco && d.endereco.bairro) || d.zone || '')}</div></div><span class="muted" style="font-size:12px">${desde(d)}</span></div>`).join('')}</div>` : '<p class="muted" style="font-size:13px">Nenhuma entrega em rota.</p>'}</div>
    </div>`;
  }

  /* ---------- 6. Pagamentos ---------- */
  function rPagamentos() {
    const L = lc(), P = L.pagamentos;
    const lista = noPeriodo(pedidos()).filter(d => !d.teste);
    const pend = pedidos().filter(d => !d.teste && d.pagamento.status !== 'pago' && d.pagamento.metodo !== 'pdv' && !['cancelado', 'recusado'].includes(d.stage));
    const m = metricas(lista);
    const pix = P.pix.chave ? (() => { try { return pixBRCode({ chave: P.pix.chave, nome: P.pix.nome, cidade: P.pix.cidade, valor: +DC.pixValor, txid: 'TESTE' }); } catch (e) { return ''; } })() : '';
    const tg = (k, rot, sub) => `<div class="li"><div class="li-main"><div class="li-t">${rot}</div><div class="li-s">${sub}</div></div><button class="toggle ${P.metodos[k] ? 'on' : ''}" data-action="dcTgl" data-id="pagamentos.metodos.${k}"></button></div>`;
    return `<div class="grid">
      <div class="c-5 glass card"><div class="card-h"><h3>${ic('card')} Formas aceitas</h3></div><div class="list">
        ${tg('pix', 'Pix', 'Copia-e-cola / QR')}${tg('credito', 'Cartão de crédito', 'Na entrega ou no balcão')}${tg('debito', 'Cartão de débito', 'Na entrega ou no balcão')}${tg('dinheiro', 'Dinheiro', 'Com troco')}${tg('vr', 'Vale-refeição', 'Bandeiras aceitas pela maquininha')}
        <div class="li"><div class="li-main"><div class="li-t">Perguntar “troco para quanto?”</div><div class="li-s">Quando o pagamento for em dinheiro</div></div><button class="toggle ${P.troco ? 'on' : ''}" data-action="dcTgl" data-id="pagamentos.troco"></button></div></div></div>
      <div class="c-7 glass card"><div class="card-h"><h3>${ic('pix')} Pix da loja</h3></div>
        <div class="row wrap" style="gap:10px"><div class="field" style="flex:2;min-width:200px"><label>Chave Pix</label><input class="input" data-bind="pagamentos.pix.chave" data-rr="1" value="${esc(P.pix.chave)}" placeholder="CNPJ, e-mail, telefone ou aleatória"></div>
          <div class="field" style="flex:1;min-width:150px"><label>Nome do recebedor</label><input class="input" data-bind="pagamentos.pix.nome" data-rr="1" value="${esc(P.pix.nome)}"></div>
          <div class="field" style="flex:1;min-width:130px"><label>Cidade</label><input class="input" data-bind="pagamentos.pix.cidade" data-rr="1" value="${esc(P.pix.cidade)}"></div></div>
        ${pix ? `<div class="row wrap" style="gap:14px;margin-top:12px;align-items:flex-start">${qrSvg(pix, 140)}<div style="flex:1;min-width:200px"><div class="field"><label>Valor de teste (R$)</label><div class="row" style="gap:8px"><input class="input" id="dcPixV" type="number" step="0.01" min="0.01" value="${esc(DC.pixValor)}"><button class="btn" data-action="dcPixGerar">Gerar</button></div></div>
          <textarea class="input" rows="3" readonly style="margin-top:8px;font-family:var(--mono);font-size:11px">${esc(pix)}</textarea><button class="btn sm" data-action="dcCopiar" data-id="${esc(pix)}" style="margin-top:6px">${ic('split')} Copiar Pix copia-e-cola</button>
          <p class="muted" style="font-size:11.5px">Código Pix real para a sua chave: pode ser lido por qualquer app de banco. A confirmação do recebimento é feita manualmente (“Marcar como pago”) até a integração com o provedor de pagamentos.</p></div></div>` : '<p class="muted" style="font-size:12.5px;margin-top:10px">Informe a chave Pix para gerar o QR e o copia-e-cola.</p>'}</div>
      <div class="c-7 glass card"><div class="card-h"><h3>${ic('clock')} A receber</h3><span class="tag ${pend.length ? 'warn' : ''}">${pend.length}</span></div>
        ${pend.length ? `<table class="table no-cards"><thead><tr><th>Pedido</th><th>Cliente</th><th>Forma</th><th class="r">Valor</th><th></th></tr></thead><tbody>${pend.map(d => `<tr><td><b>${d.code}</b></td><td>${esc(d.customer)}</td><td>${PAGS[d.pagamento.metodo] || esc(d.pagamento.metodo)}</td><td class="r num">${brl(d.total)}</td><td><button class="btn sm" data-action="dcPago" data-id="${d.id}">Marcar pago</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted" style="font-size:13px">Nenhum pagamento pendente.</p>'}</div>
      <div class="c-5 glass card"><div class="card-h"><h3>${ic('cash')} Recebido por forma</h3></div>${filtroPeriodo()}${hb(m.porPag, k => PAGS[k] || k, null, v => brl(v))}</div>
    </div>`;
  }

  /* ---------- 7. Promoções e cupons ---------- */
  function rPromocoes() {
    const L = lc();
    const TIPO = { pct: 'Percentual', valor: 'Valor fixo', frete: 'Frete grátis' };
    const valorCupom = c => c.tipo === 'pct' ? `${c.valor}%` : c.tipo === 'valor' ? brl(c.valor) : 'frete';
    return `<div class="glass card"><div class="card-h"><h3>${ic('gift')} Cupons</h3><button class="btn sm primary" data-action="dcCupom" data-id="">${ic('plus')} Cupom</button></div>
      <table class="table"><thead><tr><th>Código</th><th>Tipo</th><th>Desconto</th><th>Mínimo</th><th>Validade</th><th>Usos</th><th>Ativo</th><th></th></tr></thead><tbody>
      ${L.cupons.map(c => `<tr><td><b>${esc(c.codigo)}</b><div class="muted" style="font-size:12px">${esc(c.desc || '')}</div></td><td>${TIPO[c.tipo]}</td><td>${valorCupom(c)}</td><td>${c.minimo ? brl(c.minimo) : '—'}</td><td>${c.validade ? new Date(c.validade + 'T12:00:00').toLocaleDateString('pt-BR') : 'sem validade'}${c.validade && isoDia() > c.validade ? ' <span class="tag neg">vencido</span>' : ''}</td><td>${c.usos || 0}${+c.limite ? ' / ' + c.limite : ''}</td><td><button class="toggle ${c.on ? 'on' : ''}" data-action="dcCupomTgl" data-id="${c.id}"></button></td><td><button class="btn sm" data-action="dcCupom" data-id="${c.id}">Editar</button> <button class="btn sm ghost" data-action="dcCupomExcluir" data-id="${c.id}">${ic('x')}</button></td></tr>`).join('') || '<tr><td colspan="8" class="muted" style="text-align:center;padding:16px">Nenhum cupom.</td></tr>'}
      </tbody></table></div>
      <div class="glass card" style="margin-top:14px"><div class="card-h"><h3>${ic('percent')} Promoções de produtos</h3><button class="btn sm primary" data-action="dcPromo" data-id="">${ic('plus')} Promoção</button></div>
      <table class="table"><thead><tr><th>Promoção</th><th>Produtos</th><th>Desconto</th><th>Dias</th><th>Período</th><th>Ativa</th><th></th></tr></thead><tbody>
      ${L.promocoes.map(p => `<tr><td><b>${esc(p.nome)}</b></td><td>${(p.produtos || []).map(id => esc((PRODUCTS.find(x => x.id === id) || {}).name || '—')).join(', ')}</td><td>${p.pct}%</td><td>${p.dias && p.dias.length ? p.dias.map(i => DIAS[i].slice(0, 3)).join(', ') : 'todos'}</td><td>${p.ini || p.fim ? `${p.ini ? new Date(p.ini + 'T12:00:00').toLocaleDateString('pt-BR') : '…'} → ${p.fim ? new Date(p.fim + 'T12:00:00').toLocaleDateString('pt-BR') : '…'}` : 'sempre'}</td><td><button class="toggle ${p.on ? 'on' : ''}" data-action="dcPromoTgl" data-id="${p.id}"></button></td><td><button class="btn sm" data-action="dcPromo" data-id="${p.id}">Editar</button> <button class="btn sm ghost" data-action="dcPromoExcluir" data-id="${p.id}">${ic('x')}</button></td></tr>`).join('') || '<tr><td colspan="7" class="muted" style="text-align:center;padding:16px">Nenhuma promoção. O preço promocional aparece riscado no cardápio e é aplicado automaticamente.</td></tr>'}
      </tbody></table></div>`;
  }
  function editarCupom(c, novo) {
    if (!exigir('promocoes')) return;
    App.modal({
      title: novo ? 'Novo cupom' : `Editar cupom ${c.codigo}`,
      body: `<div class="stack"><div class="row wrap" style="gap:10px"><div class="field" style="flex:1;min-width:150px"><label>Código *</label><input class="input" id="cuCod" value="${esc(c.codigo)}" style="text-transform:uppercase" maxlength="20"></div>
        <div class="field" style="flex:1;min-width:150px"><label>Tipo</label><select class="select" id="cuTipo"><option value="pct" ${c.tipo === 'pct' ? 'selected' : ''}>Percentual (%)</option><option value="valor" ${c.tipo === 'valor' ? 'selected' : ''}>Valor fixo (R$)</option><option value="frete" ${c.tipo === 'frete' ? 'selected' : ''}>Frete grátis</option></select></div>
        <div class="field" style="flex:1;min-width:120px"><label>Desconto</label><input class="input" id="cuVal" type="number" step="0.01" min="0" value="${c.valor}"></div></div>
        <div class="row wrap" style="gap:10px"><div class="field" style="flex:1;min-width:130px"><label>Pedido mínimo (R$)</label><input class="input" id="cuMin" type="number" step="0.01" min="0" value="${c.minimo}"></div>
        <div class="field" style="flex:1;min-width:130px"><label>Validade (vazio = sem validade)</label><input class="input" id="cuVal2" type="date" value="${esc(c.validade)}"></div>
        <div class="field" style="flex:1;min-width:130px"><label>Limite de usos (0 = ilimitado)</label><input class="input" id="cuLim" type="number" min="0" value="${c.limite}"></div></div>
        <div class="field"><label>Descrição interna</label><input class="input" id="cuDesc" value="${esc(c.desc || '')}"></div></div>`,
      foot: `<button class="btn ghost" data-action="close">Cancelar</button><button class="btn primary" id="cuOk">Salvar</button>`,
      onMount: el => {
        $('#cuOk', el).onclick = () => {
          const cod = $('#cuCod', el).value.trim().toUpperCase().replace(/\s+/g, ''); const tipo = $('#cuTipo', el).value; const val = r2(+$('#cuVal', el).value);
          if (!cod) return App.toast('Informe o código', '', 'warn', 'alert');
          if (lc().cupons.some(x => x !== c && x.codigo === cod)) return App.toast('Código já existe', cod, 'warn', 'alert');
          if (tipo === 'pct' && (val <= 0 || val > 100)) return App.toast('Percentual entre 1 e 100', '', 'warn', 'alert');
          if (tipo === 'valor' && val <= 0) return App.toast('Informe o valor do desconto', '', 'warn', 'alert');
          Object.assign(c, { codigo: cod, tipo, valor: val, minimo: r2(+$('#cuMin', el).value), validade: $('#cuVal2', el).value, limite: Math.max(0, +$('#cuLim', el).value || 0), desc: $('#cuDesc', el).value.trim() });
          if (novo) lc().cupons.push(c);
          App.closeOverlay(); Store.save(); App.rerender(); App.toast('Cupom salvo', cod, 'pos', 'gift');
        };
      },
    });
  }
  function editarPromo(p, novo) {
    if (!exigir('promocoes')) return;
    App.modal({
      title: novo ? 'Nova promoção' : `Editar · ${esc(p.nome)}`, size: 'wide',
      body: `<div class="stack"><div class="row wrap" style="gap:10px"><div class="field" style="flex:2;min-width:200px"><label>Nome *</label><input class="input" id="prNome" value="${esc(p.nome)}" placeholder="ex.: Terça do risoto"></div><div class="field" style="flex:1;min-width:120px"><label>Desconto (%) *</label><input class="input" id="prPct" type="number" min="1" max="90" value="${p.pct}"></div></div>
        <div class="field"><label>Produtos *</label><div class="dc-check-grid">${PRODUCTS.map(x => `<label class="row" style="gap:6px;font-size:13px"><input type="checkbox" class="prP" value="${x.id}" ${(p.produtos || []).includes(x.id) ? 'checked' : ''}> ${esc(x.name)}</label>`).join('')}</div></div>
        <div class="field"><label>Dias da semana (nenhum = todos)</label><div class="row wrap" style="gap:10px">${DIAS.map((dn, i) => `<label class="row" style="gap:5px;font-size:13px"><input type="checkbox" class="prD" value="${i}" ${(p.dias || []).includes(i) ? 'checked' : ''}> ${dn.slice(0, 3)}</label>`).join('')}</div></div>
        <div class="row wrap" style="gap:10px"><div class="field" style="flex:1"><label>Início (opcional)</label><input class="input" id="prIni" type="date" value="${esc(p.ini || '')}"></div><div class="field" style="flex:1"><label>Fim (opcional)</label><input class="input" id="prFim" type="date" value="${esc(p.fim || '')}"></div></div></div>`,
      foot: `<button class="btn ghost" data-action="close">Cancelar</button><button class="btn primary" id="prOk">Salvar</button>`,
      onMount: el => {
        $('#prOk', el).onclick = () => {
          const nome = $('#prNome', el).value.trim(); const pct = +$('#prPct', el).value; const prods = $$('.prP', el).filter(x => x.checked).map(x => x.value);
          const ini = $('#prIni', el).value, fim = $('#prFim', el).value;
          if (!nome) return App.toast('Informe o nome', '', 'warn', 'alert');
          if (!(pct >= 1 && pct <= 90)) return App.toast('Desconto entre 1% e 90%', '', 'warn', 'alert');
          if (!prods.length) return App.toast('Escolha ao menos um produto', '', 'warn', 'alert');
          if (ini && fim && ini > fim) return App.toast('O início é depois do fim', '', 'warn', 'alert');
          Object.assign(p, { nome, pct, produtos: prods, dias: $$('.prD', el).filter(x => x.checked).map(x => +x.value), ini, fim });
          if (novo) lc().promocoes.push(p);
          App.closeOverlay(); Store.save(); App.rerender(); App.toast('Promoção salva', `${nome} · −${pct}%`, 'pos', 'percent');
        };
      },
    });
  }

  /* ---------- 8. Horários ---------- */
  function rHorarios() {
    const H = lc().horarios, s = statusLoja();
    return `<div class="grid">
      <div class="c-7 glass card"><div class="card-h"><h3>${ic('clock')} Semana</h3><span class="dc-status ${s.aberta ? 'on' : ''}"><i></i>${esc(s.txt)}</span></div>
        <div class="dc-week">${H.dias.map((d, i) => `<div class="row"><b style="width:90px">${DIAS[i]}</b><button class="toggle ${d.aberto ? 'on' : ''}" data-action="dcTgl" data-id="horarios.dias.${i}.aberto"></button>
          ${d.aberto ? `<input class="input" type="time" data-bind="horarios.dias.${i}.ini" data-rr="1" value="${d.ini}" style="width:auto"><span class="dim">às</span><input class="input" type="time" data-bind="horarios.dias.${i}.fim" data-rr="1" value="${d.fim}" style="width:auto">${minDe(d.fim) <= minDe(d.ini) ? '<span class="tag info">vira a noite</span>' : ''}<span class="dim" title="2º turno (opcional)">e</span><input class="input" type="time" data-bind="horarios.dias.${i}.ini2" data-rr="1" value="${d.ini2 || ''}" style="width:auto" aria-label="Início do 2º turno"><span class="dim">às</span><input class="input" type="time" data-bind="horarios.dias.${i}.fim2" data-rr="1" value="${d.fim2 || ''}" style="width:auto" aria-label="Fim do 2º turno">` : '<span class="muted">Fechado</span>'}</div>`).join('')}</div>
        <div class="row wrap" style="gap:8px;margin-top:12px"><button class="btn sm" data-action="dcHorCopiar">Copiar o horário de segunda para todos os dias abertos</button></div></div>
      <div class="c-5 glass card"><div class="card-h"><h3>${ic('pause')} Pausa agora</h3></div>
        <div class="row wrap" style="gap:8px">${s.pausa ? `<button class="btn primary" data-action="dcReabrir">${ic('play')} Reabrir</button>` : `<button class="btn" data-action="dcPausar" data-id="15">15 min</button><button class="btn" data-action="dcPausar" data-id="30">30 min</button><button class="btn" data-action="dcPausar" data-id="60">1 h</button><button class="btn warn" data-action="dcPausar" data-id="-1">Fechar até reabrir</button>`}</div>
        <div class="card-h" style="margin-top:16px"><h3>${ic('calendar')} Datas especiais</h3><button class="btn sm primary" data-action="dcExcNova">${ic('plus')} Data</button></div>
        ${H.excecoes.length ? `<div class="list">${H.excecoes.slice().sort((a, b) => a.data.localeCompare(b.data)).map(e => `<div class="li"><div class="li-main"><div class="li-t">${new Date(e.data + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' })}</div><div class="li-s">${e.fechado ? 'Fechado' : `Horário especial ${e.ini}–${e.fim}`}${e.nota ? ' · ' + esc(e.nota) : ''}</div></div><button class="btn sm ghost" data-action="dcExcExcluir" data-id="${e.id}">${ic('x')}</button></div>`).join('')}</div>` : '<p class="muted" style="font-size:13px">Feriados, eventos ou horários especiais.</p>'}</div>
    </div>`;
  }

  /* ---------- 9. Clientes ---------- */
  function rClientes() {
    const todos = pedidos().filter(d => !d.teste);
    const q = DC.cliQ.toLowerCase(), qd = q.replace(/\D/g, '');
    const stats = id => { const ps = todos.filter(d => d.clienteId === id); const c = ps.filter(d => d.stage === 'entregue'); return { n: ps.length, v: r2(soma(c, d => d.total)), ult: ps.length ? Math.max(...ps.map(d => d.criadoEm)) : 0 }; };
    const lista = CUSTOMERS.filter(c => !q || c.name.toLowerCase().includes(q) || (qd.length > 2 && String(c.phone || '').replace(/\D/g, '').includes(qd))).map(c => ({ c, s: stats(c.id) })).sort((a, b) => b.s.ult - a.s.ult || b.c.spend - a.c.spend);
    return `<div class="row wrap" style="gap:10px;margin-bottom:12px"><input class="input" id="dcCliQ" placeholder="Buscar por nome ou telefone" value="${esc(DC.cliQ)}" style="flex:1;min-width:220px"><button class="btn primary" data-action="dcCli" data-id="">${ic('plus')} Novo cliente</button></div>
      <p class="muted" style="font-size:12.5px;margin:-4px 0 12px">Mesma base de clientes do CRM (Clientes e Cadastros). Pedidos de delivery atualizam visitas, gasto e pontos de fidelidade.</p>
      <div class="glass card" style="padding:0"><table class="table"><thead><tr><th>Cliente</th><th>Telefone</th><th>Endereço principal</th><th>Pedidos delivery</th><th class="r">Gasto delivery</th><th>Último</th><th>Nível</th><th></th></tr></thead><tbody>
      ${lista.map(({ c, s }) => { const e = (c.enderecos || [])[0]; return `<tr><td><b>${esc(c.name)}</b></td><td>${esc(c.phone || '—')}</td><td class="muted">${e ? esc(`${e.rua || ''}, ${e.numero || ''} · ${e.bairro || ''}`) : '—'}</td><td>${s.n}</td><td class="r num">${brl(s.v)}</td><td class="muted">${s.ult ? dataHora(s.ult) : '—'}</td><td>${esc(c.tier || '—')}</td><td><button class="btn sm" data-action="dcCli" data-id="${c.id}">Editar</button> ${s.n ? `<button class="btn sm ghost" data-action="dcCliPedidos" data-id="${c.id}">Pedidos</button>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="8" class="muted" style="text-align:center;padding:20px">Nenhum cliente encontrado.</td></tr>'}
      </tbody></table></div>`;
  }
  function editarCliente(c, novo) {
    if (!exigir('clientes')) return;
    const e = (c.enderecos || [])[0] || { rua: '', numero: '', bairro: '', complemento: '', referencia: '', zonaId: '' };
    const zonas = lc().entrega.zonas;
    App.modal({
      title: novo ? 'Novo cliente' : `Editar · ${esc(c.name)}`,
      body: `<div class="stack"><div class="row wrap" style="gap:10px"><div class="field" style="flex:2;min-width:200px"><label>Nome *</label><input class="input" id="clNome" value="${esc(c.name)}"></div><div class="field" style="flex:1;min-width:150px"><label>Telefone</label><input class="input" id="clTel" value="${esc(c.phone || '')}" inputmode="tel"></div></div>
        <div class="card-h"><h3>${ic('pin')} Endereço principal</h3></div>
        <div class="row" style="gap:8px"><div class="field" style="flex:3"><label>Rua</label><input class="input" id="clRua" value="${esc(e.rua)}"></div><div class="field" style="flex:1"><label>Número</label><input class="input" id="clNum" value="${esc(e.numero)}"></div></div>
        <div class="row" style="gap:8px"><div class="field" style="flex:1"><label>Bairro</label><input class="input" id="clBai" value="${esc(e.bairro)}"></div><div class="field" style="flex:1"><label>Complemento</label><input class="input" id="clComp" value="${esc(e.complemento)}"></div></div>
        <div class="row" style="gap:8px"><div class="field" style="flex:1"><label>Referência</label><input class="input" id="clRef" value="${esc(e.referencia)}"></div><div class="field" style="flex:1"><label>Zona de entrega</label><select class="select" id="clZona"><option value="">—</option>${zonas.map(z => `<option value="${z.id}" ${z.id === e.zonaId ? 'selected' : ''}>${esc(z.nome)}</option>`).join('')}</select></div></div>
        ${(c.enderecos || []).length > 1 ? `<p class="muted" style="font-size:12px">${c.enderecos.length - 1} outro(s) endereço(s) salvos de pedidos anteriores.</p>` : ''}</div>`,
      foot: `<button class="btn ghost" data-action="close">Cancelar</button><button class="btn primary" id="clOk">Salvar</button>`,
      onMount: el => {
        $('#clOk', el).onclick = () => {
          const nome = $('#clNome', el).value.trim(), tel = $('#clTel', el).value.trim();
          if (!nome) return App.toast('Informe o nome', '', 'warn', 'alert');
          if (tel && CUSTOMERS.some(x => x !== c && String(x.phone || '').replace(/\D/g, '') === tel.replace(/\D/g, '') && tel.replace(/\D/g, ''))) return App.toast('Telefone já cadastrado', 'Outro cliente usa este telefone.', 'warn', 'alert');
          const end = { rua: $('#clRua', el).value.trim(), numero: $('#clNum', el).value.trim(), bairro: $('#clBai', el).value.trim(), complemento: $('#clComp', el).value.trim(), referencia: $('#clRef', el).value.trim(), zonaId: $('#clZona', el).value };
          c.name = nome; c.phone = tel; c.enderecos = Array.isArray(c.enderecos) ? c.enderecos : [];
          if (end.rua || end.bairro) { if (c.enderecos.length) c.enderecos[0] = end; else c.enderecos.push(end); }
          if (novo) CUSTOMERS.push(c);
          App.closeOverlay(); Store.save(); App.rerender(); App.toast('Cliente salvo', nome, 'pos', 'heart');
        };
      },
    });
  }

  /* ---------- 10. Relatórios ---------- */
  function rRelatorios() {
    const lista = noPeriodo(pedidos()); const m = metricas(lista);
    const serie = serieFat(m.concl);
    return filtroPeriodo() + `<div class="row between wrap" style="gap:10px;margin-bottom:12px"><span class="muted" style="font-size:12.5px">${m.total} pedido(s) no período${m.testes ? ` · ${m.testes} de teste ignorado(s)` : ''}</span><button class="btn" data-action="dcCSV">${ic('file')} Exportar CSV</button></div>
      <div class="dc-kpis">
        ${UI.kpi({ label: 'Faturamento', icon: 'cash', value: fmt.k(m.fat).replace('R$ ', ''), unit: 'R$', foot: `${m.concluidos} concluído(s)` })}
        ${UI.kpi({ label: 'Ticket médio', icon: 'percent', value: fmt.brl(m.ticket).replace('R$ ', ''), unit: 'R$', foot: 'por pedido concluído' })}
        ${UI.kpi({ label: 'Cancelamento', icon: 'x', value: m.total ? fmt.pct(m.cancelados / m.total, 0) : '—', foot: `${m.cancelados} pedido(s)` })}
        ${UI.kpi({ label: 'Tempo de preparo', icon: 'flame', value: m.tPreparo != null ? fmt.n(m.tPreparo) : '—', unit: m.tPreparo != null ? 'min' : '', foot: 'aceite → pronto' })}
        ${UI.kpi({ label: 'Tempo de entrega', icon: 'bike', value: m.tEntrega != null ? fmt.n(m.tEntrega) : '—', unit: m.tEntrega != null ? 'min' : '', foot: 'pronto → entregue' })}
        ${UI.kpi({ label: 'Descontos', icon: 'gift', value: fmt.k(soma(m.concl, d => d.desconto)).replace('R$ ', ''), unit: 'R$', foot: 'cupons aplicados' })}
      </div>
      <div class="grid" style="margin-top:14px">
        <div class="c-12 glass card"><div class="card-h"><h3>${ic('trend')} ${esc(serie.titulo)}</h3></div>${m.fat ? charts.bars({ items: serie.itens, h: 210, yfmt: v => fmt.k(v), color: 'var(--pos)' }) : '<p class="muted" style="font-size:13px">Sem pedidos concluídos no período.</p>'}</div>
        <div class="c-4 glass card"><div class="card-h"><h3>Por canal</h3></div>${hb(m.porOrigem, k => (ORIGENS[k] || [k])[0], corOrigem)}</div>
        <div class="c-4 glass card"><div class="card-h"><h3>Por modalidade</h3></div>${hb(m.porMod, k => (MODS[k] || [k])[0], null)}</div>
        <div class="c-4 glass card"><div class="card-h"><h3>Por forma de pagamento</h3></div>${hb(m.porPag, k => PAGS[k] || k, null, v => brl(v))}</div>
        <div class="c-6 glass card"><div class="card-h"><h3>${ic('star')} Produtos mais vendidos</h3></div>
          ${m.top.length ? `<table class="table no-cards"><thead><tr><th>Produto</th><th class="r">Qtd.</th><th class="r">Receita</th></tr></thead><tbody>${m.top.slice(0, 12).map(p => `<tr><td>${esc(p.nome)}</td><td class="r num">${p.q}</td><td class="r num">${brl(p.v)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted" style="font-size:13px">Sem vendas concluídas.</p>'}</div>
        <div class="c-6 glass card"><div class="card-h"><h3>${ic('x')} Cancelamentos e recusas por motivo</h3></div>${hb(m.motivos, k => esc(k), () => 'var(--neg)')}
          <div class="card-h" style="margin-top:14px"><h3>${ic('gift')} Cupons</h3></div>
          ${Object.keys(m.cupons).length ? `<table class="table no-cards"><tbody>${Object.entries(m.cupons).map(([k, v]) => `<tr><td><b>${esc(k)}</b></td><td class="r">${v.usos} uso(s)</td><td class="r num">−${brl(v.desc)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted" style="font-size:13px">Nenhum cupom usado no período.</p>'}</div>
      </div>`;
  }

  /* ---------- 11. Configurações ---------- */
  function rConfig() {
    const L = lc(), C = L.config;
    const tg = (k, rot, sub) => `<div class="li"><div class="li-main"><div class="li-t">${rot}</div><div class="li-s">${sub}</div></div><button class="toggle ${C[k] ? 'on' : ''}" data-action="dcTgl" data-id="config.${k}"></button></div>`;
    const papeis = Object.keys(PERM_PADRAO);
    return `<div class="grid">
      <div class="c-6 glass card"><div class="card-h"><h3>${ic('zap')} Operação</h3></div><div class="list">
        ${tg('aceiteAuto', 'Aceitar pedidos automaticamente', 'Pedidos vão direto para a cozinha')}${tg('som', 'Som de novo pedido', 'Alerta sonoro na chegada')}${tg('exigirTelefone', 'Exigir telefone', 'Em entrega e retirada')}${tg('permitirObs', 'Permitir observações', 'No pedido e em cada item')}</div>
        <div class="row wrap" style="gap:10px;margin-top:12px">
          <div class="field" style="flex:1;min-width:150px"><label>Tempo de preparo padrão (min)</label><input class="input" type="number" min="1" data-bind="config.tempoPreparo" data-t="num" value="${C.tempoPreparo}"></div>
          <div class="field" style="flex:1;min-width:150px"><label>Alerta de atraso após (min)</label><input class="input" type="number" min="5" data-bind="config.alertaAtraso" data-t="num" value="${C.alertaAtraso}"></div></div></div>
      <div class="c-6 glass card"><div class="card-h"><h3>${ic('box')} Estoque</h3></div>
        <p class="muted" style="font-size:12.5px;margin-top:0">Baixa automática de embalagem a cada pedido de entrega ou retirada concluído (insumo do Estoque).</p>
        <div class="row wrap" style="gap:10px"><div class="field" style="flex:2;min-width:180px"><label>Insumo de embalagem</label><select class="select" data-bind="config.embalagem.insumo"><option value="">Não baixar embalagem</option>${INVENTORY.map(i => `<option value="${i.id}" ${i.id === C.embalagem.insumo ? 'selected' : ''}>${esc(i.name)} (${fmt.n(i.qty, 1)} ${i.unit})</option>`).join('')}</select></div>
          <div class="field" style="flex:1;min-width:110px"><label>Qtd. por pedido</label><input class="input" type="number" min="0" step="0.5" data-bind="config.embalagem.qtd" data-t="num" value="${C.embalagem.qtd}"></div></div>
        <div class="card-h" style="margin-top:14px"><h3>${ic('link')} Canais</h3></div>
        <div class="list">${STORES.map((s, i) => `<div class="li"><div class="li-main"><div class="li-t">${esc(s.name)}</div><div class="li-s">${s.on ? 'Recebendo pedidos' : 'Pausado'}</div></div><button class="toggle ${s.on ? 'on' : ''}" data-action="dcCanal" data-id="${i}"></button></div>`).join('')}</div>
        <p class="muted" style="font-size:12px">Sistema próprio: os pedidos chegam pelos seus canais — RMS Order, telefone/WhatsApp/balcão e QR Code.</p></div>
      <div class="c-6 glass card"><div class="card-h"><h3>${ic('x')} Motivos</h3></div>
        <div class="field"><label>Motivos de recusa (um por linha)</label><textarea class="input" rows="4" data-bind="config.motivosRecusa" data-t="lines">${esc(C.motivosRecusa.join('\n'))}</textarea></div>
        <div class="field" style="margin-top:10px"><label>Motivos de cancelamento (um por linha)</label><textarea class="input" rows="5" data-bind="config.motivosCancel" data-t="lines">${esc(C.motivosCancel.join('\n'))}</textarea></div></div>
      <div class="c-6 glass card"><div class="card-h"><h3>${ic('shield')} Permissões por cargo</h3></div>
        ${App.state.role === 'dono' ? `<div style="overflow-x:auto"><table class="table no-cards dc-perm"><thead><tr><th>Área</th>${papeis.map(r => `<th>${ROLES[r].name}</th>`).join('')}</tr></thead><tbody>
        ${AREAS_DC.map(([k, n]) => `<tr><td>${n}</td>${papeis.map(r => `<td><input type="checkbox" data-dc-perm="${r}:${k}" ${pode(k, r) ? 'checked' : ''}></td>`).join('')}</tr>`).join('')}
        </tbody></table></div><p class="muted" style="font-size:12px">O Dono sempre tem acesso total.</p>` : '<p class="muted" style="font-size:13px">Somente o Dono altera permissões.</p>'}</div>
      <div class="c-12 glass card"><div class="card-h"><h3>${ic('file')} Dados</h3></div>
        <div class="row wrap" style="gap:8px"><button class="btn" data-action="dcExportarCfg">${ic('file')} Exportar configuração (JSON)</button><button class="btn ghost neg" data-action="dcRestaurar">Restaurar configurações padrão desta unidade</button></div>
        <p class="muted" style="font-size:12px">As configurações são por unidade (${esc(CONFIG.unit)}). Pedidos, produtos e clientes não são afetados pela restauração.</p></div>
    </div>`;
  }

  /* ================================================================ VIEW ================================================================ */
  const RENDER = { visao: rVisao, pedidos: rPedidos, cardapio: rCardapio, loja: rLoja, entrega: rEntrega, pagamentos: rPagamentos, promocoes: rPromocoes, horarios: rHorarios, clientes: rClientes, relatorios: rRelatorios, config: rConfig };
  const SUB = {
    visao: 'Pedidos, faturamento e canais no período escolhido.', pedidos: 'Aceite, preparo, despacho e conclusão — com a origem de cada pedido.',
    cardapio: 'Produtos, categorias e adicionais exibidos nos canais de pedido.', loja: 'Identidade visual, situação da loja, link e QR Codes.',
    entrega: 'Modalidades, zonas, taxas e entregadores.', pagamentos: 'Formas aceitas, Pix da loja e valores a receber.',
    promocoes: 'Cupons de desconto e preços promocionais.', horarios: 'Abertura automática, pausas e datas especiais.',
    clientes: 'Clientes do delivery, endereços e histórico.', relatorios: 'Desempenho por canal, modalidade, produto e pagamento.',
    config: 'Regras de operação, estoque, canais e permissões.',
  };

  const def = {
    id: 'delivery', title: 'Delivery', icon: 'bike', live: true, desc: 'Central de pedidos: RMS Order, delivery tradicional e QR Code',
    badge: () => DELIVERY.filter(d => daLoja(d) && (d.stage === 'novo' || d.stage === 'pronto')).length,
    render() {
      normalizarTodos();
      const aba = abaAtual();
      if (!aba) return UI.head({ title: 'Delivery', sub: 'Seu cargo não tem acesso às áreas do Delivery.' });
      const todos = pedidos(); const s = statusLoja();
      const nNovos = todos.filter(d => d.stage === 'novo').length, nAtivos = todos.filter(d => ATIVOS.includes(d.stage)).length;
      const nav = AREAS_DC.filter(([k]) => pode(k)).map(([k, n, i]) => `<button class="${k === aba ? 'on' : ''}" data-action="dcAba" data-id="${k}">${ic(i)}<span>${n}</span>${k === 'pedidos' && nNovos ? `<span class="dc-n">${nNovos}</span>` : ''}</button>`).join('');
      let corpo = '';
      try { corpo = RENDER[aba](); } catch (e) { console.error(e); corpo = `<div class="glass card"><b class="neg">Não foi possível exibir esta área.</b><p class="muted">${esc(e.message)}</p></div>`; }
      const area = AREAS_DC.find(a => a[0] === aba);
      return UI.head({
        eyebrow: `<span class="dc-status ${s.aberta ? 'on' : ''}"><i></i>${esc(s.txt)}</span> · ${nAtivos} ativo(s) · ${esc(CONFIG.unit)}`,
        title: `Delivery <em>· ${area[1]}</em>`, sub: SUB[aba],
        actions: `${pode('cardapio') ? `<button class="btn" data-action="dcPreview">${ic('eye')} Cardápio</button>` : ''}${pode('pedidos') && App.state.role !== 'entregador' ? `<button class="btn primary" data-action="dcNovo">${ic('plus')} Novo pedido</button>` : ''}`,
      }) + `<div class="dc-wrap"><nav class="dc-nav glass" aria-label="Áreas do Delivery">${nav}</nav><div class="dc-main">${corpo}</div></div>`;
    },
    mount(el) {
      if (window.RMSOrder) RMSOrder.aoMontar(abaAtual(), el);
      App.tickers.push(() => {
        const lim = +lc().config.alertaAtraso || 40;
        document.querySelectorAll('[data-dc-since]').forEach(el => { const min = Math.max(0, Math.floor((Date.now() - +el.dataset.dcSince) / 60000)); const t = min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`; if (el.textContent !== t) el.textContent = t; el.classList.toggle('neg', el.dataset.dcAtivo === '1' && min > lim); });
      });
    },
  };
  App.views.delivery = def; // substitui a tela antiga (mesmo id, mesmos dados)

  /* ================================================================ AÇÕES ================================================================ */
  const comD = fn => (el, id) => { const d = achar(id); if (!d) return App.toast('Pedido não encontrado', '', 'warn', 'alert'); fn(d, el); };
  const pedidoAtivoOk = d => { if (!ATIVOS.includes(d.stage)) { App.toast('Pedido já encerrado', `${d.code} · ${ST[d.stage][0]}`, 'warn', 'alert'); return false; } return true; };
  const gerir = () => { if (App.state.role === 'entregador') { App.toast('Acesso restrito', 'Entregadores só despacham e confirmam entregas.', 'warn', 'lock'); return false; } return exigir('pedidos'); };

  Object.assign(App.actions, {
    dcAba: (el, id) => { location.hash = '#/delivery/' + id; },
    dcPeriodo: (el, id) => { DC.periodo = id; App.rerender(); },
    dcPeriodoCustom: () => { DC.de = ($('#dcDe') || {}).value || ''; DC.ate = ($('#dcAte') || {}).value || ''; if (DC.de && DC.ate && DC.de > DC.ate) return App.toast('Período inválido', 'A data inicial é depois da final.', 'warn', 'alert'); App.rerender(); },
    dcVis: (el, id) => { DC.vis = id; App.rerender(); },
    dcFSt: (el, id) => { DC.fSt = id; App.rerender(); },
    dcNovo: () => { if (gerir()) abrirConstrutor({}); },
    dcTeste: (el, id) => { App.closeOverlay(); if (!gerir()) return; abrirConstrutor({ origem: id, teste: true, modalidade: id === 'qrcode' ? 'mesa' : 'entrega', mesa: id === 'qrcode' ? String((TABLES.find(t => t.status === 'livre') || TABLES[0] || {}).num || 1) : '' }); },
    dcDetalhe: comD(d => detalhe(d)),
    dcAceitar: comD(d => { if (!gerir() || !pedidoAtivoOk(d)) return; App.closeOverlay(); pedirTempo(d); }),
    dcRecusar: comD(d => { if (!gerir() || !pedidoAtivoOk(d)) return; App.closeOverlay(); pedirMotivo(d, 'recusado'); }),
    dcCancelar: comD(d => { if (!gerir() || !pedidoAtivoOk(d)) return; App.closeOverlay(); pedirMotivo(d, 'cancelado'); }),
    dcPronto: comD(d => { if (!gerir() || !pedidoAtivoOk(d)) return; App.closeOverlay(); Store.tx(() => mudarStage(d, 'pronto')); App.toast(`${d.code} pronto`, d.modalidade === 'entrega' ? 'Aguardando despacho' : d.modalidade === 'mesa' ? 'Levar à mesa' : 'Aguardando retirada', 'pos', 'check'); App.rerender(); App.dock(); }),
    dcDespachar: comD(d => { if (!exigir('pedidos') || !pedidoAtivoOk(d)) return; App.closeOverlay(); pedirEntregador(d); }),
    dcConcluir: comD(d => { if (!exigir('pedidos') || !pedidoAtivoOk(d)) return; App.closeOverlay(); Store.tx(() => mudarStage(d, 'entregue')); App.toast(`${d.code} concluído`, d.teste ? 'Pedido de teste — sem lançamento' : d.finPdv ? 'Cobrança pelo PDV' : `${brl(d.total)} lançado no caixa, estoque e CRM`, 'pos', 'check'); App.rerender(); App.dock(); }),
    dcPago: comD(d => { if (!exigir('pagamentos')) return; d.pagamento.status = 'pago'; d.pagamento.em = Date.now(); d.eventos.push({ st: d.stage, em: Date.now(), por: quem(), nota: `Pagamento confirmado (${PAGS[d.pagamento.metodo] || d.pagamento.metodo})` }); Store.save(); App.closeOverlay(); App.toast('Pagamento confirmado', `${d.code} · ${brl(d.total)}`, 'pos', 'cash'); App.rerender(); }),
    dcImprimir: comD(d => {
      const lj = lc().loja, e = d.endereco;
      imprimir(`<h1>${esc(lj.nome || CONFIG.restaurant)}</h1><div>Pedido <b>${d.code}</b> · ${dataHora(d.criadoEm)}</div><div>${ORIGENS[d.origem][0]} · ${MODS[d.modalidade][0]}${d.mesa ? ' · Mesa ' + esc(d.mesa) : ''}${d.teste ? ' · TESTE' : ''}</div><hr>
        <div><b>${esc(d.customer)}</b> ${esc(d.telefone || '')}</div>${e ? `<div>${esc([e.rua, e.numero].filter(Boolean).join(', '))} ${esc(e.complemento || '')}<br>${esc(e.bairro || '')} ${e.referencia ? '· Ref.: ' + esc(e.referencia) : ''}</div>` : ''}<hr>
        <table>${d.linhas.map(l => `<tr><td>${l.q}x ${esc(l.nome)}${l.adicionais.length ? '<br>&nbsp;&nbsp;+ ' + l.adicionais.map(a => esc(a.nome)).join(', ') : ''}${l.obs ? '<br>&nbsp;&nbsp;Obs: ' + esc(l.obs) : ''}</td><td class="r">${brl(l.preco * l.q)}</td></tr>`).join('')}</table><hr>
        <table><tr><td>Subtotal</td><td class="r">${brl(d.subtotal)}</td></tr>${d.taxaEntrega ? `<tr><td>Entrega</td><td class="r">${brl(d.taxaEntrega)}</td></tr>` : ''}${d.desconto ? `<tr><td>Desconto</td><td class="r">-${brl(d.desconto)}</td></tr>` : ''}<tr><td><b>TOTAL</b></td><td class="r"><b>${brl(d.total)}</b></td></tr></table>
        <div>Pagamento: ${PAGS[d.pagamento.metodo] || esc(d.pagamento.metodo)} (${d.pagamento.status === 'pago' ? 'pago' : 'a receber'})${d.pagamento.troco ? ` · troco para ${brl(d.pagamento.troco)}` : ''}</div>${d.obs ? `<hr><div>Obs.: ${esc(d.obs)}</div>` : ''}`);
    }),
    dcCopiar: (el, txt) => { const ok = () => App.toast('Copiado', '', 'pos', 'check'); try { navigator.clipboard.writeText(txt).then(ok, () => { fallbackCopia(txt); ok(); }); } catch (e) { fallbackCopia(txt); ok(); } },
    dcPreview: () => abrirPreview(),

    // cardápio
    dcCardTab: (el, id) => { DC.cardTab = id; App.rerender(); },
    dcProdNovo: () => editarProduto({ id: uidD('p'), name: '', cat: (CATEGORIES[0] || {}).id, price: 0, cost: 0, sold: 0, st: 'quente', prep: 10, key: '', allergens: [], pitch: '', on: true, dlv: true, grupos: [] }, true),
    dcProdEditar: (el, id) => { const p = PRODUCTS.find(x => x.id === id); if (p) editarProduto(p, false); },
    dcProdDlv: (el, id) => { if (!exigir('cardapio')) return; const p = PRODUCTS.find(x => x.id === id); p.dlv = p.dlv === false; Store.save(); App.rerender(); App.toast(p.dlv ? 'Visível no delivery' : 'Oculto no delivery', p.name, 'pos', 'eye'); },
    dcProdOn: (el, id) => { if (!exigir('cardapio')) return; const p = PRODUCTS.find(x => x.id === id); p.on = p.on === false; AUDIT.unshift({ t: fmt.time(new Date()), who: quem(), what: 'Pausa de item', obj: p.name, why: 'Cardápio digital', before: p.on ? 'Pausado' : 'Disponível', after: p.on ? 'Disponível' : 'Pausado', ok: '—' }); Store.save(); App.rerender(); App.toast(p.on ? 'Produto disponível' : 'Produto pausado', `${p.name} · vale para toda a casa`, p.on ? 'pos' : 'warn', 'utensils'); },
    dcCatOculta: (el, id) => { if (!exigir('cardapio')) return; const c = CATEGORIES.find(x => x.id === id); c.dlvOculta = !c.dlvOculta; Store.save(); App.rerender(); },
    dcCatMover: (el, id) => {
      if (!exigir('cardapio')) return; const [cid, dir] = id.split(':');
      const cats = CATEGORIES.slice().sort((a, b) => (a.ordemDlv ?? 99) - (b.ordemDlv ?? 99)); const i = cats.findIndex(c => c.id === cid); const j = i + +dir;
      if (j < 0 || j >= cats.length) return; [cats[i], cats[j]] = [cats[j], cats[i]]; cats.forEach((c, k) => { c.ordemDlv = k; }); Store.save(); App.rerender();
    },
    dcGrupoNovo: () => editarGrupo({ id: uidD('g'), nome: '', min: 0, max: 0, opcoes: [{ id: uidD('o'), nome: '', preco: 0, on: true }] }, true),
    dcGrupoEditar: (el, id) => { const g = DLV.adicionais.find(x => x.id === id); if (g) editarGrupo(g, false); },
    dcGrupoExcluir: (el, id) => {
      if (!exigir('cardapio')) return; const g = DLV.adicionais.find(x => x.id === id); if (!g) return;
      const n = PRODUCTS.filter(p => (p.grupos || []).includes(id)).length;
      App.confirm({ title: 'Excluir grupo de adicionais', kind: 'neg', ok: 'Excluir', text: `Excluir “${g.nome}”?${n ? ` Ele será removido de ${n} produto(s).` : ''} Pedidos já feitos mantêm os adicionais escolhidos.`, onOk: () => { DLV.adicionais.splice(DLV.adicionais.indexOf(g), 1); PRODUCTS.forEach(p => { if (p.grupos) p.grupos = p.grupos.filter(x => x !== id); }); Store.save(); App.rerender(); App.toast('Grupo excluído', g.nome, 'pos', 'check'); } });
    },

    // loja e horários
    dcPausar: (el, id) => { if (!exigir(abaAtual())) return; const m = +id; lc().horarios.pausa = m === -1 ? -1 : Date.now() + m * 60000; feed('pause', m === -1 ? 'Loja online fechada manualmente' : `Loja online pausada por ${m} min`, 'warn'); Store.save(); App.rerender(); App.toast(m === -1 ? 'Loja fechada' : `Loja pausada por ${m} min`, 'Novos pedidos online ficam bloqueados', 'warn', 'pause'); },
    dcReabrir: () => { if (!exigir(abaAtual())) return; lc().horarios.pausa = 0; Store.save(); App.rerender(); App.toast('Loja reaberta', statusLoja().txt, 'pos', 'play'); },
    dcLimparImg: (el, path) => { if (!exigir('loja')) return; setPath(lc(), path, ''); salvo(); App.rerender(); },
    dcQrMesas: () => { const base = (lc().loja.site || 'https://lunorsistemas.online').replace(/\/+$/, ''); const sl = lc().loja.slug; if (!base) return App.toast('Informe o endereço do site', 'Onde a loja virtual está hospedada', 'warn', 'link'); if (!TABLES.some(t => t.qrToken)) return App.toast('Publique a loja primeiro', 'Os QR Codes seguros das mesas são gerados na publicação', 'warn', 'qr'); imprimir(`<h1>${esc(lc().loja.nome)} — QR Codes das mesas</h1>` + TABLES.filter(t => t.qrToken && t.qr !== false).map(t => `<div class="qr">${qrSvg(`${base}/${sl}/mesa/${t.qrToken}`, 150)}<div><b>Mesa ${t.num}</b></div><div style="font-size:11px">Aponte a câmera para ver o cardápio</div></div>`).join('')); },
    dcLimparTestes: () => { if (!exigir('loja')) return; const n = DELIVERY.filter(d => d.teste && daLoja(d)).length; if (!n) return App.toast('Nenhum pedido de teste', '', 'info', 'info'); App.confirm({ title: 'Excluir pedidos de teste', kind: 'neg', ok: `Excluir ${n}`, text: `Remove ${n} pedido(s) de teste desta unidade (e da cozinha, se estiverem lá). Pedidos reais não são afetados.`, onOk: () => { Store.tx(() => { for (let i = DELIVERY.length - 1; i >= 0; i--) { const d = DELIVERY[i]; if (d.teste && daLoja(d)) { tirarDaCozinha(d); liberarEntregador(d); DELIVERY.splice(i, 1); } } }); App.rerender(); App.dock(); App.toast('Pedidos de teste excluídos', `${n} removido(s)`, 'pos', 'check'); } }); },
    dcHorCopiar: () => { if (!exigir('horarios')) return; const H = lc().horarios; const seg = H.dias[1]; H.dias.forEach(d => { if (d.aberto) { d.ini = seg.ini; d.fim = seg.fim; d.ini2 = seg.ini2 || ''; d.fim2 = seg.fim2 || ''; } }); salvo(); App.rerender(); },
    dcExcNova: () => {
      if (!exigir('horarios')) return;
      App.modal({
        title: 'Data especial', size: 'narrow',
        body: `<div class="stack"><div class="field"><label>Data *</label><input class="input" type="date" id="exD" value="${isoDia()}"></div>
          <label class="row" style="gap:8px;font-size:13px"><input type="checkbox" id="exF" checked> Fechado o dia todo</label>
          <div class="row" style="gap:8px" id="exH"><div class="field" style="flex:1"><label>Abre</label><input class="input" type="time" id="exI" value="18:00"></div><div class="field" style="flex:1"><label>Fecha</label><input class="input" type="time" id="exFi" value="23:00"></div></div>
          <div class="field"><label>Observação</label><input class="input" id="exN" placeholder="ex.: Natal" maxlength="60"></div></div>`,
        foot: `<button class="btn ghost" data-action="close">Cancelar</button><button class="btn primary" id="exOk">Adicionar</button>`,
        onMount: el => {
          const sync = () => { $('#exH', el).style.display = $('#exF', el).checked ? 'none' : 'flex'; }; $('#exF', el).onchange = sync; sync();
          $('#exOk', el).onclick = () => { const data = $('#exD', el).value; if (!data) return App.toast('Informe a data', '', 'warn', 'alert'); const H = lc().horarios; H.excecoes = H.excecoes.filter(e => e.data !== data); H.excecoes.push({ id: uidD('ex'), data, fechado: $('#exF', el).checked, ini: $('#exI', el).value, fim: $('#exFi', el).value, nota: $('#exN', el).value.trim() }); App.closeOverlay(); salvo(); App.rerender(); };
        },
      });
    },
    dcExcExcluir: (el, id) => { if (!exigir('horarios')) return; const H = lc().horarios; H.excecoes = H.excecoes.filter(e => e.id !== id); salvo(); App.rerender(); },

    // entrega
    dcZonaNova: () => { if (!exigir('entrega')) return; lc().entrega.zonas.push({ id: uidD('z'), nome: 'Nova região', taxa: lc().entrega.taxaPadrao, tempo: lc().entrega.tempoEntrega, on: true }); salvo(); App.rerender(); },
    dcZonaExcluir: (el, id) => { if (!exigir('entrega')) return; const E = lc().entrega; E.zonas = E.zonas.filter(z => z.id !== id); salvo(); App.rerender(); },
    dcDriverNovo: () => {
      if (!exigir('entrega')) return;
      App.modal({ title: 'Novo entregador', size: 'narrow', body: `<div class="field"><label>Nome *</label><input class="input" id="dnN" maxlength="40"></div>`, foot: `<button class="btn ghost" data-action="close">Cancelar</button><button class="btn primary" id="dnOk">Adicionar</button>`,
        onMount: el => { $('#dnOk', el).onclick = () => { const n = $('#dnN', el).value.trim(); if (!n) return App.toast('Informe o nome', '', 'warn', 'alert'); if (DRIVERS.some(x => x.name.toLowerCase() === n.toLowerCase())) return App.toast('Já cadastrado', n, 'warn', 'alert'); DRIVERS.push({ name: n, status: 'disponível', today: 0, rating: 0, avatar: n.split(' ').map(s => s[0]).join('').slice(0, 2).toUpperCase() }); App.closeOverlay(); salvo(); App.rerender(); }; } });
    },
    dcDriverExcluir: (el, i) => { if (!exigir('entrega')) return; const x = DRIVERS[+i]; if (!x) return; if (x.status === 'em rota') return App.toast('Entregador em rota', 'Conclua as entregas antes de remover.', 'warn', 'bike'); App.confirm({ title: 'Remover entregador', kind: 'neg', ok: 'Remover', text: `Remover ${x.name}?`, onOk: () => { DRIVERS.splice(+i, 1); Store.save(); App.rerender(); } }); },

    // pagamentos
    dcPixGerar: () => { const v = r2(+($('#dcPixV') || {}).value); if (!(v > 0)) return App.toast('Valor inválido', '', 'warn', 'alert'); DC.pixValor = v.toFixed(2); App.rerender(); },

    // promoções
    dcCupom: (el, id) => { const c = id && lc().cupons.find(x => x.id === id); editarCupom(c || { id: uidD('cp'), codigo: '', tipo: 'pct', valor: 10, minimo: 0, validade: '', limite: 0, usos: 0, on: true, desc: '' }, !c); },
    dcCupomTgl: (el, id) => { if (!exigir('promocoes')) return; const c = lc().cupons.find(x => x.id === id); c.on = !c.on; Store.save(); App.rerender(); },
    dcCupomExcluir: (el, id) => { if (!exigir('promocoes')) return; const c = lc().cupons.find(x => x.id === id); App.confirm({ title: 'Excluir cupom', kind: 'neg', ok: 'Excluir', text: `Excluir o cupom ${esc(c.codigo)}? Pedidos já feitos mantêm o desconto.`, onOk: () => { lc().cupons = lc().cupons.filter(x => x.id !== id); Store.save(); App.rerender(); } }); },
    dcPromo: (el, id) => { const p = id && lc().promocoes.find(x => x.id === id); editarPromo(p || { id: uidD('pr'), nome: '', pct: 10, produtos: [], dias: [], ini: '', fim: '', on: true }, !p); },
    dcPromoTgl: (el, id) => { if (!exigir('promocoes')) return; const p = lc().promocoes.find(x => x.id === id); p.on = !p.on; Store.save(); App.rerender(); },
    dcPromoExcluir: (el, id) => { if (!exigir('promocoes')) return; const p = lc().promocoes.find(x => x.id === id); App.confirm({ title: 'Excluir promoção', kind: 'neg', ok: 'Excluir', text: `Excluir “${esc(p.nome)}”?`, onOk: () => { lc().promocoes = lc().promocoes.filter(x => x.id !== id); Store.save(); App.rerender(); } }); },

    // clientes
    dcCli: (el, id) => { const c = id && CUSTOMERS.find(x => x.id === id); editarCliente(c || { id: uidD('c'), name: '', phone: '', tier: 'Bronze', visits: 0, spend: 0, last: 0, freq: 0, ltv: 0, nps: null, channel: 'Delivery próprio', prefs: [], risk: 'baixo', pts: 0, enderecos: [], origem: 'delivery' }, !c); },
    dcCliPedidos: (el, id) => { const c = CUSTOMERS.find(x => x.id === id); DC.q = c ? c.name : ''; DC.vis = 'lista'; DC.fSt = 'todos'; DC.periodo = '30d'; location.hash = '#/delivery/pedidos'; },

    // relatórios
    dcCSV: () => {
      const lista = noPeriodo(pedidos()).filter(d => !d.teste);
      const cols = ['codigo', 'data', 'origem', 'canal', 'modalidade', 'status', 'cliente', 'telefone', 'bairro', 'subtotal', 'taxa_entrega', 'desconto', 'cupom', 'total', 'pagamento', 'situacao_pagamento', 'itens'];
      const cel = v => { const s = String(v ?? ''); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
      const num = v => String(r2(v)).replace('.', ',');
      const linhas = lista.map(d => [d.code, new Date(d.criadoEm).toLocaleString('pt-BR'), ORIGENS[d.origem][0], d.canalDetalhe, MODS[d.modalidade][0], ST[d.stage][0], d.customer, d.telefone, (d.endereco && d.endereco.bairro) || '', num(d.subtotal), num(d.taxaEntrega), num(d.desconto), d.cupom, num(d.total), PAGS[d.pagamento.metodo] || d.pagamento.metodo, d.pagamento.status, d.linhas.map(l => `${l.q}x ${esc(l.nome)}`).join(' | ')].map(cel).join(';'));
      Store.download(`delivery-${isoDia()}.csv`, '﻿' + [cols.join(';'), ...linhas].join('\n'), 'text/csv');
      App.toast('CSV exportado', `${lista.length} pedido(s)`, 'pos', 'file');
    },

    // configurações
    dcTgl: (el, path) => { if (!exigir(abaAtual())) return; setPath(lc(), path, !getPath(lc(), path)); salvo(); App.rerender(); },
    dcCanal: (el, i) => { if (!exigir('config')) return; const s = STORES[+i]; s.on = !s.on; salvo(); App.rerender(); },
    dcExportarCfg: () => { Store.download(`delivery-config-${slug(CONFIG.unit)}.json`, JSON.stringify({ unidade: CONFIG.unit, adicionais: DLV.adicionais, permissoes: permissoes(), loja: lc() }, null, 2), 'application/json'); },
    dcRestaurar: () => { if (!exigir('config')) return; App.confirm({ title: 'Restaurar padrões', kind: 'neg', ok: 'Restaurar', text: `Volta as configurações do Delivery da unidade ${CONFIG.unit} ao padrão (loja, entrega, pagamentos, horários, cupons e promoções). Pedidos, produtos e clientes não são alterados.`, onOk: () => { DLV.lojas[CONFIG.unit] = lojaPadrao(); Store.save(); App.rerender(); App.toast('Configurações restauradas', CONFIG.unit, 'pos', 'refresh'); } }); },
  });
  function fallbackCopia(t) { const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) { } ta.remove(); }

  /* ---------------------------------------------------------------- ligações de campos (salvam ao alterar) */
  // o "change" dispara durante o blur: redesenhar na hora remove nós que o navegador ainda está processando
  const rrDepois = () => setTimeout(() => { if (App.current === 'delivery') App.rerender(); }, 0);
  document.addEventListener('change', async e => {
    const t = e.target; if (!t || !t.closest || !t.closest('#view') || App.current !== 'delivery') return;
    if (t.dataset.bind) {
      if (!exigir(abaAtual())) { rrDepois(); return; }
      let v = t.type === 'checkbox' ? t.checked : t.value;
      const tp = t.dataset.t;
      if (tp === 'num') v = Math.max(0, +String(v).replace(',', '.') || 0);
      if (tp === 'lines') v = String(v).split('\n').map(s => s.trim()).filter(Boolean);
      if (tp === 'slug') v = slug(v);
      setPath(lc(), t.dataset.bind, v); salvo(); if (t.dataset.rr) rrDepois(); return;
    }
    if (t.dataset.upload) {
      if (!exigir('loja')) return;
      try { const img = await lerImagem(t.files[0], +t.dataset.max || 400); setPath(lc(), t.dataset.upload, img); salvo(); rrDepois(); }
      catch (err) { App.toast('Imagem não carregada', err.message, 'warn', 'alert'); }
      return;
    }
    if (t.dataset.dcDriver !== undefined) { if (!exigir('entrega')) return rrDepois(); const x = DRIVERS[+t.dataset.dcDriver]; if (x) { x.status = t.value; salvo(); rrDepois(); } return; }
    if (t.dataset.dcPerm) {
      if (App.state.role !== 'dono') return rrDepois();
      const [r, k] = t.dataset.dcPerm.split(':'); const p = permissoes(); p[r] = p[r] || [];
      if (t.checked && !p[r].includes(k)) p[r].push(k); if (!t.checked) p[r] = p[r].filter(x => x !== k);
      aplicarAcesso(); salvo(); return;
    }
    if (t.id === 'dcFOrigem') { DC.fOrigem = t.value; rrDepois(); return; }
    if (t.id === 'dcFMod') { DC.fMod = t.value; rrDepois(); return; }
    if (t.id === 'dcCardCat') { DC.cardCat = t.value; rrDepois(); return; }
  });
  let _qT = 0;
  document.addEventListener('input', e => {
    const t = e.target; if (!t || App.current !== 'delivery') return;
    const map = { dcQ: 'q', dcCardQ: 'cardQ', dcCliQ: 'cliQ' }; const k = map[t.id]; if (!k) return;
    DC[k] = t.value; clearTimeout(_qT); _qT = setTimeout(() => App.rerender(), 220);
  });

  /* API para a próxima etapa (pedidos que chegam da nuvem) e para testes */
  window.LunorDelivery = { criarPedido, precificar, calcular, statusLoja, normalizar, lojaConfig: lc, pode, exigir, lerImagem, salvo, abaAtual, aoChegarPedido: d => { bip(); App.toast(`Novo pedido ${d.code}`, `${ORIGENS[d.origem][0]} · ${brl(d.total)}`, 'info', 'bell'); App.dock(); if (App.current === 'delivery') App.rerender(); } };

  /* ---------------------------------------------------------------- estilos da central (mesma linguagem visual do RMS) */
  const css = document.createElement('style');
  css.textContent = `
  .dc-wrap{display:grid;grid-template-columns:236px minmax(0,1fr);gap:16px;align-items:start}
  .dc-nav{position:sticky;top:84px;padding:8px;display:flex;flex-direction:column;gap:2px;border-radius:var(--r-lg)}
  .dc-nav button{display:flex;align-items:center;gap:10px;padding:9px 11px;border-radius:12px;font-size:13.5px;color:var(--ink-2);text-align:left;width:100%;transition:background .2s,color .2s}
  .dc-nav button:hover{background:var(--glass-2);color:var(--ink)}
  .dc-nav button.on{background:var(--primary);color:var(--on-primary)}
  .dc-nav .ic{width:17px;height:17px;flex:none}
  .dc-nav .dc-n{margin-left:auto;font-size:11px;font-weight:700;background:var(--neg);color:#fff;border-radius:99px;padding:1px 7px}
  @media (max-width:1100px){.dc-wrap{grid-template-columns:minmax(0,1fr)}.dc-nav{position:static;flex-direction:row;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch}.dc-nav::-webkit-scrollbar{display:none}.dc-nav button{width:auto;white-space:nowrap;flex:none}}
  .dc-main{min-width:0}
  .dc-clamp{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
  .dc-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:14px}
  .dc-kb{display:grid;grid-template-columns:repeat(5,minmax(206px,1fr));gap:12px;overflow-x:auto;padding-bottom:8px;scroll-snap-type:x proximity}
  .dc-col{background:var(--glass);border:1px solid var(--line);border-radius:var(--r-lg);padding:10px;min-height:140px;scroll-snap-align:start}
  .dc-col h4{margin:2px 2px 10px;font-size:13px;display:flex;justify-content:space-between;align-items:center;gap:8px}
  .dc-card{border-left:4px solid var(--oc,var(--line));padding:11px 12px;border-radius:14px;background:var(--glass-2);margin-bottom:8px;cursor:pointer;transition:transform .2s var(--ease),box-shadow .2s}
  .dc-card:hover{transform:translateY(-1px);box-shadow:var(--glass-shadow)}
  .dc-card.atraso{box-shadow:inset 0 0 0 1px var(--neg)}
  .dc-card .ic,.dc-inl .ic{display:inline-block;width:14px;height:14px;vertical-align:-2px;margin-right:2px}
  .dc-or{display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:600;padding:3px 8px;border-radius:99px;background:var(--oc-bg);color:var(--oc);white-space:nowrap}
  .dc-or .ic{width:12px;height:12px}
  .o-rms{--oc:var(--violet);--oc-bg:var(--violet-bg)}.o-trad{--oc:var(--info);--oc-bg:var(--info-bg)}.o-qr{--oc:var(--warn);--oc-bg:var(--warn-bg)}
  .dc-acts{display:flex;gap:6px;margin-top:9px;flex-wrap:wrap}.dc-acts:empty{display:none}.dc-acts .btn{flex:1;justify-content:center}
  .dc-tl{list-style:none;margin:0;padding:0}.dc-tl li{position:relative;padding:0 0 12px 18px;font-size:13px}
  .dc-tl li::before{content:"";position:absolute;left:3px;top:5px;width:9px;height:9px;border-radius:50%;background:var(--primary)}
  .dc-tl li::after{content:"";position:absolute;left:7px;top:15px;bottom:0;width:1px;background:var(--line)}.dc-tl li:last-child::after{display:none}
  .dc-tot .row{padding:3px 0;font-size:13.5px}.dc-tot .tt{font-size:17px;font-weight:700;border-top:1px solid var(--line);margin-top:6px;padding-top:8px}
  .dc-status{display:inline-flex;align-items:center;gap:7px;font-weight:600}.dc-status i{width:8px;height:8px;border-radius:50%;background:var(--neg);flex:none}
  .dc-status.on i{background:var(--pos);box-shadow:0 0 0 4px var(--pos-bg)}
  .dc-thumb{width:44px;height:44px;border-radius:10px;object-fit:cover;background:var(--glass-3);display:inline-grid;place-items:center;flex:none;color:var(--ink-3)}
  .dc-foto{width:100%;aspect-ratio:1;border-radius:14px;background:var(--glass-2);display:grid;place-items:center;overflow:hidden;color:var(--ink-3)}
  .dc-foto img{width:100%;height:100%;object-fit:cover}.dc-foto.sm{width:48px;height:48px;aspect-ratio:auto;border-radius:12px}.dc-foto.sm.wide{width:96px}
  .dc-cb{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:18px}@media (max-width:860px){.dc-cb{grid-template-columns:1fr}}
  .dc-prod-list{max-height:290px;overflow:auto;margin-top:6px}
  .dc-pi{display:flex;align-items:center;gap:10px;padding:7px 8px;border-radius:12px;cursor:pointer}.dc-pi:hover{background:var(--glass-2)}.dc-pi.off{opacity:.45}
  .dc-chips{display:flex;gap:6px;overflow-x:auto;padding-bottom:2px;scrollbar-width:none}
  .dc-chips button{padding:5px 11px;border-radius:99px;background:var(--glass-2);font-size:12.5px;white-space:nowrap;color:var(--ink-2)}.dc-chips button.on{background:var(--primary);color:var(--on-primary)}
  .dc-sug{position:absolute;left:0;right:0;top:100%;z-index:5;display:flex;flex-direction:column;background:var(--glass-solid);border:1px solid var(--line);border-radius:12px;overflow:hidden;box-shadow:var(--glass-shadow)}
  .dc-sug:empty{display:none}.dc-sug button{text-align:left;padding:8px 12px;font-size:13px}.dc-sug button:hover{background:var(--glass-2)}
  .dc-week .row{gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line);flex-wrap:wrap}
  .dc-perm th,.dc-perm td{text-align:center}.dc-perm th:first-child,.dc-perm td:first-child{text-align:left}
  .dc-check-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:6px;max-height:220px;overflow:auto;padding:4px}
  .dc-phone{width:290px;max-width:100%;margin:0 auto;border-radius:34px;border:8px solid #15151a;background:#f7f6f3;color:#16161a;overflow:hidden;box-shadow:0 20px 50px -20px rgba(0,0,0,.6)}
  .dc-ph-scroll{height:540px;overflow-y:auto;font-size:13px}
  .dc-ph-capa{height:110px;background:linear-gradient(135deg,var(--lc),color-mix(in oklab,var(--lc) 50%,#000));background-size:cover;background-position:center}
  .dc-ph-head{display:flex;gap:10px;align-items:center;padding:0 14px;margin-top:-26px}
  .dc-ph-logo{width:56px;height:56px;border-radius:16px;border:3px solid #f7f6f3;background:var(--lc);color:#fff;display:grid;place-items:center;font-weight:700;font-size:22px;object-fit:cover;flex:none}
  .dc-ph-head b{display:block;font-size:15px;margin-top:22px}
  .dc-ph-st{display:flex;align-items:center;gap:5px;font-size:11px;color:#a33}.dc-ph-st i{width:7px;height:7px;border-radius:50%;background:#c33}.dc-ph-st.on{color:#16794a}.dc-ph-st.on i{background:#1aa261}
  .dc-ph-desc{margin:8px 14px 0;color:#555;font-size:12px}.dc-ph-info{margin:8px 14px;padding:7px 10px;border-radius:10px;background:#fff;font-size:11.5px;color:#444}
  .dc-ph-cat{margin:14px 14px 6px;font-weight:700;font-size:13px;color:var(--lc)}
  .dc-ph-prod{display:flex;gap:10px;margin:0 14px 8px;padding:10px;border-radius:12px;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.06)}
  .dc-ph-prod b{font-size:13px}.dc-ph-prod p{margin:2px 0 4px;color:#666;font-size:11.5px;line-height:1.35}.dc-ph-prod span{font-weight:700;font-size:12.5px}.dc-ph-prod s{color:#999;font-weight:400}
  .dc-ph-prod img{width:64px;height:64px;border-radius:10px;object-fit:cover;flex:none}.dc-ph-prod.off{opacity:.5}
  `;
  document.head.appendChild(css);
})();

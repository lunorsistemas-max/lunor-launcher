/* =========================================================================
   RMS Order — loja virtual no painel do RMS (dentro da Central de Delivery).
   - Monta o cardápio PÚBLICO a partir dos cadastros existentes (produtos,
     categorias, adicionais, promoções) — nada de custo, vendas ou dados internos.
   - Publica na nuvem (Edge Function rms-loja) e sincroniza sozinho a cada
     alteração do painel. Imagens vão otimizadas para o bucket público.
   - Combos: cadastro, regras de escolha e validade.
   - Pré-visualização: a própria página da loja (loja/index.html) dentro do RMS.
   Login: o mesmo do módulo bancário (sessão compartilhada).
   ========================================================================= */
(function () {
  'use strict';
  const SUPABASE_URL = 'https://cucwzueinzfgaybzsccr.supabase.co';
  const ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN1Y3d6dWVpbnpmZ2F5YnpzY2NyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ2NDI2NzMsImV4cCI6MjExMDIxODY3M30.KMVxTNIeIeJFvHwRnYCoPraeK2NHq8Aox-J0qKqasA8';
  const SUPABASE_JS = new URL('vendor/supabase.js', document.baseURI).href;
  const API = SUPABASE_URL + '/functions/v1/rms-loja';
  const LD = () => window.LunorDelivery;
  const L = () => LD().lojaConfig();
  const combos = () => (Array.isArray(DLV.combos) ? DLV.combos : (DLV.combos = []));
  const midia = () => (DLV.midia && typeof DLV.midia === 'object' ? DLV.midia : (DLV.midia = {}));
  const nuvem = () => { const l = L(); if (!l.nuvem || typeof l.nuvem !== 'object') l.nuvem = { publicado: false, versao: 0, hash: '', em: 0, erro: '' }; return l.nuvem; };
  const r2 = v => Math.round((+v || 0) * 100) / 100;
  const brl = v => fmt.brl(+v || 0);
  const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const slugOk = s => /^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$/.test(s || '');
  const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

  /* ------------------------------------------------------------ sessão (compartilhada com o módulo bancário) */
  let sb = null, sessao = null, carregandoCliente = null;
  function carregarScript(src) { return new Promise((res, rej) => { if (window.supabase && window.supabase.createClient) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('sem acesso à internet para carregar o login')); document.head.appendChild(s); }); }
  function cliente() {
    if (sb) return Promise.resolve(sb);
    if (carregandoCliente) return carregandoCliente;
    carregandoCliente = (async () => {
      await carregarScript(SUPABASE_JS);
      sb = window.supabase.createClient(SUPABASE_URL, ANON, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'lunor-banco-auth' } });
      const { data } = await sb.auth.getSession(); sessao = data.session || null;
      sb.auth.onAuthStateChange((_e, s) => { sessao = s; if (App.current === 'delivery') App.rerender(); });
      return sb;
    })();
    carregandoCliente.catch(() => { carregandoCliente = null; });
    return carregandoCliente;
  }
  async function chamar(corpo) {
    const c = await cliente(); const { data } = await c.auth.getSession(); sessao = data.session;
    if (!sessao) throw new Error('Entre com sua conta para publicar a loja');
    const r = await fetch(API, { method: 'POST', headers: { apikey: ANON, Authorization: `Bearer ${sessao.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.erro || `Falha na comunicação (${r.status})`);
    return j;
  }

  /* ------------------------------------------------------------ cardápio público (somente campos públicos) */
  function maisVendidosReais() {
    // só com vendas reais concluídas nesta unidade (pedidos de teste e registros antigos ficam de fora)
    const reais = DELIVERY.filter(d => d.v === 2 && !d.teste && !d.legado && d.stage === 'entregue' && (d.loja || CONFIG.unit) === CONFIG.unit && Array.isArray(d.linhas));
    if (reais.length < 5) return [];
    const q = {}; reais.forEach(d => d.linhas.forEach(l => { q[l.pid] = (q[l.pid] || 0) + l.q; }));
    return Object.entries(q).filter(([pid, n]) => n >= 2 && PRODUCTS.some(p => p.id === pid && p.dlv !== false)).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([pid]) => pid);
  }
  function construir() {
    const l = L();
    const ocultas = new Set(CATEGORIES.filter(c => c.dlvOculta).map(c => c.id));
    const produtos = PRODUCTS.filter(p => p.dlv !== false && !ocultas.has(p.cat));
    const ids = new Set(produtos.map(p => p.id));
    return {
      config: {
        nome: l.loja.nome, descricao: l.loja.descricao, endereco: l.loja.endereco, telefone: l.loja.telefone, whatsapp: l.loja.whatsapp,
        cor: l.loja.cor, logo: l.loja.logo || '', capa: l.loja.capa || '', horarios: l.horarios, entrega: l.entrega,
        pagamentos: { metodos: l.pagamentos.metodos, troco: l.pagamentos.troco },
      },
      catalogo: {
        categorias: CATEGORIES.filter(c => !c.dlvOculta).map((c, i) => ({ id: c.id, nome: c.name, ordem: c.ordemDlv ?? (50 + i) })),
        grupos: DLV.adicionais.map(g => ({ id: g.id, nome: g.nome, tipo: g.tipo || 'adicional', min: +g.min || 0, max: +g.max || 0, cobranca: g.cobranca === 'maior' ? 'maior' : 'soma', opcoes: g.opcoes.map(o => ({ id: o.id, nome: o.nome, preco: +o.preco || 0, disponivel: o.on !== false })) })),
        produtos: produtos.map(p => ({ id: p.id, nome: p.name, descricao: p.pitch || '', preco: +p.price || 0, foto: p.foto || '', cat: p.cat, ordem: +p.ordemDlv || 0, destaque: !!p.destaque, disponivel: p.on !== false, grupos: p.grupos || [], alergenos: p.allergens || [] })),
        combos: combos().map(c => ({ id: c.id, nome: c.nome, descricao: c.descricao || '', foto: c.foto || '', preco: +c.preco || 0, cat: c.cat || '', ordem: +c.ordem || 0, destaque: !!c.destaque, ativo: c.on !== false,
          itens: (c.itens || []).filter(i => ids.has(i.pid)), escolhas: (c.escolhas || []).map(g => ({ ...g, opcoes: (g.opcoes || []).filter(pid => ids.has(pid)) })), dias: c.dias || [], ini: c.ini || '', fim: c.fim || '' })),
        promocoes: l.promocoes.filter(p => p.on).map(p => ({ pct: +p.pct, produtos: p.produtos || [], dias: p.dias || [], ini: p.ini || '', fim: p.fim || '' })),
        maisVendidos: maisVendidosReais(),
      },
    };
  }
  /* mesma montagem do servidor (para a pré-visualização sem rede) */
  const isoLocal = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  function vigente(r, d = new Date()) { const iso = isoLocal(d), dow = d.getDay(); return (!(r.dias || []).length || r.dias.includes(dow)) && (!r.ini || iso >= r.ini) && (!r.fim || iso <= r.fim); }
  function publicoLocal(pkg) {
    const k = pkg.catalogo, c = pkg.config;
    const produtos = k.produtos.map(p => { const promo = k.promocoes.filter(pr => pr.produtos.includes(p.id) && vigente(pr)).sort((a, b) => b.pct - a.pct)[0]; return { ...p, preco: promo ? r2(p.preco * (1 - promo.pct / 100)) : p.preco, precoOriginal: promo ? p.preco : null, promoPct: promo ? promo.pct : 0 }; });
    const pm = new Map(produtos.map(p => [p.id, p]));
    const cmb = k.combos.filter(cb => cb.ativo && vigente(cb)).map(cb => ({ ...cb, disponivel: cb.itens.every(i => (pm.get(i.pid) || {}).disponivel) && cb.escolhas.every(g => g.opcoes.filter(pid => (pm.get(pid) || {}).disponivel).length >= Math.max(1, g.min)), valorItens: r2(cb.itens.reduce((s, i) => s + ((pm.get(i.pid) || {}).preco || 0) * i.q, 0)) }));
    const st = LD().statusLoja();
    return { loja: { slug: L().loja.slug, nome: c.nome, descricao: c.descricao, endereco: c.endereco, telefone: c.telefone, whatsapp: c.whatsapp, cor: c.cor, logo: c.logo, capa: c.capa,
        horarios: { dias: c.horarios.dias, excecoes: (c.horarios.excecoes || []).filter(e => e.data >= isoLocal()) }, status: { aberta: st.aberta, txt: st.txt },
        entrega: { ...c.entrega, zonas: c.entrega.zonas.filter(z => z.on !== false) }, pagamentos: c.pagamentos },
      categorias: k.categorias.slice().sort((a, b) => a.ordem - b.ordem), grupos: k.grupos, produtos, combos: cmb, maisVendidos: k.maisVendidos, versao: 0 };
  }

  /* ------------------------------------------------------------ imagens e publicação */
  async function sha(texto) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto)); return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join(''); }
  async function subirImagens(pkg) {
    const alvos = [[pkg.config, 'logo'], [pkg.config, 'capa'], ...pkg.catalogo.produtos.map(p => [p, 'foto']), ...pkg.catalogo.combos.map(c => [c, 'foto'])];
    for (const [o, k] of alvos) {
      const v = o[k]; if (!v || !String(v).startsWith('data:image/')) continue;
      const h = (await sha(v)).slice(0, 32);
      if (!midia()[h]) { const r = await chamar({ action: 'imagem', dataUrl: v }); midia()[h] = r.url; }
      o[k] = midia()[h];
    }
  }
  /* ============================================================================
     MOTOR RMS ORDER (v22): publica na loja oficial (funções rms_* do Supabase) e
     traz os pedidos online e de mesa para a Central de Delivery.
     ============================================================================ */
  const rpc = async (fn, args, token) => {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: ANON, Authorization: `Bearer ${token || ANON}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined });
    const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { }
    if (!r.ok) throw new Error((j && (j.message || j.erro)) || `Falha na comunicação (${r.status})`); return j;
  };
  const limpar = v => typeof v === 'string' ? v.replace(/[<>"`]/g, '').replace(/[\u0000-\u001f]/g, ' ').slice(0, 300)
    : Array.isArray(v) ? v.map(limpar) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, limpar(x)])) : v;
  const EXTRAS_PADRAO = { gorjeta: true, comanda: true, aniversario: false, aniversario_categoria: '', avaliacao: true, destaques: true, abertura: true };
  const extras = () => { const l = L(); l.loja.extras = Object.assign({}, EXTRAS_PADRAO, l.loja.extras || {}); return l.loja.extras; };

  // painel da v21 → formato da loja oficial
  function adaptar(pkg) {
    const c = pkg.config, k = pkg.catalogo, pub = publicoLocal(pkg), pm = new Map(pub.produtos.map(p => [p.id, p])), gm = new Map(k.grupos.map(g => [g.id, g]));
    const dias = {}; let algum = false;
    (c.horarios.dias || []).forEach((d, i) => { dias[String(i)] = d && d.aberto ? [[d.ini, d.fim], ...(d.ini2 && d.fim2 ? [[d.ini2, d.fim2]] : [])] : []; if (d && d.aberto) algum = true; });
    const E = c.entrega, M = c.pagamentos.metodos || {};
    const grupoOficial = g => ({ id: g.id, nome: g.nome, min: +g.min || 0, max: +g.max || Math.max(1, g.opcoes.length), opcoes: g.opcoes.map(o => ({ id: o.id, nome: o.nome, preco: +o.preco || 0, ativo: o.disponivel !== false })) });
    const nomeP = pid => (PRODUCTS.find(p => p.id === pid) || {}).name || pid;
    const config = {
      nome: c.nome, descricao: c.descricao || '', titulo: 'Vamos pedir o quê hoje', slogan: c.endereco || c.descricao || '', marca: (c.nome || 'R')[0],
      cores: { primaria: c.cor || '#ff8a1f' }, contato: { telefone: c.telefone || '', whatsapp: c.whatsapp || '' }, endereco: { rua: c.endereco || '' },
      logo_url: c.logo || null, capa_url: c.capa || null,
      horarios: algum ? dias : { '0': [], '1': [], '2': [], '3': [], '4': [], '5': [], '6': [] },
      excecoes: (c.horarios.excecoes || []).map(x => ({ data: x.data, fechado: x.fechado !== false, ini: x.ini, fim: x.fim })),
      pausa_ate: c.horarios.pausa === -1 ? -1 : (+c.horarios.pausa || 0),
      entrega: { ativa: !!E.entrega, modo: 'bairro', pedido_minimo: +E.pedidoMinimo || 0, gratis_acima: +E.freteGratis > 0 ? +E.freteGratis : null, taxa_padrao: +E.taxaPadrao > 0 ? +E.taxaPadrao : null, tempo: String(E.tempoEntrega || ''),
        zonas: (E.zonas || []).filter(z => z.on !== false).map(z => ({ id: z.id, nome: z.nome, taxa: +z.taxa || 0, tempo: String(z.tempo || ''), bairros: [z.nome, ...(z.bairros || [])] })), nao_atendidos: [] },
      retirada: { ativa: !!E.retirada, tempo: String(E.tempoRetirada || ''), agendamento: false },
      pagamento: { pix_entrega: !!M.pix, cartao_entrega: !!(M.credito || M.debito), dinheiro: !!M.dinheiro, online_pix: false, online_cartao: false },
      extras: extras(), humores: [],
    };
    const produtos = k.produtos.map(p => { const pp = pm.get(p.id) || p; return { id: p.id, cat: p.cat || 'outros', nome: p.nome, descricao: p.descricao || '', preco: +pp.preco || 0, ativo: p.disponivel !== false,
      foto_url: p.foto || null, alergenos: p.alergenos || [], humor: [], harm: null, grupos: (p.grupos || []).map(id => gm.get(id)).filter(Boolean).map(grupoOficial) }; });
    pub.combos.forEach(cb => produtos.push({ id: cb.id, cat: cb.cat || 'combos', nome: cb.nome, preco: +cb.preco || 0, ativo: cb.disponivel !== false, foto_url: cb.foto || null, alergenos: [], humor: [], harm: null,
      descricao: [cb.descricao, cb.itens.map(i => `${i.q}× ${nomeP(i.pid)}`).join(' + ')].filter(Boolean).join(' · '),
      grupos: cb.escolhas.map(g => ({ id: g.id, nome: g.nome, min: +g.min || 0, max: +g.max || 1, opcoes: g.opcoes.filter(pid => (pm.get(pid) || {}).disponivel !== false).map(pid => ({ id: pid, nome: nomeP(pid), preco: 0 })) })) }));
    const catIds = new Set(k.categorias.map(x => x.id));
    const categorias = k.categorias.map(x => ({ id: x.id, nome: x.nome, ordem: x.ordem }));
    if (produtos.some(p => p.cat === 'combos' && !catIds.has('combos'))) categorias.push({ id: 'combos', nome: 'Combos', ordem: 9999 });
    const cupons = (L().cupons || []).map(u => ({ codigo: String(u.codigo || '').toUpperCase(), tipo: u.tipo === 'pct' ? 'percentual' : u.tipo === 'frete' ? 'frete' : 'valor', valor: +u.valor || 0, minimo: +u.minimo || 0,
      validade: u.validade ? u.validade + 'T23:59:59-03:00' : null, limite: u.limite ? +u.limite : null, ativo: u.on !== false })).filter(u => u.codigo.length >= 3);
    return { config, catalogo: { categorias, produtos, combos: [] }, cupons, mesa: { ativo: !!E.mesa, sem_cadastro: true, pagamento_caixa: true, pagamento_online: false, novos_pedidos: true } };
  }

  // garante a loja da conta e a chave de integração (guardada no painel desta unidade)
  async function chaveDaLoja(forcar) {
    const n = nuvem();
    if (n.chave && !forcar) return n.chave;
    const c = await cliente(); const { data } = await c.auth.getSession(); sessao = data.session;
    if (!sessao) throw new Error('Entre com sua conta para publicar a loja');
    const r = await rpc('rms_minha_loja', { p_unidade: CONFIG.unit || 'Principal', p_slug: L().loja.slug, p_nova_chave: !!forcar }, sessao.access_token);
    if (r.chave) n.chave = r.chave; n.lojaId = r.loja_id; n.slug = r.slug; Store.save();
    if (!n.chave) return chaveDaLoja(true);
    return n.chave;
  }

  let publicando = false, pendente = false;
  async function publicar(silencioso) {
    if (publicando) { pendente = true; return; }
    if (!silencioso && !LD().exigir('loja')) return;
    const slug = L().loja.slug;
    if (!slugOk(slug)) { App.toast('Link inválido', 'Use de 3 a 48 letras minúsculas, números e hífen.', 'warn', 'link'); return; }
    publicando = true; const n = nuvem(); let h = '';
    try {
      const pkg = construir(); h = await sha(JSON.stringify(pkg) + '|' + slug + '|' + JSON.stringify(extras()));
      await subirImagens(pkg);
      if (n.slug && n.slug !== slug) await chaveDaLoja(false).then(() => rpc('rms_minha_loja', { p_unidade: CONFIG.unit || 'Principal', p_slug: slug, p_nova_chave: false }, sessao && sessao.access_token)).catch(() => { });
      let chave = await chaveDaLoja(false);
      const a = adaptar(pkg);
      const enviar = async ch => {
        await rpc('rms_integracao_config_loja', { p_chave: ch, p_cfg: { ...a.config, status: 'ativa' } });
        const v = await rpc('rms_integracao_publicar_catalogo', { p_chave: ch, p_dados: a.catalogo });
        await rpc('rms_integracao_cupons', { p_chave: ch, p_cupons: a.cupons });
        await rpc('rms_integracao_config_mesa', { p_chave: ch, p_cfg: a.mesa });
        return v;
      };
      let versao;
      try { versao = await enviar(chave); } catch (e) { if (/Chave inválida/.test(e.message)) { chave = await chaveDaLoja(true); versao = await enviar(chave); } else throw e; }
      await publicarMesas(chave);
      Object.assign(n, { publicado: true, slug, versao, hash: h, hashErro: '', em: Date.now(), erro: '' });
      Store.save();
      if (!silencioso) App.toast('Loja publicada', `Versão ${versao} · ${a.catalogo.produtos.length} item(ns) no cardápio`, 'pos', 'check');
    } catch (e) {
      n.erro = e.message; n.hashErro = h; Store.save();   // não insiste com o mesmo conteúdo até haver nova alteração
      if (!silencioso) App.toast('Não foi possível publicar', e.message, 'warn', 'alert');
    } finally {
      publicando = false; if (App.current === 'delivery' && LD().abaAtual() === 'loja') App.rerender();
      if (pendente) { pendente = false; setTimeout(() => publicar(true), 300); }
    }
  }

  // mesas do RMS → QR seguro (token por mesa, não o número)
  async function publicarMesas(chave) {
    const mesas = TABLES.map(t => ({ ref: t.id, numero: +t.num, area: ((typeof AREAS !== 'undefined' ? AREAS : []).find(a => a.id === t.area) || {}).name || '', ativa: t.qr !== false }));
    const h = await sha(JSON.stringify(mesas)); const n = nuvem(); if (h === n.mesasHash) return;
    const r = await rpc('rms_integracao_publicar_mesas', { p_chave: chave, p_mesas: mesas });
    const tok = Object.fromEntries((r.mesas || []).map(m => [m.ref, m.token]));
    TABLES.forEach(t => { if (tok[t.id]) t.qrToken = tok[t.id]; }); n.mesasHash = h; Store.save();
  }

  // pedidos da loja e do QR → Central de Delivery (formato v2 da v21)
  const PAG_V21 = { pix_entrega: 'pix', online_pix: 'pix', cartao_entrega: 'credito', online_cartao: 'credito', dinheiro: 'dinheiro', caixa: 'pdv' };
  function pedidoV2(p) {
    const tel = (p.cliente && p.cliente.telefone) || '', nome = (p.cliente && p.cliente.nome) || (p.tipo === 'mesa' ? `Mesa ${p.mesa ? p.mesa.numero : ''}` : 'Cliente');
    let c = tel && CUSTOMERS.find(x => String(x.phone || '').replace(/\D/g, '') === tel);
    if (!c && tel) { c = { id: uid('c'), name: nome, phone: tel, tier: 'Bronze', visits: 0, spend: 0, last: 0, freq: 0, ltv: 0, nps: null, channel: p.tipo === 'mesa' ? 'QR Code' : 'RMS Order', prefs: [], risk: 'baixo', pts: 0, enderecos: [], origem: 'rms_order' }; CUSTOMERS.push(c); }
    if (c && p.tipo === 'entrega' && p.endereco) { c.enderecos = Array.isArray(c.enderecos) ? c.enderecos : []; if (!c.enderecos.some(e => `${e.rua}|${e.numero}`.toLowerCase() === `${esc(p.endereco.rua)}|${esc(p.endereco.numero)}`.toLowerCase())) c.enderecos.unshift({ ...p.endereco }); }
    const linhas = p.itens.map(i => { const ad = (i.opcoes || []).map(o => ({ grupo: '', id: o.id, nome: o.nome, preco: +o.preco || 0 })); const extra = ad.reduce((s, o) => s + o.preco, 0);
      return { pid: i.pid, nome: i.nome, q: i.q, base: r2(+i.unit - extra), promoPct: 0, adicionais: ad, preco: +i.unit, obs: [i.pessoa ? `(${i.pessoa})` : '', i.obs || ''].filter(Boolean).join(' ') }; });
    const metodo = PAG_V21[p.pagamento] || 'pix';
    return { v: 2, id: uid('d'), code: '#RO' + p.numero, loja: CONFIG.unit, criadoEm: Date.parse(p.criado_em) || Date.now(),
      origem: p.tipo === 'mesa' ? 'qrcode' : 'rms_order', canalDetalhe: 'RMS Order', teste: false,
      modalidade: p.tipo, mesa: p.tipo === 'mesa' && p.mesa ? String(p.mesa.numero) : '',
      clienteId: c ? c.id : '', customer: nome, telefone: tel,
      endereco: p.tipo === 'entrega' ? { ...p.endereco } : null, zonaId: '',
      linhas, subtotal: +p.subtotal, taxaEntrega: +p.taxa_entrega, desconto: +p.desconto, gorjeta: +(p.gorjeta || 0), cupom: p.cupom || '', total: +p.total,
      pagamento: { metodo, status: p.pagamento_status === 'pago' ? 'pago' : 'pendente', troco: metodo === 'dinheiro' ? (+p.troco_para || 0) : 0 },
      obs: [p.observacao, p.aniversario ? 'Presente de aniversário aplicado' : '', +p.gorjeta ? `Gorjeta ${brl(p.gorjeta)}` : '', p.tipo === 'mesa' ? 'Pagar no caixa' : ''].filter(Boolean).join(' · ').slice(0, 300),
      stage: 'novo', eventos: [{ st: 'novo', em: Date.parse(p.criado_em) || Date.now(), por: p.tipo === 'mesa' ? 'QR Code' : 'RMS Order' }], lancado: false,
      channel: p.tipo === 'retirada' ? 'Retirada' : 'Próprio', items: p.itens.reduce((s, i) => s + i.q, 0),
      zone: p.tipo === 'entrega' ? (p.regiao || (p.endereco || {}).bairro || '—') : p.tipo === 'retirada' ? 'Balcão' : `Mesa ${p.mesa ? p.mesa.numero : ''}`,
      km: 0, driver: null, eta: +(L().entrega[p.tipo === 'entrega' ? 'tempoEntrega' : 'tempoRetirada']) || 30, placed: 0,
      ro: { id: p.id, numero: p.numero, sent: 'recebido' } };
  }
  const STATUS_DA_ETAPA = { preparo: 'preparo', pronto: 'pronto', rota: 'rota', entregue: 'entregue', cancelado: 'cancelado', recusado: 'cancelado' };
  async function receberPedidos(chave) {
    const novos = limpar(await rpc('rms_integracao_pendentes', { p_chave: chave }));
    if (!novos || !novos.length) return;
    const chegaram = [];
    Store.tx ? Store.tx(() => novos.forEach(p => { if (DELIVERY.some(x => x.ro && x.ro.id === p.id)) return; const d = pedidoV2(p); DELIVERY.unshift(d); chegaram.push(d); }))
      : novos.forEach(p => { if (DELIVERY.some(x => x.ro && x.ro.id === p.id)) return; const d = pedidoV2(p); DELIVERY.unshift(d); chegaram.push(d); });
    Store.save();
    await rpc('rms_integracao_confirmar', { p_chave: chave, p_pedidos: novos.map(p => p.id) });
    chegaram.forEach(d => { try { LD().aoChegarPedido(d); } catch (e) { } });
  }
  async function enviarStatus(chave) {
    for (const d of DELIVERY.filter(x => x.ro && x.ro.sent !== 'entregue' && x.ro.sent !== 'cancelado')) {
      const want = STATUS_DA_ETAPA[d.stage]; if (!want || want === d.ro.sent) continue;
      if (d.ro.sent === 'recebido' && want !== 'cancelado') await rpc('rms_integracao_status', { p_chave: chave, p_pedido: d.ro.id, p_status: 'aceito', p_motivo: null });
      const ult = (d.eventos || []).slice(-1)[0] || {};
      await rpc('rms_integracao_status', { p_chave: chave, p_pedido: d.ro.id, p_status: want, p_motivo: want === 'cancelado' ? (ult.nota || 'Cancelado pela loja') : null });
      d.ro.sent = want; Store.save();
    }
  }
  async function receberAvaliacoes(chave) {
    const lista = limpar(await rpc('rms_integracao_avaliacoes', { p_chave: chave }));
    if (!lista || !lista.length) return;
    lista.forEach(a => {
      if (typeof REVIEWS !== 'undefined' && !REVIEWS.some(r => r.id === 'ro-' + a.id)) REVIEWS.unshift({ id: 'ro-' + a.id, src: 'RMS Order', stars: a.nota, who: a.cliente, when: 'agora', text: a.comentario || '(sem comentário)', replied: false });
      if (a.nota <= 2 && typeof TASKS !== 'undefined' && !TASKS.some(t => t.id === 'tro-' + a.id)) TASKS.unshift({ id: 'tro-' + a.id, title: `Falar com ${esc(a.cliente)} — nota ${esc(a.nota)} no pedido #RO${a.numero}`, owner: 'Gerente', due: 'Hoje', prio: 'high', origin: 'Avaliação RMS Order', evidence: (a.telefone ? 'Tel. ' + a.telefone + ' · ' : '') + (a.comentario || ''), done: false });
    });
    Store.save(); App.toast('Nova avaliação da loja online', lista.map(a => `${esc(a.cliente)}: ${esc(a.nota)}★`).join(' · '), lista.some(a => a.nota <= 2) ? 'warn' : 'pos', 'star');
  }

  // um só aparelho por vez cuida da sincronização (evita pedido duplicado entre abas)
  const LIDER = 'lunor-rmsorder-lider', eu = uid('aba');
  function souLider() { try { const v = JSON.parse(localStorage.getItem(LIDER) || 'null'); if (!v || v.id === eu || Date.now() - v.em > 20000) { localStorage.setItem(LIDER, JSON.stringify({ id: eu, em: Date.now() })); return true; } return false; } catch (e) { return true; } }
  let ciclando = false;
  async function sincronizar() {
    const n = nuvem(); if (!n.publicado || ciclando || !navigator.onLine || !souLider()) return;
    ciclando = true;
    try {
      if (!n.chave) { if (!sb) await cliente(); if (!sessao) return; }
      const h = await sha(JSON.stringify(construir()) + '|' + L().loja.slug + '|' + JSON.stringify(extras()));
      if (h !== n.hash && h !== n.hashErro && !publicando) await publicar(true);
      const chave = n.chave; if (!chave) return;
      await publicarMesas(chave); await receberPedidos(chave); await enviarStatus(chave); await receberAvaliacoes(chave);
      if (n.erroSync) { n.erroSync = ''; Store.save(); }
    } catch (e) { n.erroSync = e.message; } finally { ciclando = false; }
  }
  setInterval(sincronizar, 8000);

  /* ------------------------------------------------------------ pré-visualização com a loja real */
  function lojaPrevia() {
    const a = adaptar(construir()), c = a.config;
    return { slug: L().loja.slug, nome: c.nome, status: 'ativa', aberta: !!LD().statusLoja().aberta, descricao: c.descricao, titulo: c.titulo, slogan: c.slogan, marca: c.marca,
      logo_url: c.logo_url, capa_url: c.capa_url, tem_capa: false, cores: c.cores, contato: c.contato, endereco: c.endereco, horarios: c.horarios,
      entrega: { ativa: c.entrega.ativa, modo: 'bairro', pedido_minimo: c.entrega.pedido_minimo, gratis_acima: c.entrega.gratis_acima, tempo: c.entrega.tempo, taxa_fixa: null, zonas: c.entrega.zonas.map(z => ({ id: z.id, nome: z.nome, taxa: z.taxa, tempo: z.tempo })) },
      retirada: c.retirada, pagamento: c.pagamento, extras: c.extras, humores: [], fotos: {},
      cardapio: { categorias: a.catalogo.categorias, produtos: a.catalogo.produtos.filter(p => p.ativo), combos: [] }, previa: true };
  }
  function enviarPreview(frame) { try { if (frame && frame.contentWindow) frame.contentWindow.postMessage({ tipo: 'rms-preview', dados: lojaPrevia() }, location.protocol === 'file:' ? '*' : location.origin); } catch (e) { } }
  function iframePreview() { return `<iframe id="rmsPrev" src="loja/index.html?preview=1&loja=${encodeURIComponent(L().loja.slug)}" title="Pré-visualização da loja virtual" loading="lazy" style="width:100%;height:660px;border:0;border-radius:16px;background:#f6f6f4;display:block"></iframe><p class="muted" style="font-size:12px;margin:8px 0 0">Mesma página que o cliente abre, com os dados atuais do painel.</p>`; }
  function aoMontar(aba, el) {
    if (aba !== 'loja') return;
    const f = (el || document).querySelector('#rmsPrev'); if (!f) return;
    if (!f._ligado) { f._ligado = true; f.addEventListener('load', () => enviarPreview(f)); }
    enviarPreview(f);
    if (nuvem().publicado && !sb) cliente().then(() => App.current === 'delivery' && App.rerender()).catch(() => { });
  }
  function abrirPreview() {
    App.modal({ title: 'Pré-visualização da loja virtual', size: 'narrow', body: `<iframe id="rmsPrevModal" src="loja/index.html?preview=1&loja=${encodeURIComponent(L().loja.slug)}" title="Pré-visualização da loja virtual" style="width:100%;height:70vh;border:0;border-radius:14px;background:#f6f6f4;display:block"></iframe>`,
      onMount: m => { const f = m.querySelector('#rmsPrevModal'); f.addEventListener('load', () => enviarPreview(f)); } });
  }

  /* ------------------------------------------------------------ card de publicação (Minha loja) */
  function quando(t) { if (!t) return '—'; const m = Math.floor((Date.now() - t) / 60000); return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); }
  function cardPublicacao(lj, base, qrSvg) {
    const n = nuvem(); const link = base && slugOk(lj.slug) ? `${base}/${lj.slug}` : '';
    const st = !n.publicado ? ['', 'Não publicada'] : n.erro ? ['neg', 'Erro na última sincronização'] : ['pos', `Publicada · versão ${n.versao}`];
    if (n.publicado && !sb) cliente().then(() => App.current === 'delivery' && App.rerender()).catch(() => { });
    return `<div class="glass card" style="margin-top:14px"><div class="card-h"><h3>${ic('link')} Loja virtual (RMS Order)</h3><span class="tag ${st[0]}">${st[1]}</span></div>
      <div class="row wrap" style="gap:10px"><div class="field" style="flex:1;min-width:180px"><label>Link da loja (nome no endereço)</label><input class="input" data-bind="loja.slug" data-t="slug" data-rr="1" value="${esc(lj.slug)}" placeholder="nome-do-restaurante"></div>
        <div class="field" style="flex:2;min-width:220px"><label>Endereço da hospedagem da loja</label><input class="input" data-bind="loja.site" data-rr="1" value="${esc(lj.site)}" placeholder="https://lunorsistemas.online"></div></div>
      ${link ? `<p style="font-size:13px;margin:10px 0 6px">Link público: <b>${esc(link)}</b> <button class="btn sm ghost" data-action="dcCopiar" data-id="${esc(link)}">${ic('split')} Copiar</button></p>
        <div class="row wrap" style="gap:14px;align-items:flex-start"><div style="text-align:center">${qrSvg(link, 120)}<div class="muted" style="font-size:12px;margin-top:4px">QR da loja</div></div>
        <div style="flex:1;min-width:200px"><p class="muted" style="font-size:12.5px;margin-top:0">Cada mesa pode ter um QR próprio que abre a loja já identificando a mesa.</p><button class="btn sm" data-action="dcQrMesas">${ic('qr')} Imprimir QR Codes das mesas (${TABLES.length})</button></div></div>`
      : `<p class="muted" style="font-size:12.5px;margin:10px 0 0">${ic('info')} Informe o endereço onde a loja virtual está hospedada para gerar o link público e os QR Codes. Enquanto isso, a loja publicada pode ser aberta neste computador.</p>`}
      <div class="row wrap" style="gap:8px;margin-top:12px;align-items:center">
        ${sessao ? `<button class="btn primary" data-action="rmsPublicar" ${publicando ? 'disabled' : ''}>${ic('upload')} ${publicando ? 'Publicando…' : n.publicado ? 'Publicar agora' : 'Publicar loja'}</button>
          ${n.publicado ? `<button class="btn" data-action="rmsAbrirLoja">${ic('eye')} Abrir loja publicada</button><button class="btn ghost" data-action="rmsDespublicar">Despublicar</button>` : ''}
          <span class="muted" style="font-size:12px">Conta: ${esc(sessao.user.email)} · <a href="#" data-action="rmsSair">sair</a></span>`
        : `<button class="btn primary" data-action="rmsEntrar">${ic('user')} Entrar para publicar</button><span class="muted" style="font-size:12px">Use a mesma conta do Lunor Launcher.</span>`}
      </div>
      <div style="margin-top:14px"><b style="font-size:13px">Recursos da loja</b><div class="list" style="margin-top:6px">${[['gorjeta', 'Gorjeta para a equipe', 'Cliente escolhe 0, 5, 10 ou 15% na sacola'], ['comanda', 'Comanda compartilhada', 'Cada pessoa marca o que pediu e a conta se divide'], ['aniversario', 'Presente de aniversário', 'Um item sai de graça no dia, 1 vez por ano'], ['destaques', 'Prato do momento', 'Mostra o mais pedido de verdade'], ['avaliacao', 'Pedir avaliação ao concluir', 'Nota baixa vira tarefa'], ['abertura', 'Animação de abertura', 'O nome da loja surge na primeira visita']].map(([k, t, s]) => `<div class="li"><div class="li-main"><div class="li-t">${t}</div><div class="li-s">${s}</div></div><button class="toggle ${extras()[k] ? 'on' : ''}" data-action="rmsExtra" data-id="${k}"></button></div>`).join('')}</div>
        ${extras().aniversario ? `<div class="field" style="margin-top:8px"><label>Categoria do presente de aniversário</label><select class="select" data-action="rmsAnivCat" onchange="App.actions.rmsAnivCat(this)"><option value="">Qualquer item</option>${CATEGORIES.map(c => `<option value="${esc(c.id)}" ${extras().aniversario_categoria === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>` : ''}</div>
      ${n.erroSync ? `<p class="neg" style="font-size:12px;margin:10px 0 0">Sincronização: ${esc(n.erroSync)}</p>` : ''}
      ${n.publicado ? `<p class="muted" style="font-size:12px;margin:10px 0 0">Pedidos da loja e do QR Code das mesas chegam aqui na Central de Delivery. Sincronização automática ligada: alterações no cardápio, preços, disponibilidade, horários e identidade visual vão para a loja pública em poucos segundos. Última publicação: ${quando(n.em)}.${n.erro ? ` <span class="neg">Último erro: ${esc(n.erro)}</span>` : ''}</p>` : ''}
    </div>`;
  }
  function entrar() {
    App.modal({ title: 'Entrar para publicar a loja', size: 'narrow',
      body: `<p class="dim" style="margin:0 0 12px;font-size:13px">Use a mesma conta do Lunor Launcher. A loja fica vinculada à sua empresa e isolada das demais.</p>
        <button class="btn primary" id="rmsG" style="width:100%;justify-content:center;margin-bottom:12px">${ic('user')} Entrar com Google</button>
        <div class="field"><label>E-mail</label><input class="input" id="rmsE" type="email" autocomplete="username" value="${esc((window.__LUNOR_SSO__ && window.__LUNOR_SSO__.email) || '')}"></div>
        <div class="field" style="margin-top:8px"><label>Senha</label><input class="input" id="rmsS" type="password" autocomplete="current-password"></div>`,
      foot: `<button class="btn ghost" data-action="close">Cancelar</button><button class="btn primary" id="rmsOk">Entrar</button>`,
      onMount: el => {
        $('#rmsG', el).onclick = async () => { try { const c = await cliente(); await c.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname + location.hash } }); } catch (e) { App.toast('Não foi possível entrar', e.message, 'warn', 'alert'); } };
        $('#rmsOk', el).onclick = async () => {
          try { const c = await cliente(); const { error } = await c.auth.signInWithPassword({ email: $('#rmsE', el).value.trim(), password: $('#rmsS', el).value }); if (error) throw error; const { data } = await c.auth.getSession(); sessao = data.session; App.closeOverlay(); App.toast('Conectado', sessao.user.email, 'pos', 'check'); App.rerender(); }
          catch (e) { App.toast('Falha ao entrar', e.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos' : e.message, 'warn', 'alert'); }
        };
      } });
  }

  /* ------------------------------------------------------------ combos */
  function rCombos() {
    const lista = combos();
    if (!lista.length) return '<div class="glass card empty"><span class="serif">Nenhum combo ainda</span>Monte combos como “Hambúrguer + batata + bebida”, com itens fixos, escolhas do cliente e preço final.</div>';
    const nome = pid => esc((PRODUCTS.find(p => p.id === pid) || {}).name || 'produto removido');
    return `<div class="grid">${lista.map(c => {
      const soma = r2((c.itens || []).reduce((s, i) => s + ((PRODUCTS.find(p => p.id === i.pid) || {}).price || 0) * i.q, 0));
      const indisp = (c.itens || []).filter(i => { const p = PRODUCTS.find(x => x.id === i.pid); return !p || p.on === false || p.dlv === false; });
      return `<div class="c-6 glass card"><div class="card-h"><h3>${esc(c.nome)}</h3><span class="tag ${c.on === false ? '' : indisp.length ? 'warn' : 'pos'}">${c.on === false ? 'inativo' : indisp.length ? 'item indisponível' : 'ativo'}</span></div>
        <div class="row between"><b class="num" style="font-size:18px">${brl(c.preco)}</b>${soma > c.preco ? `<span class="tag pos">economia ${brl(soma - c.preco)} nos itens fixos</span>` : ''}</div>
        ${(c.itens || []).length ? `<p style="font-size:13px;margin:8px 0 4px"><b>Inclui:</b> ${c.itens.map(i => `${i.q}× ${nome(i.pid)}`).join(', ')}</p>` : ''}
        ${(c.escolhas || []).map(g => `<p class="muted" style="font-size:12.5px;margin:2px 0">${esc(g.nome)}: escolha ${g.min === g.max ? g.min : `${g.min} a ${g.max}`} entre ${g.opcoes.map(nome).join(', ')}</p>`).join('')}
        <p class="muted" style="font-size:12px;margin:6px 0">${c.dias && c.dias.length ? 'Dias: ' + c.dias.map(d => DIAS[d]).join(', ') + ' · ' : ''}${c.ini || c.fim ? `Validade: ${c.ini || '…'} a ${c.fim || '…'}` : 'Sem prazo de validade'}${c.destaque ? ' · destaque' : ''}</p>
        <div class="row" style="gap:8px;margin-top:8px"><button class="toggle ${c.on !== false ? 'on' : ''}" data-action="dcComboTgl" data-id="${c.id}" aria-label="Ativo"></button><button class="btn sm" data-action="dcComboEditar" data-id="${c.id}">Editar</button><button class="btn sm ghost" data-action="dcComboExcluir" data-id="${c.id}">${ic('x')} Excluir</button></div></div>`;
    }).join('')}</div>`;
  }
  function editarCombo(c, novo) {
    if (!LD().exigir('cardapio')) return;
    const S = JSON.parse(JSON.stringify({ itens: c.itens || [], escolhas: c.escolhas || [] }));
    let foto = c.foto || '';
    const prods = PRODUCTS.filter(p => p.dlv !== false);
    const optProd = sel => prods.map(p => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)} · ${brl(p.price)}</option>`).join('');
    App.modal({ title: novo ? 'Novo combo' : `Editar · ${esc(c.nome)}`, size: 'wide',
      body: `<div class="grid"><div class="c-8"><div class="stack">
          <div class="row wrap" style="gap:10px"><div class="field" style="flex:2;min-width:200px"><label>Nome *</label><input class="input" id="cbN" value="${esc(c.nome || '')}" placeholder="ex.: Combo burger"></div><div class="field" style="flex:1;min-width:130px"><label>Preço final (R$) *</label><input class="input" id="cbP" type="number" step="0.01" min="0" value="${c.preco || ''}"></div></div>
          <div class="field"><label>Descrição</label><textarea class="input" id="cbD" rows="2" maxlength="300">${esc(c.descricao || '')}</textarea></div>
          <div class="row wrap" style="gap:10px"><div class="field" style="flex:1;min-width:180px"><label>Onde aparece</label><select class="select" id="cbCat"><option value="">Seção “Combos”</option>${CATEGORIES.map(k => `<option value="${k.id}" ${c.cat === k.id ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select></div><div class="field" style="flex:1;min-width:120px"><label>Ordem</label><input class="input" id="cbO" type="number" min="0" value="${+c.ordem || 0}"></div></div>
          <div class="card-h" style="margin-top:6px"><h3>Itens fixos</h3><button class="btn sm" id="cbAddI">${ic('plus')} Item</button></div><div id="cbI"></div><div id="cbSoma" class="muted" style="font-size:12.5px"></div>
          <div class="card-h" style="margin-top:6px"><h3>Escolhas do cliente</h3><button class="btn sm" id="cbAddG">${ic('plus')} Grupo de escolha</button></div><div id="cbG"></div>
          <div class="field"><label>Dias da semana (nenhum = todos)</label><div class="row wrap" style="gap:10px">${DIAS.map((d, i) => `<label class="row" style="gap:5px;font-size:13px"><input type="checkbox" class="cbDia" value="${i}" ${(c.dias || []).includes(i) ? 'checked' : ''}> ${d}</label>`).join('')}</div></div>
          <div class="row wrap" style="gap:10px"><div class="field" style="flex:1"><label>Início (opcional)</label><input class="input" type="date" id="cbIni" value="${esc(c.ini || '')}"></div><div class="field" style="flex:1"><label>Fim (opcional)</label><input class="input" type="date" id="cbFim" value="${esc(c.fim || '')}"></div></div>
          <div class="row wrap" style="gap:18px;font-size:13px"><label class="row" style="gap:8px"><input type="checkbox" id="cbAt" ${c.on !== false ? 'checked' : ''}> Ativo</label><label class="row" style="gap:8px"><input type="checkbox" id="cbDe" ${c.destaque ? 'checked' : ''}> Destaque na loja</label></div>
        </div></div>
        <div class="c-4"><div class="field"><label>Foto</label><div id="cbFotoBox" class="dc-foto">${foto ? `<img src="${foto}" alt="">` : ic('bag')}</div>
          <label class="btn sm" style="margin-top:8px;width:100%;justify-content:center;cursor:pointer">${ic('upload')} Escolher imagem<input type="file" accept="image/*" id="cbFoto" hidden></label>
          <button class="btn sm ghost" id="cbFotoX" style="margin-top:6px;width:100%;justify-content:center">Remover foto</button></div></div></div>`,
      foot: `<button class="btn ghost" data-action="close">Cancelar</button><button class="btn primary" id="cbOk">Salvar combo</button>`,
      onMount: el => {
        const pinta = () => {
          $('#cbI', el).innerHTML = S.itens.map((it, i) => `<div class="row" style="gap:8px;margin-bottom:6px"><select class="select" data-ci="${i}" style="flex:3">${optProd(it.pid)}</select><input class="input" type="number" min="1" max="20" data-cq="${i}" value="${it.q}" style="flex:1;max-width:90px" aria-label="Quantidade"><button class="btn sm ghost" data-cx="${i}">${ic('x')}</button></div>`).join('') || '<p class="muted" style="font-size:12.5px;margin:0 0 6px">Nenhum item fixo.</p>';
          const soma = r2(S.itens.reduce((s, i) => s + ((PRODUCTS.find(p => p.id === i.pid) || {}).price || 0) * i.q, 0));
          const preco = +$('#cbP', el).value || 0;
          $('#cbSoma', el).textContent = S.itens.length ? `Soma dos itens fixos: ${brl(soma)}${preco && soma > preco ? ` · o cliente economiza ${brl(soma - preco)}` : ''}` : '';
          $('#cbG', el).innerHTML = S.escolhas.map((g, gi) => `<div class="glass card tight" style="margin-bottom:8px"><div class="row wrap" style="gap:8px"><input class="input" data-gn="${gi}" value="${esc(g.nome)}" placeholder="ex.: Escolha a bebida" style="flex:2;min-width:160px"><input class="input" type="number" min="0" max="20" data-gmin="${gi}" value="${g.min}" style="width:80px" aria-label="Mínimo"><input class="input" type="number" min="1" max="20" data-gmax="${gi}" value="${g.max}" style="width:80px" aria-label="Máximo"><button class="btn sm ghost" data-gx="${gi}">${ic('x')}</button></div>
            <div class="muted" style="font-size:12px;margin:6px 0 4px">Mínimo · máximo de escolhas. Produtos que o cliente pode escolher:</div>
            <div class="dc-check-grid" style="max-height:150px">${prods.map(p => `<label class="row" style="gap:6px;font-size:12.5px"><input type="checkbox" data-gopt="${gi}" value="${p.id}" ${(g.opcoes || []).includes(p.id) ? 'checked' : ''}> ${esc(p.name)}</label>`).join('')}</div></div>`).join('') || '<p class="muted" style="font-size:12.5px;margin:0">Nenhuma escolha (combo só com itens fixos).</p>';
        };
        el.addEventListener('change', e => {
          const t = e.target, d = t.dataset;
          if (d.ci !== undefined) S.itens[+d.ci].pid = t.value;
          if (d.cq !== undefined) S.itens[+d.cq].q = Math.max(1, Math.min(20, Math.floor(+t.value || 1)));
          if (d.gn !== undefined) S.escolhas[+d.gn].nome = t.value;
          if (d.gmin !== undefined) S.escolhas[+d.gmin].min = Math.max(0, Math.floor(+t.value || 0));
          if (d.gmax !== undefined) S.escolhas[+d.gmax].max = Math.max(1, Math.floor(+t.value || 1));
          if (d.gopt !== undefined) { const g = S.escolhas[+d.gopt]; g.opcoes = t.checked ? [...new Set([...(g.opcoes || []), t.value])] : g.opcoes.filter(x => x !== t.value); }
          if (d.ci !== undefined || d.cq !== undefined) pinta();
          if (t.id === 'cbP') pinta();
        });
        el.addEventListener('click', e => { const t = e.target.closest('[data-cx],[data-gx]'); if (!t) return; if (t.dataset.cx !== undefined) S.itens.splice(+t.dataset.cx, 1); else S.escolhas.splice(+t.dataset.gx, 1); pinta(); });
        $('#cbAddI', el).onclick = () => { if (!prods.length) return; S.itens.push({ pid: prods[0].id, q: 1 }); pinta(); };
        $('#cbAddG', el).onclick = () => { S.escolhas.push({ id: uid('cg'), nome: '', min: 1, max: 1, opcoes: [] }); pinta(); };
        $('#cbFoto', el).onchange = async e => { try { foto = await LD().lerImagem(e.target.files[0], 420); $('#cbFotoBox', el).innerHTML = `<img src="${foto}" alt="">`; } catch (err) { App.toast('Imagem não carregada', err.message, 'warn', 'alert'); } };
        $('#cbFotoX', el).onclick = () => { foto = ''; $('#cbFotoBox', el).innerHTML = ic('bag'); };
        $('#cbOk', el).onclick = () => {
          const nomeC = $('#cbN', el).value.trim(), preco = r2(+$('#cbP', el).value), ini = $('#cbIni', el).value, fim = $('#cbFim', el).value;
          const esc2 = S.escolhas.map(g => ({ ...g, nome: String(g.nome || '').trim(), opcoes: [...new Set(g.opcoes || [])] }));
          if (!nomeC) return App.toast('Informe o nome do combo', '', 'warn', 'alert');
          if (!(preco > 0)) return App.toast('Informe o preço final', '', 'warn', 'alert');
          if (!S.itens.length && !esc2.length) return App.toast('Adicione itens ou escolhas', 'Um combo precisa de ao menos um item fixo ou uma escolha.', 'warn', 'alert');
          const ruim = esc2.find(g => !g.nome || !g.opcoes.length || g.min > g.max || g.opcoes.length < Math.max(1, g.min));
          if (ruim) return App.toast('Revise as escolhas', 'Cada escolha precisa de nome, produtos suficientes e mínimo menor ou igual ao máximo.', 'warn', 'alert');
          if (ini && fim && ini > fim) return App.toast('Período inválido', 'O início é depois do fim.', 'warn', 'alert');
          Object.assign(c, { nome: nomeC, preco, descricao: $('#cbD', el).value.trim(), cat: $('#cbCat', el).value, ordem: Math.max(0, Math.floor(+$('#cbO', el).value || 0)), itens: S.itens, escolhas: esc2,
            dias: [...el.querySelectorAll('.cbDia')].filter(x => x.checked).map(x => +x.value), ini, fim, on: $('#cbAt', el).checked, destaque: $('#cbDe', el).checked, foto });
          if (novo) combos().push(c);
          App.closeOverlay(); Store.save(); App.rerender(); App.toast('Combo salvo', `${nomeC} · ${brl(preco)}`, 'pos', 'check');
        };
        pinta();
      } });
  }

  /* ------------------------------------------------------------ ações */
  Object.assign(App.actions, {
    dcComboNovo: () => editarCombo({ id: uid('cb'), nome: '', preco: 0, itens: [], escolhas: [], on: true }, true),
    dcComboEditar: (el, id) => { const c = combos().find(x => x.id === id); if (c) editarCombo(c, false); },
    dcComboTgl: (el, id) => { if (!LD().exigir('cardapio')) return; const c = combos().find(x => x.id === id); if (!c) return; c.on = c.on === false; Store.save(); App.rerender(); },
    dcComboExcluir: (el, id) => { if (!LD().exigir('cardapio')) return; const c = combos().find(x => x.id === id); if (!c) return; App.confirm({ title: 'Excluir combo', kind: 'neg', ok: 'Excluir', text: `Excluir “${esc(c.nome)}”?`, onOk: () => { DLV.combos = combos().filter(x => x.id !== id); Store.save(); App.rerender(); } }); },
    rmsEntrar: () => entrar(),
    rmsSair: async (el, id, e) => { if (e) e.preventDefault(); try { const c = await cliente(); await c.auth.signOut(); sessao = null; App.rerender(); } catch (err) { } },
    rmsPublicar: () => publicar(false),
    rmsExtra: (el, id) => { const x = extras(); x[id] = !x[id]; Store.save(); App.rerender(); },
    rmsAnivCat: (el) => { extras().aniversario_categoria = el.value || ''; Store.save(); },
    rmsAbrirLoja: () => { const s = L().loja.slug; const base = (L().loja.site || 'https://lunorsistemas.online').replace(/\/+$/, ''); window.open(base ? `${base}/${s}` : `loja/index.html?loja=${encodeURIComponent(s)}`, '_blank', 'noopener'); },
    rmsDespublicar: () => { if (!LD().exigir('loja')) return; App.confirm({ title: 'Despublicar a loja', kind: 'neg', ok: 'Despublicar', text: 'A loja virtual sai do ar (o link passa a mostrar “loja não encontrada”). Você pode publicar de novo quando quiser.', onOk: async () => { try { const ch = await chaveDaLoja(false); await rpc('rms_integracao_config_loja', { p_chave: ch, p_cfg: { status: 'pausada' } }); Object.assign(nuvem(), { publicado: false, erro: '', hash: '' }); Store.save(); App.rerender(); App.toast('Loja despublicada', '', 'pos', 'check'); } catch (e) { App.toast('Falha ao despublicar', e.message, 'warn', 'alert'); } } }); },
  });

  window.RMSOrder = { rCombos, cardPublicacao, iframePreview, aoMontar, abrirPreview, construir, publicoLocal, publicar, sincronizar, sessao: () => sessao, cliente };
})();

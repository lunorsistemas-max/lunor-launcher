/* =========================================================================
   MARCA POR CLIENTE (Launcher)
   O Launcher entrega o mesmo RMS para todos. Aqui o RMS descobre, pelo e-mail
   da conta logada no Launcher, se aquela empresa tem identidade própria
   (ex.: Pier 8): aplica nome, cores, símbolo e fonte e, na primeira vez,
   começa ZERADO (sem os dados de demonstração). Sem marca: RMS padrão.
   A consulta devolve só a identidade visual — nunca dados, usuários ou PINs.
   ========================================================================= */
(function () {
  'use strict';
  const SB = { url: 'https://cucwzueinzfgaybzsccr.supabase.co', key: 'sb_publishable_Z4yRYwYAIzSmH6M0SDff0w_r7WluYvG' };
  const email = String((window.__LUNOR_SSO__ && window.__LUNOR_SSO__.email) || '').trim().toLowerCase();
  const ler = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } };

  // O Launcher (3.0.2+) já entrega a marca no SSO, consultada com o token da conta.
  // A consulta direta abaixo fica só para Launchers antigos e deixa de responder
  // quando o banco fechar estas funções ao acesso anônimo (docs/migracoes/rms-marca-autenticada.sql).
  const SSO = window.__LUNOR_SSO__ || {};
  const temSSO = k => Object.prototype.hasOwnProperty.call(SSO, k);
  async function buscar() {
    if (temSSO('rmsMarca')) return SSO.rmsMarca; // null = conta sem marca própria
    if (!email) return undefined;
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 4000);
    try {
      const r = await fetch(`${SB.url}/rest/v1/rpc/rms_marca_por_email`, { method: 'POST', signal: ctl.signal, headers: { apikey: SB.key, Authorization: `Bearer ${SB.key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_email: email }) });
      if (!r.ok) return undefined; return await r.json(); // null = conta sem marca própria
    } catch (e) { return undefined; } finally { clearTimeout(t); }
  }
  // RMS extras da conta (ex.: Pier 8 para o dono da Lunor): abrem à parte, com dados separados
  async function buscarExtras() {
    if (temSSO('rmsExtras')) return Array.isArray(SSO.rmsExtras) ? SSO.rmsExtras : undefined;
    if (!email) return undefined;
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 4000);
    try {
      const r = await fetch(`${SB.url}/rest/v1/rpc/rms_marcas_extras`, { method: 'POST', signal: ctl.signal, headers: { apikey: SB.key, Authorization: `Bearer ${SB.key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_email: email }) });
      return r.ok ? await r.json() : undefined;
    } catch (e) { return undefined; } finally { clearTimeout(t); }
  }
  const ESCOLHA = 'lunor-rms-escolha:' + email;
  // Modo admin: lista as versões personalizadas que esta conta pode abrir como administrador
  const ENTRAR_ADMIN = 'lunor-admin-entrar';
  function botaoTroca(extras, atual) {
    if (!extras || !extras.length) return;
    const svg = s => s && /^<svg[\s>]/.test(s) && !/<script|on\w+=|javascript:/i.test(s) ? s.replace('<svg', '<svg width="22" height="22"') : '';
    const versoes = [{ marca: '', nome: 'LUNOR RMS', desc: 'Versão principal da Lunor', cor: '#2b2b33' }, ...extras.map(x => ({ marca: x.marca, nome: x.nome || x.marca, desc: 'Versão personalizada · dados separados', cor: x.cor || '#1f7a5f', simbolo: x.simbolo }))];
    const agora = atual || '';
    const entrar = v => {
      try { v.marca ? localStorage.setItem(ESCOLHA, v.marca) : localStorage.removeItem(ESCOLHA); sessionStorage.setItem(ENTRAR_ADMIN, '1'); } catch (e) { }
      try { Store.saveLocal(); } catch (e) { }
      location.reload();
    };
    const abrir = () => App.modal({ title: 'Modo admin', size: 'narrow',
      body: `<p class="muted" style="margin:0 0 14px;font-size:13px">Escolha a versão do RMS para entrar como administrador. Cada versão guarda os próprios dados.</p>
        <div class="list">${versoes.map((v, k) => `<button class="li clickable" data-versao="${k}" style="width:100%;text-align:left;${v.marca === agora ? 'outline:1px solid var(--line-2,rgba(255,255,255,.18));border-radius:12px' : ''}">
          <span class="li-ic" style="background:${esc(v.cor)};color:#fff">${svg(v.simbolo) || esc(v.nome[0])}</span>
          <div class="li-main"><div class="li-t">${esc(v.nome)}</div><div class="li-s">${v.marca === agora ? 'Você está aqui' : esc(v.desc)}</div></div>
          ${v.marca === agora ? '<span class="tag pos">Atual</span>' : `<span class="tag">Entrar como admin</span>`}</button>`).join('')}</div>`,
      onMount: m => m.querySelectorAll('[data-versao]').forEach(b => { b.onclick = () => { const v = versoes[+b.dataset.versao]; if (v.marca === agora) return App.closeOverlay(); entrar(v); }; }) });
    const pintar = () => {
      const alvo = document.querySelector('.tb-right'); if (!alvo || document.getElementById('trocaRms')) return;
      const b = document.createElement('button'); b.id = 'trocaRms'; b.className = 'tb-btn'; b.style.whiteSpace = 'nowrap';
      b.title = 'Modo admin: abrir outra versão do RMS'; b.textContent = 'Admin · ' + (versoes.find(v => v.marca === agora) || versoes[0]).nome;
      b.onclick = abrir; alvo.insertBefore(b, alvo.firstChild);
    };
    pintar(); setTimeout(pintar, 800);
  }


  // Início: atalhos para cadastrar tudo o que é da casa (some quando o dono marca como configurado)
  function cartaoConfigurar(m) {
    const ITENS = [['produtos', 'Cardápio (produtos)', 'utensils'], ['categorias', 'Categorias', 'layers'], ['mesas', 'Mesas', 'table'], ['areas', 'Áreas do salão', 'grid'],
      ['usuarios', 'Usuários e PINs', 'lock'], ['equipe', 'Colaboradores', 'users'], ['insumos', 'Estoque (insumos)', 'box'], ['fornecedores', 'Fornecedores', 'truck'],
      ['planos', 'Programa de fidelidade', 'heart'], ['checklists', 'Checklists', 'check'], ['manual', 'Manual da casa', 'book'], ['pagar', 'Contas a pagar', 'wallet']];
    const html = () => { const n = c => { try { return ({ produtos: PRODUCTS, categorias: CATEGORIES, mesas: TABLES, areas: AREAS, usuarios: USERS, equipe: STAFF, insumos: INVENTORY, fornecedores: SUPPLIERS, planos: TIERS, checklists: CHECKLISTS, manual: MANUAL, pagar: PAYABLES }[c] || []); } catch (e) { return 0; } };
    const qtd = c => { const v = n(c); return Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.values(v).reduce((s, x) => s + (Array.isArray(x) ? x.length : 1), 0) : 0; };
      return `<div class="glass card" id="cfgCasa" style="margin-bottom:14px"><div class="card-h"><h3>${ic('sliders')} Configurar o ${esc(m.nome)}</h3><button class="btn sm ghost" id="cfgFeito">Já configurei, esconder</button></div>
        <p class="muted" style="margin:0 0 12px;font-size:13px">${esc([CONFIG.endereco, CONFIG.telefone, CONFIG.instagram].filter(Boolean).join(' · '))}</p>
        <div class="row wrap" style="gap:8px">${ITENS.map(([c, l, i]) => UI.manageBtn(c, `${l} · ${qtd(c)}`).replace('btn sm ghost', 'btn sm')).join('')}
          <button class="btn sm" data-go="delivery">${ic('bike')} Delivery e loja online</button><button class="btn sm" data-go="config">${ic('sliders')} Configurações</button></div></div>`; };
    const por = () => {
      if (CONFIG.configurado || App.current !== 'hoje' || document.getElementById('cfgCasa')) return;
      const v = document.getElementById('view'); if (!v || !v.firstElementChild) return;
      v.firstElementChild.insertAdjacentHTML('afterend', html());
      const f = document.getElementById('cfgFeito'); if (f) f.onclick = () => { CONFIG.configurado = true; Store.save(); document.getElementById('cfgCasa').remove(); };
    };
    // sem dados ainda, alguns gráficos dividem 0 por 0: deixa as barras e anéis vazios em vez de valores inválidos
    const semNaN = () => { const v = document.getElementById('view'); if (!v) return; v.querySelectorAll('*').forEach(el => { for (const a of el.attributes) if (a.value.includes('NaN')) el.setAttribute(a.name, a.value.replace(/NaN/g, '0')); }); };
    void por;   // substituído pela Configuração inicial (js/onboarding.js)
    const r0 = App.render.bind(App); App.render = function (id) { const x = r0(id); setTimeout(semNaN, 0); return x; };
  }

  function aplicar(m) {
    Object.assign(CONFIG, { system: m.sistema || m.nome, restaurant: m.nome, unit: m.unidade || CONFIG.unit, units: [m.unidade || CONFIG.unit] });
    if (m.fonte && /^[A-Za-z ]{2,40}$/.test(m.fonte)) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(m.fonte)}:wght@600;700;800&display=swap`; document.head.appendChild(l); }
    let css = String(m.css || '').replace(/<\/?style[^>]*>/gi, '');
    if (m.simbolo && /^<svg[\s>]/.test(m.simbolo) && !/<script|on\w+=|javascript:/i.test(m.simbolo)) {
      const svg = /xmlns=/.test(m.simbolo) ? m.simbolo : m.simbolo.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
      const uri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      const fundo = `linear-gradient(140deg, ${m.cor || '#1f7a5f'} 0%, #0b3d2c 100%)`;
      css += `\n.brand-mark{position:relative}.brand-mark::after{content:"";position:absolute;inset:20%;background:center/contain no-repeat url("${uri}")}`
        + `\n.lock-top::before{content:"";display:block;width:64px;height:64px;margin:0 auto 18px;border-radius:18px;background:url("${uri}") center/58% no-repeat, ${fundo};box-shadow:0 0 0 1px rgba(255,255,255,.12) inset, 0 12px 30px -10px rgba(0,0,0,.6)}`
        + `\n.lock-top::after{content:"${String(m.sistema || m.nome).replace(/["\\]/g, '')}";display:block;margin-top:10px;font-family:"${m.fonte || 'inherit'}",var(--font);font-weight:800;letter-spacing:.08em;font-size:15px;opacity:.85}`;
    }
    const s = document.createElement('style'); s.id = 'marca-cliente'; s.textContent = css; document.head.appendChild(s);
    document.title = (m.nome || 'RMS') + ' — RMS';
    const tc = document.querySelector('meta[name="theme-color"]'); if (tc && m.cor) tc.content = m.cor;
  }

  // primeira abertura da empresa neste aparelho: começa sem os dados de demonstração
  const ESVAZIAR_NUMEROS = new Set(['TODAY', 'DRE', 'BUDGET', 'GOALS', 'FIN_REV', 'FIN_COST', 'FIN_PROFIT']);
  const MANTER = new Set(['CONFIG', 'DLV', 'FIN_MONTHS', 'USERS', 'CASH', 'CHAT']);
  // dados iniciais da empresa (cardápio e informações públicas), versionados junto com o RMS
  async function semente(m) { try { const r = await fetch(`marcas/${encodeURIComponent(m.marca)}.json?v=${m.versao || 0}`, { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch (e) { return null; } }
  const zerarNumeros = o => { if (Array.isArray(o)) o.forEach((v, i) => { if (typeof v === 'number') o[i] = 0; else if (v && typeof v === 'object') zerarNumeros(v); });
    else if (o && typeof o === 'object') Object.keys(o).forEach(k => { const v = o[k]; if (typeof v === 'number') o[k] = 0; else if (Array.isArray(v) && v.every(x => x && typeof x === 'object')) { if (k === 'list' || k === 'items' || k === 'hist') v.splice(0); else zerarNumeros(v); } else if (v && typeof v === 'object') zerarNumeros(v); }); };
  // listas de exemplo que NÃO ficam salvas (o sistema recria a cada abertura): limpas sempre na casa real
  function limparExemplosFixos() {
    const G = { ANOMALIES: () => ANOMALIES, CASHFLOW: () => CASHFLOW, CHANNELS: () => CHANNELS, COPILOT: () => COPILOT, FEED: () => FEED, FIN: () => FIN, FORECAST: () => FORECAST, PAYABLES: () => PAYABLES, PRICE_HISTORY: () => PRICE_HISTORY, PUNCH: () => PUNCH, QUOTES: () => QUOTES, RESERVATIONS: () => RESERVATIONS, REVIEWS: () => REVIEWS, ROLES: () => ROLES, SCHEDULE: () => SCHEDULE, TIPS: () => TIPS, TODAY: () => TODAY, WEEK_FORECAST: () => WEEK_FORECAST }; const g = n => { try { return G[n] ? G[n]() : undefined; } catch (e) { return undefined; } }; // sem eval: lista fixa
    ['ANOMALIES', 'FEED', 'COPILOT', 'SCHEDULE', 'PUNCH'].forEach(n => { const v = g(n); if (Array.isArray(v)) v.splice(0); });
    const Q = g('QUOTES'); if (Q && typeof Q === 'object') Object.keys(Q).forEach(k => { Q[k] = []; });
    const PH = g('PRICE_HISTORY'); if (PH && typeof PH === 'object') Object.keys(PH).forEach(k => { PH[k] = Array.isArray(PH[k]) ? [] : PH[k]; });
    const T = g('TIPS'); if (T && typeof T === 'object') { if (Array.isArray(T.people)) T.people = []; T.pool = 0; }
    const RO = g('ROLES'); if (RO && typeof RO === 'object') Object.values(RO).forEach(r => { if (r && typeof r === 'object' && 'user' in r) r.user = ''; });
    ['WEEK_FORECAST', 'CHANNELS'].forEach(n => { const v = g(n); if (v) zerarNumeros(v); });
    const F = g('FIN'); if (F && F.chMix) { ['revenue', 'costs', 'profit'].forEach(k => F[k].fill(0)); F.chMix.forEach(r => r.fill(0)); F.heat.forEach(r => r.fill(0)); F.payMix.forEach(x => { x.v = 0; }); F.costMix.forEach(x => { x.v = 0; }); F.budget.forEach(b => { b[1] = 0; b[2] = 0; }); F.receivables.splice(0); }
    const CF = g('CASHFLOW'); if (Array.isArray(CF)) CF.forEach(d => { d.inflow = 0; d.outflow = 0; d.bal = 0; d.note = ''; });
    const PA = g('PAYABLES'); if (Array.isArray(PA)) for (let i = PA.length - 1; i >= 0; i--) if (/^cp\d+$/.test(PA[i].id)) PA.splice(i, 1);   // contas de exemplo
    const TD = g('TODAY'); if (TD && TD.spark) Object.values(TD.spark).forEach(a => { if (Array.isArray(a)) a.fill(0); });
    const RV = g('REVIEWS'); if (Array.isArray(RV)) for (let i = RV.length - 1; i >= 0; i--) if (!/^ro-/.test(RV[i].id)) RV.splice(i, 1);   // só avaliações reais da loja
    const FC = g('FORECAST'); if (Array.isArray(FC)) FC.forEach(f => { ['real', 'f', 'lo', 'hi'].forEach(k => { if (typeof f[k] === 'number') f[k] = 0; }); });
    const RS = g('RESERVATIONS'); if (Array.isArray(RS)) for (let i = RS.length - 1; i >= 0; i--) if (!/^r\d{10,}$/.test(RS[i].id)) RS.splice(i, 1);
  }
  // equipe da casa (aplicada uma vez por versão): usuários com PIN + colaboradores; não apaga quem o dono já cadastrou
  function aplicarEquipe(m, sem) {
    if (!sem || !Array.isArray(sem.equipe)) return;
    const flag = 'lunor-equipe-' + m.marca + ':v', v = +sem.equipeVersao || 1;
    if (+(localStorage.getItem(flag) || 0) >= v) return;
    const ph = USERS.findIndex(u => u.id === 'u0' && u.name === 'Administrador'); if (ph >= 0) USERS.splice(ph, 1);   // acesso provisório da instalação
    const ano = String(new Date().getFullYear());
    sem.equipe.forEach(e => {
      const ja = USERS.find(u => u.id === e.id || u.name === e.name);
      if (!ja) USERS.push({ id: e.id, name: e.name, role: e.role, pin: e.pin, initials: e.initials, trocarPin: true });   // PIN inicial: a pessoa cria o seu no primeiro acesso
      else if (ja.pin === e.pin) ja.trocarPin = true;
      if (Array.isArray(STAFF) && !STAFF.some(s => s.name === e.name)) STAFF.push({ id: 's-' + e.id, name: e.name, role: e.cargo, team: e.team, present: false, since: ano, train: 0, avatar: e.initials });
    });
    Store.save(); localStorage.setItem(flag, String(v));
    if (!USERS.some(u => u.id === App.state.userId)) {   // a sessão era do acesso provisório
      const dono = window.__LUNOR_SSO__ && USERS.find(u => u.role === 'dono');
      if (dono) { App.state.userId = dono.id; App.state.role = dono.role; App.save(); App.markActive(true); App.applyRole(true); } else App.lock();
    }
  }
  // horários de funcionamento da casa (aplicados uma vez por versão; depois o dono edita à vontade)
  function aplicarHorarios(m, sem) {
    if (!sem || !Array.isArray(sem.horarios) || !window.LunorDelivery) return;
    const flag = 'lunor-horarios-' + m.marca + ':v', v = +sem.horariosVersao || 1;
    if (+(localStorage.getItem(flag) || 0) >= v) return;
    const H = LunorDelivery.lojaConfig().horarios;
    H.dias = sem.horarios.map(d => d ? { aberto: true, ini: d[0], fim: d[1], ini2: d[2] || '', fim2: d[3] || '' } : { aberto: false, ini: '11:30', fim: '14:00', ini2: '', fim2: '' });
    Store.save(); localStorage.setItem(flag, String(v));
  }

  function zerar(m, sem) {
    const flag = 'lunor-zerado-' + m.marca, versao = (sem && +sem.versao) || 1;
    const feito = +(localStorage.getItem(flag + ':v') || (localStorage.getItem(flag) ? 1 : 0));
    // zera na primeira abertura ou quando a Lunor publica uma nova base inicial (antes de a casa começar a usar)
    if (!m.zerado || feito >= versao) return;
    // BACKUP antes de zerar: guarda o retrato anterior neste aparelho (recuperável com LunorReset.restaurar())
    try {
      const ant = localStorage.getItem('lunor-os-data-v1:' + m.marca);
      if (ant) localStorage.setItem('lunor-backup-' + m.marca, JSON.stringify({ em: new Date().toISOString(), deVersao: feito, dados: ant }));
    } catch (e) { /* sem espaço: segue sem backup local; o servidor da casa mantém o histórico de operações */ }
    try {
      localStorage.removeItem('lunor-os-data-v1:' + m.marca);
      // equipe e horários da casa voltam a ser aplicados sobre a base zerada; servidor da casa recebe a base nova
      localStorage.removeItem('lunor-equipe-' + m.marca + ':v'); localStorage.removeItem('lunor-horarios-' + m.marca + ':v');
      localStorage.setItem('lunor-reset-pendente:' + m.marca, String(versao));
      localStorage.removeItem('lunor-os');   // sessão anterior (usuário/cargo) não vale mais
    } catch (e) { }
    const o = Store.objs();   // o espaço desta empresa ainda está vazio: os dados de demonstração não entram
    Object.keys(o).forEach(k => {
      const v = o[k];
      if (ESVAZIAR_NUMEROS.has(k)) return zerarNumeros(v);
      if (MANTER.has(k)) return;
      if (Array.isArray(v)) v.splice(0);
      else if (v && typeof v === 'object') Object.keys(v).forEach(x => { if (Array.isArray(v[x])) v[x].splice(0); }); // listas agrupadas (ex.: checklists por turno)
    });
    PRODUCTS.splice(0); CATEGORIES.splice(0);
    if (sem && Array.isArray(sem.categorias)) CATEGORIES.push(...sem.categorias.map(c => ({ ...c })));
    if (sem && Array.isArray(sem.produtos)) PRODUCTS.push(...sem.produtos.map(p => ({ ...p })));
    USERS.splice(0, USERS.length, { id: 'u0', name: 'Administrador', role: 'dono', pin: '1234', initials: 'AD', active: true });
    const R = (sem && sem.restaurante) || {};
    Object.assign(CONFIG, { configurado: false, endereco: R.endereco || '', telefone: R.telefone || '', instagram: R.instagram || '', razao: R.razao || '' });
    if (typeof CASH === 'object') { CASH.open = false; CASH.opener = ''; CASH.openedAt = ''; CASH.fund = 0; CASH.moves = []; Object.keys(CASH.sales || {}).forEach(k => { CASH.sales[k] = 0; }); }
    if (typeof CHAT === 'object') Object.keys(CHAT).forEach(k => { CHAT[k] = []; });
    if (typeof DLV === 'object') {
      DLV.lojas = {}; DLV.adicionais = []; DLV.combos = []; DLV.midia = {};
      // Central de Delivery: dados reais da casa e nada de exemplo (zonas, cupom e promoções em branco)
      try { const L = window.LunorDelivery.lojaConfig();
        Object.assign(L.loja, { nome: m.nome, endereco: R.endereco || '', telefone: R.telefone || '', whatsapp: String(R.telefone || '').replace(/\D/g, ''), cor: m.cor || L.loja.cor });
        L.entrega.zonas = []; L.cupons = []; L.promocoes = []; L.horarios.excecoes = []; L.entrega.pedidoMinimo = 0; L.entrega.taxaPadrao = 0;
      } catch (e) { }
    }
    if (typeof ORDER_SEQ !== 'undefined') ORDER_SEQ = 1000;
    Object.assign(CONFIG, { onboarding: { ativo: true, iniciadoEm: new Date().toISOString(), tocadas: {}, dispensadas: {}, confirmadas: {} }, empresa: {}, financeiro: undefined, operacao: undefined, estoqueCfg: undefined });
    delete CONFIG.financeiro; delete CONFIG.operacao; delete CONFIG.estoqueCfg;
    try { localStorage.setItem(flag, String(Date.now())); localStorage.setItem(flag + ':v', String(versao)); localStorage.removeItem('lunor-rmsorder-lider'); } catch (e) { }
  }

  (async function iniciar() {
    const cache = ler('lunor-marca');
    let m = cache && cache.email === email ? cache.m : null;
    const r = await buscar();
    if (r && r.marca) { m = r; gravar('lunor-marca', { email, m: r }); }
    else if (r === null) { m = null; try { localStorage.removeItem('lunor-marca'); } catch (e) { } }
    // extras: a conta continua no RMS principal; o extra só abre quando escolhido
    let extras = await buscarExtras();
    if (extras === undefined) extras = (ler('lunor-extras:' + email) || []); else gravar('lunor-extras:' + email, extras);
    let escolha = null; try { escolha = localStorage.getItem(ESCOLHA); } catch (e) { }
    const extra = escolha && (extras || []).find(x => x.marca === escolha);
    if (extra) m = extra; else if (escolha) { try { localStorage.removeItem(ESCOLHA); } catch (e) { } }
    window.__LUNOR_MARCA__ = m || null;
    let sem = null;
    if (m) { sem = m.zerado ? await semente(m) : null; try { aplicar(m); zerar(m, sem); if (m.zerado) limparExemplosFixos(); } catch (e) { console.error('marca', e); } }
    App.start();
    if (m && m.zerado) { try { limparExemplosFixos(); aplicarHorarios(m, sem); aplicarEquipe(m, sem); App.rerender && App.rerender(); } catch (e) { console.error('marca', e); } } // de novo, depois de carregar o que estava salvo
    if (extras && extras.length) { let f = null; try { f = sessionStorage.getItem(ENTRAR_ADMIN); sessionStorage.removeItem(ENTRAR_ADMIN); } catch (e) { }
      if (f) { const dono = USERS.find(u => u.role === 'dono' && u.active !== false); if (dono) { App.state.userId = dono.id; App.state.role = dono.role; App.save(); App.markActive(true); App.applyRole(true); } } }   // entrou pelo modo admin: abre como dono
    botaoTroca(extras, extra ? extra.marca : '');
    if (m) cartaoConfigurar(m);
    if (m && m.zerado) { try { const r = localStorage.getItem('lunor-reset-pendente:' + m.marca); if (r && typeof Sync !== 'undefined') Sync.resetPendente = m.marca; } catch (e) { } }
    try { window.LunorOnboarding && LunorOnboarding.iniciar(); } catch (e) { console.error('onboarding', e); }
  })();
  // recuperação do retrato anterior ao reset (uso do suporte): LunorReset.backup() / LunorReset.restaurar()
  window.LunorReset = {
    backup() { const m = window.__LUNOR_MARCA__; if (!m) return null; const b = ler('lunor-backup-' + m.marca); return b ? { em: b.em, deVersao: b.deVersao, tamanho: (b.dados || '').length } : null; },
    restaurar() { const m = window.__LUNOR_MARCA__; if (!m) return false; const b = ler('lunor-backup-' + m.marca); if (!b || !b.dados) return false;
      try { localStorage.setItem('lunor-os-data-v1:' + m.marca, b.dados); localStorage.removeItem('lunor-reset-pendente:' + m.marca); } catch (e) { return false; } location.reload(); return true; },
  };
})();

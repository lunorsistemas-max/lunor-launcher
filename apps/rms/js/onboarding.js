/* =========================================================================
   CONFIGURAÇÃO INICIAL (onboarding) + CONSULTA DE CNPJ + PAINEL DE 1º USO
   - Aparece para empresas que começam do zero (marca com "zerado") ou que
     ainda não concluíram a configuração.
   - O status de cada etapa vem de validações reais dos dados (nunca só por
     ter aberto a etapa). Progresso salvo em CONFIG (aparelho + servidor da
     casa) e, com login na nuvem, também no banco (rms_empresas).
   - A consulta de CNPJ passa pela função da Lunor (limite de uso, cache,
     fonte substituível); se ela estiver fora, usa a BrasilAPI direto.
   ========================================================================= */
(function () {
  'use strict';
  const SB = 'https://cucwzueinzfgaybzsccr.supabase.co';
  const SB_KEY = 'sb_publishable_Z4yRYwYAIzSmH6M0SDff0w_r7WluYvG';

  /* ---------------- CNPJ: validação + consulta (fonte substituível) ---------------- */
  const CNPJ = {
    limpar: v => String(v || '').replace(/\D/g, '').slice(0, 14),
    mascara(v) { const d = this.limpar(v); return d.replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2'); },
    valido(v) {
      const d = this.limpar(v); if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
      const dv = n => { let s = 0, p = n - 7; for (let i = 0; i < n; i++) { s += +d[i] * p--; if (p < 2) p = 9; } const r = s % 11; return r < 2 ? 0 : 11 - r; };
      return dv(12) === +d[12] && dv(13) === +d[13];
    },
    cache: new Map(),
    /* Adaptadores: cada fonte devolve o mesmo formato. Trocar de fonte = trocar/ordenar aqui. */
    fontes: [
      { nome: 'Lunor', url: c => `${SB}/functions/v1/rms-cnpj?cnpj=${c}`, headers: { apikey: SB_KEY }, ler: j => j && j.ok && j.dados ? Object.assign({}, j.dados, { _fonte: (j.fonte || 'Receita') + ' via Lunor' }) : (j && j.erro === 'nao_encontrado' ? { naoEncontrado: true } : null) },
      { nome: 'BrasilAPI', url: c => `https://brasilapi.com.br/api/cnpj/v1/${c}`, headers: {}, ler: (j, st) => st === 404 ? { naoEncontrado: true } : j && j.cnpj ? CNPJ.daBrasilApi(j) : null },
    ],
    daBrasilApi(j) {
      const tel = String(j.ddd_telefone_1 || '').replace(/\D/g, '');
      const num = String(j.numero || '').trim();
      const tipo = String(j.descricao_tipo_de_logradouro || '').trim(), log = String(j.logradouro || '').trim();
      return {
        cnpj: this.limpar(j.cnpj), razao: j.razao_social || '', fantasia: j.nome_fantasia || '',
        cep: String(j.cep || '').replace(/\D/g, ''), logradouro: [tipo && !log.toUpperCase().startsWith(tipo.toUpperCase()) ? tipo : '', log].filter(Boolean).join(' '),
        numero: /^(s\/?n|sn|0)$/i.test(num) ? '' : num, complemento: j.complemento || '', bairro: j.bairro || '', cidade: j.municipio || '', uf: j.uf || '',
        telefone: tel.length >= 10 ? tel : '', email: (j.email || '').toLowerCase(), ie: '',
        situacao: j.descricao_situacao_cadastral || '', abertura: j.data_inicio_atividade || '',
        cnae: j.cnae_fiscal ? String(j.cnae_fiscal) : '', cnaeDesc: j.cnae_fiscal_descricao || '', natureza: j.natureza_juridica || '', porte: j.porte || j.descricao_porte || '',
      };
    },
    async consultar(v) {
      const c = this.limpar(v);
      if (!this.valido(c)) return { erro: 'invalido' };
      if (this.cache.has(c)) return this.cache.get(c);
      let ultimo = 'indisponivel';
      for (const f of this.fontes) {
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
        try {
          const r = await fetch(f.url(c), { headers: f.headers, signal: ctl.signal });
          if (r.status === 429) { ultimo = 'limite'; continue; }
          let j = null; try { j = await r.json(); } catch (e) { }
          const d = f.ler(j, r.status);
          if (d && d.naoEncontrado) { const out = { erro: 'nao_encontrado' }; this.cache.set(c, out); return out; }
          if (d) { const fonte = d._fonte || f.nome; delete d._fonte; const out = { dados: d, fonte }; this.cache.set(c, out); return out; }
        } catch (e) { ultimo = e.name === 'AbortError' ? 'timeout' : 'indisponivel'; }
        finally { clearTimeout(t); }
      }
      return { erro: ultimo };
    },
  };
  window.LunorCNPJ = CNPJ;

  /* ---------------- Estado ---------------- */
  const ETAPAS = [
    { id: 'empresa', n: 'Dados da empresa', i: 'file', d: 'CNPJ, endereço e contato' },
    { id: 'usuarios', n: 'Usuários e permissões', i: 'lock', d: 'Administrador, equipe e PINs' },
    { id: 'funcionamento', n: 'Funcionamento', i: 'clock', d: 'Dias, horários e como a casa opera' },
    { id: 'produtos', n: 'Produtos', i: 'utensils', d: 'Categorias e cardápio', pode: true },
    { id: 'estoque', n: 'Estoque', i: 'box', d: 'Controle, unidades e insumos', pode: true },
    { id: 'financeiro', n: 'Financeiro', i: 'wallet', d: 'Contas, categorias e meios de pagamento' },
    { id: 'rmsorder', n: 'RMS Order', i: 'bike', d: 'Entrega, retirada e pedidos online', pode: true },
    { id: 'personalizacao', n: 'Personalização', i: 'sparkles', d: 'Logo e informações de exibição', pode: true },
  ];
  const ROT = { nao_iniciada: ['Não iniciada', ''], andamento: ['Em andamento', 'info'], concluida: ['Concluída', 'pos'], pendente: ['Pendente', 'warn'] };
  const CAT_REC = ['Vendas no salão', 'Delivery', 'Retirada', 'Eventos', 'Outras receitas'];
  const CAT_DESP = ['Fornecedores (insumos)', 'Folha de pagamento', 'Aluguel', 'Energia, água e gás', 'Impostos', 'Taxas de cartão', 'Manutenção', 'Marketing', 'Outras despesas'];

  function ob() {
    CONFIG.onboarding = CONFIG.onboarding && typeof CONFIG.onboarding === 'object' ? CONFIG.onboarding : {};
    const o = CONFIG.onboarding;
    o.tocadas = o.tocadas || {}; o.dispensadas = o.dispensadas || {}; o.confirmadas = o.confirmadas || {};
    return o;
  }
  function emp() {
    CONFIG.empresa = CONFIG.empresa && typeof CONFIG.empresa === 'object' ? CONFIG.empresa : {};
    const e = CONFIG.empresa;
    if (!e._importado) {   // primeira vez: aproveita o que a base inicial da casa já trouxe (sem inventar nada)
      e._importado = true;
      if (!e.razao && CONFIG.razao) e.razao = CONFIG.razao;
      if (!e.fantasia && window.__LUNOR_MARCA__ && window.__LUNOR_MARCA__.nome) e.fantasia = window.__LUNOR_MARCA__.nome;
      if (!e.telefone && CONFIG.telefone) e.telefone = String(CONFIG.telefone).replace(/\D/g, '');
      if (!e.logradouro && CONFIG.endereco) {
        const m = String(CONFIG.endereco).match(/^(.*?),\s*(\d+[A-Za-z]?)\s*-\s*(.*?),\s*(.*?)\s*-\s*([A-Z]{2}),\s*([\d-]{8,9})/);
        if (m) Object.assign(e, { logradouro: m[1], numero: m[2], bairro: m[3], cidade: m[4], uf: m[5], cep: m[6].replace(/\D/g, '') });
      }
    }
    return e;
  }
  function fin() {
    CONFIG.financeiro = CONFIG.financeiro && typeof CONFIG.financeiro === 'object' ? CONFIG.financeiro : {};
    const f = CONFIG.financeiro;
    f.contas = Array.isArray(f.contas) ? f.contas : [];
    f.catReceita = Array.isArray(f.catReceita) ? f.catReceita : CAT_REC.slice();
    f.catDespesa = Array.isArray(f.catDespesa) ? f.catDespesa : CAT_DESP.slice();
    f.metodos = f.metodos && typeof f.metodos === 'object' ? f.metodos : { dinheiro: true, pix: true, debito: true, credito: true, vr: false };
    return f;
  }
  function op() {
    CONFIG.operacao = CONFIG.operacao && typeof CONFIG.operacao === 'object' ? CONFIG.operacao : { salao: true, delivery: true, retirada: true, reservas: true };
    CONFIG.estoqueCfg = CONFIG.estoqueCfg && typeof CONFIG.estoqueCfg === 'object' ? CONFIG.estoqueCfg : { controlar: true, baixaAuto: true, unidades: ['un', 'kg', 'g', 'L', 'ml', 'cx', 'pct'] };
    return CONFIG.operacao;
  }
  const loja = () => { try { return window.LunorDelivery ? LunorDelivery.lojaConfig() : null; } catch (e) { return null; } };
  const ativa = () => !!(window.__LUNOR_MARCA__ && window.__LUNOR_MARCA__.zerado) || !!(CONFIG.onboarding && CONFIG.onboarding.ativo);

  /* Critérios reais de conclusão */
  function criterio(id) {
    const o = ob(), e = emp();
    switch (id) {
      case 'empresa': return CNPJ.valido(e.cnpj) && !!(e.razao || '').trim() && !!(e.cidade || '').trim() && /^[A-Z]{2}$/.test(e.uf || '') && (String(e.telefone || '').replace(/\D/g, '').length >= 10 || /.+@.+\..+/.test(e.email || ''));
      case 'usuarios': { const at = USERS.filter(u => u.active !== false); return at.some(u => u.role === 'dono') && !at.some(u => String(u.pin) === '1234') && !!o.confirmadas.usuarios; }
      case 'funcionamento': { const L = loja(); const abre = L ? L.horarios.dias.some(d => d.aberto && d.ini && d.fim) : true; return abre && !!o.confirmadas.funcionamento; }
      case 'produtos': return CATEGORIES.length > 0 && PRODUCTS.some(p => +p.price > 0);
      case 'estoque': return !!o.confirmadas.estoque;
      case 'financeiro': { const f = fin(); return f.contas.length > 0 && Object.values(f.metodos).some(Boolean); }
      case 'rmsorder': return !!o.confirmadas.rmsorder;
      case 'personalizacao': return !!o.confirmadas.personalizacao && !!(CONFIG.restaurant || '').trim();
    }
    return false;
  }
  function status(id) {
    const o = ob();
    if (criterio(id)) return 'concluida';
    if (o.dispensadas[id]) return 'pendente';
    if (o.tocadas[id]) return 'andamento';
    return 'nao_iniciada';
  }
  function progresso() { const s = ETAPAS.map(x => status(x.id)); return { feitas: s.filter(x => x === 'concluida').length, total: ETAPAS.length, pend: ETAPAS.filter((x, i) => s[i] !== 'concluida') }; }
  function registrarStatus() {   // grava o retrato dos status (vai para o servidor da casa e para a nuvem)
    const o = ob(); o.status = {}; ETAPAS.forEach(x => { o.status[x.id] = status(x.id); });
    const p = progresso(); o.progresso = p.feitas + '/' + p.total; o.atualizado = new Date().toISOString();
  }
  function salvar() { registrarStatus(); Store.save(); Nuvem.agendar(); }

  /* ---------------- Nuvem (opcional: só com login Supabase válido) ---------------- */
  const Nuvem = {
    t: 0, estado: 'local',
    token() {
      const s = window.__LUNOR_SSO__ || {};
      if (s.access_token || s.token) return s.access_token || s.token;
      try { const j = JSON.parse(localStorage.getItem('lunor-banco-auth') || 'null'); if (j && j.access_token && (!j.expires_at || j.expires_at * 1000 > Date.now())) return j.access_token; } catch (e) { }
      return '';
    },
    agendar() { clearTimeout(this.t); this.t = setTimeout(() => this.enviar(), 1500); },
    // aparelho novo: recupera da nuvem o que a empresa já configurou (sem sobrescrever o que existe aqui)
    async carregar() {
      const tk = this.token(); if (!tk) return false;
      try {
        const r = await fetch(`${SB}/rest/v1/rpc/rms_empresa_ler`, { method: 'POST', headers: { apikey: SB_KEY, Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_marca: (window.__LUNOR_MARCA__ && window.__LUNOR_MARCA__.marca) || null }) });
        if (!r.ok) return false; const j = await r.json(); if (!j || !j.dados) return false;
        const e = emp(); let mudou = false;
        Object.keys(j.dados).forEach(k => { if (typeof j.dados[k] === 'string' && j.dados[k] && !e[k]) { e[k] = j.dados[k]; mudou = true; } });
        const o = ob(), n = j.onboarding || {};
        ['confirmadas', 'dispensadas'].forEach(g => Object.keys(n[g] || {}).forEach(k => { if (n[g][k] && !o[g][k]) { o[g][k] = true; mudou = true; } }));
        if (n.concluidoEm && !o.concluidoEm) { o.concluidoEm = n.concluidoEm; mudou = true; }
        this.estado = 'nuvem'; if (mudou) { registrarStatus(); Store.save(); if (App.current === 'onboarding' || App.current === 'hoje') App.rerender(); }
        return mudou;
      } catch (err) { return false; }
    },
    async enviar() {
      const tk = this.token(); if (!tk) { this.estado = 'local'; return; }
      const e = { ...emp() }; delete e._importado; delete e.logo;   // logo fica no aparelho (imagem grande)
      try {
        const r = await fetch(`${SB}/rest/v1/rpc/rms_empresa_salvar`, { method: 'POST', headers: { apikey: SB_KEY, Authorization: 'Bearer ' + tk, 'Content-Type': 'application/json' },
          body: JSON.stringify({ p_marca: (window.__LUNOR_MARCA__ && window.__LUNOR_MARCA__.marca) || null, p_dados: e, p_onboarding: { status: ob().status, progresso: ob().progresso, dispensadas: ob().dispensadas, confirmadas: ob().confirmadas, concluidoEm: ob().concluidoEm || null } }) });
        this.estado = r.ok ? 'nuvem' : 'local';
      } catch (err) { this.estado = 'local'; }
    },
  };

  /* ---------------- Interface ---------------- */
  const css = `
  .ob-wrap{display:grid;grid-template-columns:280px minmax(0,1fr);gap:14px;align-items:start}
  .ob-steps{position:sticky;top:84px;padding:14px}
  .ob-prog{height:6px;border-radius:99px;background:var(--glass-3);overflow:hidden;margin:6px 0 14px}.ob-prog i{display:block;height:100%;background:var(--pos);border-radius:99px;transition:width .5s var(--spring,ease)}
  .ob-st{display:flex;gap:10px;align-items:center;width:100%;text-align:left;padding:9px 10px;border-radius:12px;border:1px solid transparent;background:none;color:inherit;cursor:pointer;font:inherit}
  .ob-st:hover{background:var(--glass-2)}.ob-st.on{background:var(--glass-2);border-color:var(--line)}
  .ob-st:focus-visible,.ob-wrap .btn:focus-visible,.ob-wrap .input:focus-visible{outline:2px solid var(--info);outline-offset:2px}
  .ob-n{flex:none;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;font-size:12px;font-weight:600;background:var(--glass-3);color:var(--ink-2)}
  .ob-st[data-s=concluida] .ob-n{background:var(--pos-bg);color:var(--pos)}.ob-st[data-s=andamento] .ob-n{background:var(--info-bg);color:var(--info)}.ob-st[data-s=pendente] .ob-n{background:var(--warn-bg);color:var(--warn)}
  .ob-st b{display:block;font-size:13px;font-weight:600}.ob-st small{display:block;font-size:11.5px;color:var(--ink-3)}
  .ob-panel{padding:22px}.ob-panel h2{margin:0 0 4px;font-size:22px}.ob-panel>p.muted{margin:0 0 18px;font-size:13.5px}
  .ob-g{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px}.ob-g .s2{grid-column:span 2}.ob-g .s3{grid-column:span 3}.ob-g .s4{grid-column:span 4}.ob-g .s6{grid-column:span 6}.ob-g .s1{grid-column:span 1}
  .ob-sec{font-size:11.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-3);margin:20px 0 10px;font-weight:600}
  .ob-foot{display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:center;margin-top:22px;padding-top:16px;border-top:1px solid var(--line)}
  .ob-msg{font-size:12.5px;min-height:18px;margin-top:6px}.ob-msg.err{color:var(--neg)}.ob-msg.ok{color:var(--pos)}.ob-msg.inf{color:var(--ink-3)}
  .ob-spin{display:inline-block;width:12px;height:12px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:obspin .7s linear infinite;vertical-align:-2px;margin-right:6px}
  @keyframes obspin{to{transform:rotate(360deg)}}
  .ob-chk{display:flex;gap:10px;align-items:center;justify-content:space-between;padding:10px 12px;border:1px solid var(--line);border-radius:12px}
  .ob-chk span{font-size:13px}.ob-chk small{display:block;color:var(--ink-3);font-size:11.5px}
  .ob-day{display:grid;grid-template-columns:90px 50px repeat(4,minmax(0,1fr));gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid var(--line)}
  .ob-hero{padding:34px 28px;text-align:left}.ob-hero h1{font-size:34px;margin:6px 0 8px;line-height:1.1}.ob-hero p{max-width:620px;color:var(--ink-2)}
  .ob-sum{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px}
  .ob-empty{display:flex;flex-direction:column;gap:10px;align-items:flex-start;padding:18px}.ob-empty .li-ic{width:36px;height:36px}.ob-empty b{font-size:14px}.ob-empty p{margin:0;font-size:13px;color:var(--ink-3)}
  .ob-logo{width:72px;height:72px;border-radius:16px;border:1px dashed var(--line-2);display:grid;place-items:center;overflow:hidden;background:var(--glass-2)}.ob-logo img{width:100%;height:100%;object-fit:contain}
  @media (max-width:900px){.ob-wrap{grid-template-columns:1fr}.ob-steps{position:static}.ob-g .s1,.ob-g .s2,.ob-g .s3,.ob-g .s4{grid-column:span 6}.ob-day{grid-template-columns:70px 44px 1fr 1fr}.ob-day .t2{display:none}}
  @media (prefers-reduced-motion:reduce){.ob-prog i{transition:none}.ob-spin{animation:none}}`;
  const st = document.createElement('style'); st.id = 'onboarding-css'; st.textContent = css; document.head.appendChild(st);

  const campo = (k, l, v, o = {}) => `<div class="field ${o.cls || 's3'}"><label for="ob-${k}">${l}${o.req ? ' *' : ''}</label><input class="input" id="ob-${k}" data-k="${k}" value="${esc(v || '')}" ${o.ph ? `placeholder="${esc(o.ph)}"` : ''} ${o.type ? `type="${o.type}"` : ''} ${o.mode ? `inputmode="${o.mode}"` : ''} ${o.max ? `maxlength="${o.max}"` : ''} ${o.ro ? 'readonly' : ''} autocomplete="off"></div>`;
  const chave = (k, l, on, sub = '') => `<label class="ob-chk"><span>${l}${sub ? `<small>${sub}</small>` : ''}</span><button type="button" class="toggle ${on ? 'on' : ''}" data-tg="${k}" role="switch" aria-checked="${on ? 'true' : 'false'}" aria-label="${esc(l)}"></button></label>`;
  const tagS = s => `<span class="tag ${ROT[s][1]}">${ROT[s][0]}</span>`;
  const qtdTxt = (n, s, p) => `${n} ${n === 1 ? s : p}`;
  const telFmt = v => { const d = String(v || '').replace(/\D/g, ''); return d.length === 11 ? d.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3') : d.length === 10 ? d.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3') : d; };
  const cepFmt = v => { const d = String(v || '').replace(/\D/g, ''); return d.length === 8 ? d.slice(0, 5) + '-' + d.slice(5) : d; };

  const V = { etapa: null };

  function telaBoasVindas() {
    const p = progresso();
    return `<div class="glass ob-hero">
      <div class="eyebrow">${ic('sparkles')} Configuração inicial · ${esc(CONFIG.restaurant || 'sua empresa')}</div>
      <h1>Bem-vindo ao RMS!</h1>
      <p>Vamos configurar seu sistema para que sua empresa possa começar a operar. São ${ETAPAS.length} etapas curtas. Você pode parar quando quiser e continuar depois de onde parou, e pode usar o sistema enquanto isso.</p>
      <div class="ob-prog" style="max-width:420px" role="progressbar" aria-valuemin="0" aria-valuemax="${p.total}" aria-valuenow="${p.feitas}"><i style="width:${p.feitas / p.total * 100}%"></i></div>
      <p class="muted" style="font-size:13px;margin:0 0 18px">${p.feitas} de ${p.total} etapas concluídas</p>
      <div class="row wrap" style="gap:8px"><button class="btn primary" data-ob="continuar">${ic('chevR')} ${p.feitas || Object.keys(ob().tocadas).length ? 'Continuar de onde parei' : 'Começar a configuração'}</button>
        <button class="btn ghost" data-go="hoje">Ir para o início</button></div>
    </div>`;
  }

  function painelEmpresa() {
    const e = emp();
    return `<h2>Dados da empresa</h2><p class="muted">Digite o CNPJ: buscamos os dados públicos da Receita e preenchemos para você revisar. Tudo continua editável, e você pode preencher à mão.</p>
      <div class="ob-g">
        <div class="field s3"><label for="ob-cnpj">CNPJ *</label><input class="input" id="ob-cnpj" data-k="cnpj" value="${esc(CNPJ.mascara(e.cnpj))}" inputmode="numeric" maxlength="18" placeholder="00.000.000/0000-00" autocomplete="off" aria-describedby="ob-cnpj-msg"><div class="ob-msg inf" id="ob-cnpj-msg" aria-live="polite">${e.cnpjFonte ? `Dados consultados em ${esc(e.cnpjFonte)}. Revise antes de salvar.` : ''}</div></div>
        <div class="field s3"><label>&nbsp;</label><button class="btn" data-ob="buscarCnpj" type="button">${ic('search')} Buscar dados do CNPJ</button></div>
        ${campo('razao', 'Razão social', e.razao, { req: true, cls: 's6' })}
        ${campo('fantasia', 'Nome fantasia', e.fantasia, { cls: 's6' })}
        ${campo('cep', 'CEP', cepFmt(e.cep), { cls: 's2', mode: 'numeric', max: 9 })}
        ${campo('logradouro', 'Logradouro', e.logradouro, { cls: 's4' })}
        ${campo('numero', 'Número', e.numero, { cls: 's1' })}
        ${campo('complemento', 'Complemento', e.complemento, { cls: 's2' })}
        ${campo('bairro', 'Bairro', e.bairro, { cls: 's3' })}
        ${campo('cidade', 'Cidade', e.cidade, { req: true, cls: 's4' })}
        ${campo('uf', 'UF', e.uf, { req: true, cls: 's2', max: 2 })}
        ${campo('telefone', 'Telefone', telFmt(e.telefone), { cls: 's3', mode: 'tel' })}
        ${campo('email', 'E-mail', e.email, { cls: 's3', type: 'email' })}
        ${campo('responsavel', 'Responsável principal', e.responsavel, { cls: 's3' })}
        ${campo('ie', 'Inscrição estadual', e.ie, { cls: 's3', ph: 'Preencha se tiver' })}
      </div>
      <div class="ob-sec">Dados cadastrais (da consulta, editáveis)</div>
      <div class="ob-g">
        ${campo('situacao', 'Situação cadastral', e.situacao, { cls: 's2' })}
        ${campo('abertura', 'Data de abertura', e.abertura, { cls: 's2' })}
        ${campo('porte', 'Porte', e.porte, { cls: 's2' })}
        ${campo('cnae', 'CNAE principal', e.cnae, { cls: 's2' })}
        ${campo('cnaeDesc', 'Descrição do CNAE', e.cnaeDesc, { cls: 's4' })}
        ${campo('natureza', 'Natureza jurídica', e.natureza, { cls: 's6' })}
      </div>
      <div class="ob-msg err" id="ob-val" aria-live="polite"></div>`;
  }

  function painelUsuarios() {
    const at = USERS.filter(u => u.active !== false), donos = at.filter(u => u.role === 'dono'), padrao = at.filter(u => String(u.pin) === '1234');
    return `<h2>Usuários e permissões</h2><p class="muted">Cada pessoa entra com o próprio PIN, e o cargo define o que ela pode ver e fazer. É preciso ter pelo menos um administrador (cargo Dono).</p>
      <div class="list">${at.length ? at.map(u => `<div class="li"><span class="li-ic">${esc(u.initials || (u.name || '?')[0])}</span><div class="li-main"><div class="li-t">${esc(u.name)}</div><div class="li-s">${esc((ROLES[u.role] || {}).name || u.role)} · ${u.trocarPin ? 'vai criar o próprio PIN no 1º acesso' : String(u.pin) === '1234' ? '<span class="neg">PIN padrão 1234, troque</span>' : 'PIN definido'}</div></div>${u.role === 'dono' ? '<span class="tag violet">Administrador</span>' : ''}</div>`).join('') : '<div class="empty">Nenhum usuário ativo.</div>'}</div>
      <div class="ob-msg ${donos.length ? 'ok' : 'err'}">${donos.length ? `${qtdTxt(donos.length, 'administrador autorizado', 'administradores autorizados')}.` : 'Cadastre ao menos um usuário com cargo Dono.'}</div>
      ${padrao.length ? `<div class="ob-msg err">${padrao.map(u => esc(u.name)).join(', ')} ainda usa o PIN padrão 1234. Troque em Usuários e PINs para concluir.</div>` : ''}
      <div class="row wrap" style="gap:8px;margin-top:12px">${UI.manageBtn('usuarios', 'Usuários e PINs').replace('btn sm ghost', 'btn')}${UI.manageBtn('equipe', 'Colaboradores').replace('btn sm ghost', 'btn')}</div>
      <p class="muted" style="font-size:12.5px;margin-top:12px">Perfis de acesso disponíveis: ${Object.values(ROLES).map(r => esc(r.name)).join(', ')}.</p>`;
  }

  function painelFuncionamento() {
    const L = loja(), o = op(); const D = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
    return `<h2>Funcionamento</h2><p class="muted">Dias e horários de atendimento (usados também na loja online) e como a casa opera. Ative só o que você usa.</p>
      ${L ? `<div class="ob-day" style="font-size:11.5px;color:var(--ink-3)"><span>Dia</span><span>Abre</span><span>Início</span><span>Fim</span><span class="t2">2º turno início</span><span class="t2">2º turno fim</span></div>
      ${L.horarios.dias.map((d, i) => `<div class="ob-day"><b style="font-size:13px">${D[i]}</b><button type="button" class="toggle ${d.aberto ? 'on' : ''}" data-dia="${i}" role="switch" aria-checked="${d.aberto}" aria-label="${D[i]} aberto"></button>
        <input class="input sm" type="time" data-h="${i}:ini" value="${esc(d.ini || '')}" aria-label="${D[i]} início"><input class="input sm" type="time" data-h="${i}:fim" value="${esc(d.fim || '')}" aria-label="${D[i]} fim">
        <input class="input sm t2" type="time" data-h="${i}:ini2" value="${esc(d.ini2 || '')}" aria-label="${D[i]} início do 2º turno"><input class="input sm t2" type="time" data-h="${i}:fim2" value="${esc(d.fim2 || '')}" aria-label="${D[i]} fim do 2º turno"></div>`).join('')}` : ''}
      <div class="ob-sec">Como a casa opera</div>
      <div class="ob-g">${[['salao', 'Salão com mesas', 'Mesas, comandas e garçons'], ['delivery', 'Delivery', 'Entrega própria'], ['retirada', 'Retirada no balcão', ''], ['reservas', 'Reservas', '']].map(([k, l, s]) => `<div class="s3">${chave('op:' + k, l, o[k], s)}</div>`).join('')}
        <div class="field s3"><label for="ob-taxa">Taxa de serviço (%)</label><input class="input" id="ob-taxa" type="number" min="0" max="20" step="1" value="${Math.round((+CONFIG.serviceFee || 0) * 100)}"></div></div>`;
  }

  function painelProdutos() {
    return `<h2>Produtos</h2><p class="muted">Cadastre categorias e produtos com preço, custo e praça de preparo. Nenhum produto de exemplo é criado. Você pode começar agora ou deixar para depois.</p>
      <div class="ob-sum"><div class="glass card"><div class="li-s">Categorias</div><div style="font-size:26px;font-weight:600">${CATEGORIES.length}</div></div><div class="glass card"><div class="li-s">Produtos</div><div style="font-size:26px;font-weight:600">${PRODUCTS.length}</div></div><div class="glass card"><div class="li-s">Com preço definido</div><div style="font-size:26px;font-weight:600">${PRODUCTS.filter(p => +p.price > 0).length}</div></div></div>
      ${!CATEGORIES.length ? `<div class="ob-msg inf">Comece pelas categorias (ex.: Pizzas, Bebidas). Depois cadastre os produtos dentro delas.</div>` : ''}
      <div class="row wrap" style="gap:8px;margin-top:14px">${UI.manageBtn('categorias', 'Categorias').replace('btn sm ghost', 'btn')}${UI.manageBtn('produtos', 'Produtos').replace('btn sm ghost', CATEGORIES.length ? 'btn primary' : 'btn')}<button class="btn ghost" data-go="cardapio">${ic('utensils')} Ver cardápio</button></div>
      <p class="muted" style="font-size:12.5px;margin-top:12px">Concluída quando houver ao menos uma categoria e um produto com preço.</p>`;
  }

  function painelEstoque() {
    op(); const E = CONFIG.estoqueCfg;
    return `<h2>Estoque</h2><p class="muted">O estoque começa zerado. Ele só muda quando você registrar insumos, compras ou contagens.</p>
      <div class="ob-g"><div class="s3">${chave('es:controlar', 'Controlar estoque de insumos', E.controlar, 'Quantidades, mínimos e validade')}</div><div class="s3">${chave('es:baixaAuto', 'Baixa automática pela venda', E.baixaAuto, 'Usa a ficha técnica do produto')}</div>
        <div class="field s6"><label for="ob-uni">Unidades de medida (separe por vírgula)</label><input class="input" id="ob-uni" value="${esc((E.unidades || []).join(', '))}"></div></div>
      <div class="ob-sum" style="margin-top:14px"><div class="glass card"><div class="li-s">Insumos cadastrados</div><div style="font-size:26px;font-weight:600">${INVENTORY.length}</div></div><div class="glass card"><div class="li-s">Fornecedores</div><div style="font-size:26px;font-weight:600">${SUPPLIERS.length}</div></div></div>
      <div class="row wrap" style="gap:8px;margin-top:14px">${UI.manageBtn('insumos', 'Insumos (estoque inicial e mínimo)').replace('btn sm ghost', 'btn')}${UI.manageBtn('fornecedores', 'Fornecedores').replace('btn sm ghost', 'btn')}</div>`;
  }

  function painelFinanceiro() {
    const f = fin(); const NM = { dinheiro: 'Dinheiro', pix: 'Pix', debito: 'Débito', credito: 'Crédito', vr: 'Vale-refeição' };
    return `<h2>Financeiro</h2><p class="muted">Cadastre onde o dinheiro entra e sai (caixa e contas bancárias) e como você recebe. Nenhum valor é lançado automaticamente: o saldo inicial é opcional e você decide.</p>
      <div class="ob-sec">Contas</div>
      <div class="list" id="ob-contas">${f.contas.length ? f.contas.map((c, i) => `<div class="li"><span class="li-ic">${ic(c.tipo === 'banco' ? 'wallet' : 'cash')}</span><div class="li-main"><div class="li-t">${esc(c.nome)}</div><div class="li-s">${c.tipo === 'banco' ? esc([c.banco, c.agencia && 'ag. ' + c.agencia, c.conta && 'cc ' + c.conta].filter(Boolean).join(' · ') || 'Conta bancária') : 'Caixa'}${c.saldo !== '' && c.saldo != null ? ' · saldo inicial ' + fmt.brl(+c.saldo) : ''}</div></div><button class="btn sm ghost" data-ob="rmConta" data-i="${i}" aria-label="Remover ${esc(c.nome)}">${ic('x')}</button></div>`).join('') : '<div class="li"><div class="li-main"><div class="li-s">Nenhuma conta cadastrada ainda.</div></div></div>'}</div>
      <div class="ob-g" style="margin-top:10px">
        <div class="field s1"><label for="ob-ct-tipo">Tipo</label><select class="select input" id="ob-ct-tipo"><option value="caixa">Caixa</option><option value="banco">Banco</option></select></div>
        ${campo('ct-nome', 'Nome da conta', '', { cls: 's2', ph: 'Ex.: Caixa do salão' })}
        ${campo('ct-banco', 'Banco', '', { cls: 's1' })}
        ${campo('ct-ag', 'Agência', '', { cls: 's1', mode: 'numeric' })}
        ${campo('ct-cc', 'Conta', '', { cls: 's1' })}
        ${campo('ct-saldo', 'Saldo inicial (opcional)', '', { cls: 's2', mode: 'decimal', ph: 'Deixe vazio se não souber' })}
        <div class="field s2"><label>&nbsp;</label><button class="btn" data-ob="addConta" type="button">${ic('plus')} Adicionar conta</button></div>
      </div>
      <div class="ob-sec">Meios de pagamento aceitos</div>
      <div class="ob-g">${Object.keys(NM).map(k => `<div class="s2">${chave('mt:' + k, NM[k], f.metodos[k])}</div>`).join('')}</div>
      <div class="ob-sec">Categorias</div>
      <div class="ob-g"><div class="field s3"><label for="ob-crec">Receitas (separe por vírgula)</label><textarea class="input" id="ob-crec" rows="3">${esc(f.catReceita.join(', '))}</textarea></div>
        <div class="field s3"><label for="ob-cdesp">Despesas (separe por vírgula)</label><textarea class="input" id="ob-cdesp" rows="3">${esc(f.catDespesa.join(', '))}</textarea></div></div>
      <div class="row wrap" style="gap:8px;margin-top:12px">${UI.manageBtn('pagar', 'Contas a pagar').replace('btn sm ghost', 'btn')}<button class="btn ghost" data-go="financeiro">${ic('wallet')} Abrir financeiro</button></div>
      <div class="ob-msg inf" style="margin-top:10px">Para a conta bancária lançar entradas e saídas sozinha, ela precisa ser conectada em Financeiro → Integrações bancárias (exige autorização do banco).</div>`;
  }

  function painelOrder() {
    const L = loja();
    if (!L) return `<h2>RMS Order</h2><p class="muted">A Central de Delivery não está disponível nesta instalação.</p>`;
    const NM = { pix: 'Pix', credito: 'Crédito', debito: 'Débito', dinheiro: 'Dinheiro', vr: 'Vale-refeição' };
    return `<h2>RMS Order</h2><p class="muted">Pedidos online (entrega, retirada e mesa por QR Code). Configure o básico aqui. O resto, como zonas de entrega, cupons e fotos, fica na Central de Delivery.</p>
      <div class="ob-g">${[['entrega', 'Entrega'], ['retirada', 'Retirada'], ['mesa', 'Pedido na mesa (QR Code)']].map(([k, l]) => `<div class="s2">${chave('ro:' + k, l, L.entrega[k])}</div>`).join('')}
        <div class="field s2"><label for="ob-ro-prep">Tempo de preparo (min)</label><input class="input" id="ob-ro-prep" type="number" min="0" value="${+L.config.tempoPreparo || 0}"></div>
        <div class="field s2"><label for="ob-ro-min">Pedido mínimo (R$)</label><input class="input" id="ob-ro-min" type="number" min="0" step="0.01" value="${+L.entrega.pedidoMinimo || 0}"></div>
        <div class="field s2"><label for="ob-ro-taxa">Taxa de entrega padrão (R$)</label><input class="input" id="ob-ro-taxa" type="number" min="0" step="0.01" value="${+L.entrega.taxaPadrao || 0}"></div>
        <div class="field s6"><label for="ob-ro-desc">Mensagem exibida aos clientes</label><input class="input" id="ob-ro-desc" value="${esc(L.loja.descricao || '')}" placeholder="Ex.: Pizzas artesanais no forno a lenha"></div>
        <div class="field s3"><label for="ob-ro-pix">Chave Pix para pedidos online</label><input class="input" id="ob-ro-pix" value="${esc(L.pagamentos.pix.chave || '')}"></div></div>
      <div class="ob-sec">Pagamento na entrega</div>
      <div class="ob-g">${Object.keys(NM).map(k => `<div class="s2">${chave('rp:' + k, NM[k], L.pagamentos.metodos[k])}</div>`).join('')}</div>
      <div class="row wrap" style="gap:8px;margin-top:12px"><button class="btn ghost" data-go="delivery">${ic('bike')} Abrir Central de Delivery</button></div>
      <p class="muted" style="font-size:12.5px;margin-top:10px">Os horários seguem a etapa Funcionamento.</p>`;
  }

  function painelPersonalizacao() {
    const e = emp();
    return `<h2>Personalização</h2><p class="muted">Como a sua empresa aparece no sistema, nos recibos e na loja online.</p>
      <div class="ob-g"><div class="field s2"><label>Logo</label><div class="row" style="gap:12px"><div class="ob-logo">${e.logo ? `<img src="${esc(e.logo)}" alt="Logo atual">` : ic('sparkles')}</div>
        <div><input type="file" id="ob-logo" accept="image/png,image/jpeg,image/webp,image/svg+xml" style="max-width:200px"><div class="ob-msg inf">PNG, JPG ou WEBP. Reduzimos para 256 px.</div>${e.logo ? '<button class="btn sm ghost" data-ob="rmLogo" type="button">Remover logo</button>' : ''}</div></div></div>
        ${campo('exib', 'Nome exibido no sistema', CONFIG.restaurant, { cls: 's2', req: true })}
        ${campo('unid', 'Unidade', CONFIG.unit, { cls: 's2' })}
        ${campo('rodape', 'Mensagem no recibo', CONFIG.rodapeRecibo || '', { cls: 's6', ph: 'Ex.: Obrigado pela preferência!' })}</div>`;
  }

  function telaFinal() {
    const e = emp(), p = progresso(), f = fin();
    const linhas = [
      ['Empresa', e.fantasia || e.razao || '—', e.cnpj ? CNPJ.mascara(e.cnpj) : 'sem CNPJ'], ['Usuários', qtdTxt(USERS.filter(u => u.active !== false).length, 'usuário ativo', 'usuários ativos'), ''],
      ['Produtos', qtdTxt(PRODUCTS.length, 'produto', 'produtos'), qtdTxt(CATEGORIES.length, 'categoria', 'categorias')], ['Estoque', qtdTxt(INVENTORY.length, 'insumo', 'insumos'), CONFIG.estoqueCfg && CONFIG.estoqueCfg.controlar ? 'controle ativo' : 'sem controle'],
      ['Financeiro', qtdTxt(f.contas.length, 'conta', 'contas'), Object.keys(f.metodos).filter(k => f.metodos[k]).join(', ')],
    ];
    const tudo = p.feitas === p.total;
    return `<div class="glass ob-hero">
      <div class="eyebrow">${ic(tudo ? 'check' : 'clock')} ${p.feitas} de ${p.total} etapas concluídas</div>
      <h1>${tudo ? 'Configuração inicial concluída!' : 'Quase lá'}</h1>
      <p>${tudo ? 'Seu RMS está pronto para começar a operar.' : 'Você já pode usar o sistema. As etapas pendentes não bloqueiam os módulos que não dependem delas.'}</p>
      <div class="ob-sum" style="margin:16px 0">${linhas.map(([a, b, c]) => `<div class="glass card"><div class="li-s">${a}</div><b>${esc(b)}</b>${c ? `<div class="li-s">${esc(c)}</div>` : ''}</div>`).join('')}</div>
      ${p.pend.length ? `<div class="ob-sec">Pendentes</div><div class="row wrap" style="gap:8px;margin-bottom:16px">${p.pend.map(x => `<button class="btn sm" data-ob="ir" data-id="${x.id}">${ic(x.i)} ${x.n} · ${ROT[status(x.id)][0]}</button>`).join('')}</div>` : ''}
      <button class="btn primary" data-ob="concluir">${ic('home')} Acessar o painel</button></div>`;
  }

  const PAINEIS = { empresa: painelEmpresa, usuarios: painelUsuarios, funcionamento: painelFuncionamento, produtos: painelProdutos, estoque: painelEstoque, financeiro: painelFinanceiro, rmsorder: painelOrder, personalizacao: painelPersonalizacao };

  App.register({
    id: 'onboarding', title: 'Configuração inicial', icon: 'sliders', desc: 'Configure a empresa passo a passo',
    render() {
      const p = progresso();
      if (!V.etapa) return telaBoasVindas();
      const passos = `<div class="glass ob-steps" role="navigation" aria-label="Etapas"><div class="row between"><b style="font-size:13px">Configuração</b><span class="muted" style="font-size:12px">${p.feitas}/${p.total}</span></div>
        <div class="ob-prog" role="progressbar" aria-valuemin="0" aria-valuemax="${p.total}" aria-valuenow="${p.feitas}" aria-label="Progresso"><i style="width:${p.feitas / p.total * 100}%"></i></div>
        ${ETAPAS.map((x, i) => { const s = status(x.id); return `<button class="ob-st ${V.etapa === x.id ? 'on' : ''}" data-ob="ir" data-id="${x.id}" data-s="${s}" ${V.etapa === x.id ? 'aria-current="step"' : ''}><span class="ob-n">${s === 'concluida' ? ic('check') : i + 1}</span><span><b>${x.n}</b><small>${ROT[s][0]}</small></span></button>`; }).join('')}
        <button class="ob-st ${V.etapa === 'fim' ? 'on' : ''}" data-ob="ir" data-id="fim"><span class="ob-n">${ETAPAS.length + 1}</span><span><b>Finalização</b><small>Resumo e pendências</small></span></button>
        <div class="muted" style="font-size:11.5px;margin-top:10px">${Nuvem.estado === 'nuvem' ? 'Progresso salvo na nuvem e neste aparelho.' : 'Progresso salvo neste aparelho' + (window.Sync && Sync.on ? ' e no servidor da casa.' : '.')}</div></div>`;
      if (V.etapa === 'fim') return `<div class="ob-wrap">${passos}<div>${telaFinal()}</div></div>`;
      const idx = ETAPAS.findIndex(x => x.id === V.etapa), x = ETAPAS[idx], s = status(x.id);
      return `<div class="ob-wrap">${passos}<div class="glass ob-panel" data-etapa="${x.id}">
        <div class="row between" style="margin-bottom:6px"><span class="muted" style="font-size:12px">Etapa ${idx + 1} de ${ETAPAS.length}</span>${tagS(s)}</div>
        ${PAINEIS[x.id]()}
        <div class="ob-foot"><div class="row" style="gap:8px">${idx > 0 ? `<button class="btn ghost" data-ob="ir" data-id="${ETAPAS[idx - 1].id}">${ic('chevL')} Voltar</button>` : ''}<button class="btn ghost" data-ob="depois">Deixar para depois</button></div>
          <button class="btn primary" data-ob="salvarEtapa">${ic('check')} Salvar e continuar</button></div></div></div>`;
    },
    mount(el) { montar(el); },
  });
  if (App.ACCESS && Array.isArray(App.ACCESS.gerente) && !App.ACCESS.gerente.includes('onboarding')) App.ACCESS.gerente.push('onboarding');

  /* coleta os campos do painel aberto para o CONFIG (sem validar) */
  function coletar(el) {
    const id = V.etapa, $v = s => { const n = el.querySelector(s); return n ? n.value.trim() : undefined; };
    if (id === 'empresa') {
      const e = emp();
      el.querySelectorAll('[data-k]').forEach(i => { let v = i.value.trim(); if (['cnpj', 'cep', 'telefone'].includes(i.dataset.k)) v = v.replace(/\D/g, ''); if (i.dataset.k === 'uf') v = v.toUpperCase(); e[i.dataset.k] = v; });
      if (e.fantasia) CONFIG.restaurant = CONFIG.restaurant || e.fantasia;
      CONFIG.razao = e.razao; CONFIG.telefone = telFmt(e.telefone);
      CONFIG.endereco = [e.logradouro && `${e.logradouro}${e.numero ? ', ' + e.numero : ''}`, e.complemento, e.bairro, e.cidade && `${e.cidade}${e.uf ? ' - ' + e.uf : ''}`, e.cep && cepFmt(e.cep)].filter(Boolean).join(' - ');
    }
    if (id === 'funcionamento') {
      const L = loja();
      if (L) el.querySelectorAll('[data-h]').forEach(i => { const [d, k] = i.dataset.h.split(':'); L.horarios.dias[+d][k] = i.value; });
      const t = $v('#ob-taxa'); if (t !== undefined && t !== '') CONFIG.serviceFee = Math.max(0, Math.min(20, +t)) / 100;
    }
    if (id === 'estoque') { const u = $v('#ob-uni'); if (u !== undefined) CONFIG.estoqueCfg.unidades = u.split(',').map(s => s.trim()).filter(Boolean); }
    if (id === 'financeiro') { const f = fin(); const a = $v('#ob-crec'), b = $v('#ob-cdesp'); if (a !== undefined) f.catReceita = a.split(',').map(s => s.trim()).filter(Boolean); if (b !== undefined) f.catDespesa = b.split(',').map(s => s.trim()).filter(Boolean); }
    if (id === 'rmsorder') { const L = loja(); if (L) { const n = (s, d) => { const v = $v(s); return v === undefined || v === '' ? d : Math.max(0, +v); }; L.config.tempoPreparo = n('#ob-ro-prep', L.config.tempoPreparo); L.entrega.pedidoMinimo = n('#ob-ro-min', L.entrega.pedidoMinimo); L.entrega.taxaPadrao = n('#ob-ro-taxa', L.entrega.taxaPadrao); L.loja.descricao = $v('#ob-ro-desc') || ''; L.pagamentos.pix.chave = $v('#ob-ro-pix') || ''; } }
    if (id === 'personalizacao') { const n = $v('#ob-exib'); if (n) { CONFIG.restaurant = n; } const u = $v('#ob-unid'); if (u) CONFIG.unit = u; CONFIG.rodapeRecibo = $v('#ob-rodape') || ''; }
  }

  function validarEtapa(el) {
    const id = V.etapa, erros = [];
    if (id === 'empresa') {
      const e = emp();
      if (e.cnpj && !CNPJ.valido(e.cnpj)) erros.push('CNPJ inválido. Confira os números.');
      if (!e.cnpj) erros.push('Informe o CNPJ.');
      if (!(e.razao || '').trim()) erros.push('Informe a razão social.');
      if (!(e.cidade || '').trim() || !/^[A-Z]{2}$/.test(e.uf || '')) erros.push('Informe cidade e UF (2 letras).');
      if (String(e.telefone || '').length < 10 && !/.+@.+\..+/.test(e.email || '')) erros.push('Informe um telefone com DDD ou um e-mail.');
      if (e.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.email)) erros.push('E-mail inválido.');
      if (e.cep && e.cep.length !== 8) erros.push('CEP deve ter 8 dígitos.');
    }
    if (id === 'funcionamento') { const L = loja(); if (L) { if (!L.horarios.dias.some(d => d.aberto)) erros.push('Marque ao menos um dia de funcionamento.'); L.horarios.dias.forEach((d, i) => { if (d.aberto && (!d.ini || !d.fim)) erros.push(`Preencha início e fim de ${['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'][i]}.`); }); } }
    if (id === 'personalizacao' && !(CONFIG.restaurant || '').trim()) erros.push('Informe o nome exibido.');
    return erros;
  }

  function irPara(id) { V.etapa = id; if (id && id !== 'fim') { ob().tocadas[id] = true; } ob().ultima = id; Store.save(); App.render('onboarding'); const p = document.querySelector('.ob-panel, .ob-hero'); if (p) { const h = p.querySelector('h2, h1'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } } }

  async function buscarCnpj(el, auto) {
    const inp = el.querySelector('#ob-cnpj'), msg = el.querySelector('#ob-cnpj-msg'); if (!inp) return;
    const c = CNPJ.limpar(inp.value);
    if (c.length < 14) { if (!auto) { msg.className = 'ob-msg err'; msg.textContent = 'O CNPJ tem 14 dígitos.'; } return; }
    if (!CNPJ.valido(c)) { msg.className = 'ob-msg err'; msg.textContent = 'CNPJ inválido. Confira os números.'; return; }
    if (buscarCnpj.ultimo === c && auto) return; buscarCnpj.ultimo = c;
    msg.className = 'ob-msg inf'; msg.innerHTML = '<span class="ob-spin" aria-hidden="true"></span>Consultando dados do CNPJ…';
    const r = await CNPJ.consultar(c);
    if (CNPJ.limpar(inp.value) !== c) return;   // o usuário mudou o número enquanto consultava
    if (r.dados) {
      const d = r.dados, e = emp();
      coletar(el);   // preserva o que já foi digitado
      const outroEndereco = d.logradouro && String(d.logradouro).toUpperCase() !== String(e.logradouro || '').toUpperCase();
      if (outroEndereco) { e.numero = ''; e.complemento = ''; }   // número de outro endereço não vale para este
      Object.keys(d).forEach(k => { if (d[k] !== '' && d[k] != null) e[k] = d[k]; else if (k === 'numero' || k === 'complemento') { if (!e[k]) e[k] = ''; } });
      e.cnpj = c; e.cnpjFonte = r.fonte; e.cnpjConsultadoEm = new Date().toISOString();
      ob().tocadas.empresa = true; Store.save();
      App.render('onboarding');
      const m2 = document.getElementById('ob-cnpj-msg'); if (m2) { m2.className = 'ob-msg ok'; m2.textContent = `Dados preenchidos (fonte: ${r.fonte}). Revise, complete o número se faltar e salve.`; }
      return;
    }
    msg.className = 'ob-msg err';
    msg.textContent = r.erro === 'nao_encontrado' ? 'CNPJ não encontrado na base da Receita. Confira o número ou preencha manualmente.'
      : r.erro === 'invalido' ? 'CNPJ inválido. Confira os números.'
      : r.erro === 'limite' ? 'Muitas consultas seguidas. Aguarde um minuto ou preencha manualmente.'
      : 'Não foi possível consultar os dados deste CNPJ no momento. Você poderá preencher as informações manualmente.';
    buscarCnpj.ultimo = '';
  }

  function lerLogo(file) {
    return new Promise((res, rej) => {
      if (!file || !/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type) || file.size > 5 * 1024 * 1024) return rej(new Error('Use PNG, JPG, WEBP ou SVG de até 5 MB.'));
      const fr = new FileReader(); fr.onerror = () => rej(new Error('Não foi possível ler o arquivo.'));
      fr.onload = () => { const img = new Image(); img.onerror = () => rej(new Error('Imagem inválida.')); img.onload = () => { const s = Math.min(1, 256 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/png')); }; img.src = fr.result; };
      fr.readAsDataURL(file);
    });
  }

  function montar(el) {
    el.onclick = async ev => {
      const t = ev.target.closest('[data-ob],[data-tg],[data-dia]'); if (!t) return;
      if (t.dataset.tg) {
        const on = !t.classList.contains('on'); t.classList.toggle('on', on); t.setAttribute('aria-checked', String(on));
        const [g, k] = t.dataset.tg.split(':'), L = loja();
        if (g === 'op') op()[k] = on; if (g === 'es') { op(); CONFIG.estoqueCfg[k] = on; } if (g === 'mt') fin().metodos[k] = on;
        if (g === 'ro' && L) L.entrega[k] = on; if (g === 'rp' && L) L.pagamentos.metodos[k] = on;
        ob().tocadas[V.etapa] = true; Store.save(); return;
      }
      if (t.dataset.dia) { const L = loja(); if (!L) return; const d = L.horarios.dias[+t.dataset.dia]; d.aberto = !d.aberto; t.classList.toggle('on', d.aberto); t.setAttribute('aria-checked', String(d.aberto)); ob().tocadas.funcionamento = true; Store.save(); return; }
      const a = t.dataset.ob;
      if (a === 'continuar') { const o = ob(); const prox = ETAPAS.find(x => status(x.id) !== 'concluida' && !o.dispensadas[x.id]) || ETAPAS.find(x => status(x.id) !== 'concluida'); return irPara(o.ultima && o.ultima !== 'fim' && status(o.ultima) !== 'concluida' ? o.ultima : prox ? prox.id : 'fim'); }
      if (a === 'ir') { if (V.etapa && V.etapa !== 'fim') { coletar(el); salvar(); } return irPara(t.dataset.id); }
      if (a === 'buscarCnpj') return buscarCnpj(el, false);
      if (a === 'depois') { coletar(el); ob().dispensadas[V.etapa] = true; salvar(); App.toast('Etapa deixada para depois', 'Fica como pendente. Você pode voltar quando quiser.', 'info', 'clock'); const i = ETAPAS.findIndex(x => x.id === V.etapa); return irPara(ETAPAS[i + 1] ? ETAPAS[i + 1].id : 'fim'); }
      if (a === 'salvarEtapa') {
        coletar(el); const erros = validarEtapa(el);
        const box = el.querySelector('#ob-val');
        if (erros.length && V.etapa === 'empresa') { salvar(); if (box) { box.innerHTML = erros.map(esc).join('<br>'); } App.toast('Salvo, mas faltam dados', erros[0], 'warn', 'alert'); return; }
        if (erros.length) { salvar(); App.toast('Confira os dados', erros[0], 'warn', 'alert'); return; }
        if (['usuarios', 'funcionamento', 'estoque', 'rmsorder', 'personalizacao'].includes(V.etapa)) ob().confirmadas[V.etapa] = true;
        if (criterio(V.etapa)) delete ob().dispensadas[V.etapa];
        salvar();
        const s = status(V.etapa);
        App.toast(s === 'concluida' ? 'Etapa concluída' : 'Etapa salva', s === 'concluida' ? ETAPAS.find(x => x.id === V.etapa).n : 'Ainda faltam itens para concluir esta etapa.', s === 'concluida' ? 'pos' : 'info', s === 'concluida' ? 'check' : 'clock');
        if (V.etapa === 'personalizacao' || V.etapa === 'empresa') App.applyBrand && App.applyBrand();
        aplicarLogo();
        const i = ETAPAS.findIndex(x => x.id === V.etapa); return irPara(ETAPAS[i + 1] ? ETAPAS[i + 1].id : 'fim');
      }
      if (a === 'addConta') {
        const g = s => (el.querySelector(s) || {}).value || '';
        const nome = g('#ob-ct-nome').trim(), tipo = g('#ob-ct-tipo'), saldoTxt = g('#ob-ct-saldo').trim().replace(/\./g, '').replace(',', '.');
        if (!nome) return App.toast('Dê um nome para a conta', 'Ex.: Caixa do salão, Conta Itaú', 'warn', 'alert');
        if (saldoTxt && !isFinite(+saldoTxt)) return App.toast('Saldo inválido', 'Use apenas números, ex.: 1500,00', 'warn', 'alert');
        coletar(el);
        fin().contas.push({ id: 'ct' + Date.now().toString(36), tipo, nome, banco: tipo === 'banco' ? g('#ob-ct-banco').trim() : '', agencia: tipo === 'banco' ? g('#ob-ct-ag').trim() : '', conta: tipo === 'banco' ? g('#ob-ct-cc').trim() : '', saldo: saldoTxt === '' ? '' : Math.round(+saldoTxt * 100) / 100 });
        ob().tocadas.financeiro = true; salvar(); return App.render('onboarding');
      }
      if (a === 'rmConta') { coletar(el); fin().contas.splice(+t.dataset.i, 1); salvar(); return App.render('onboarding'); }
      if (a === 'rmLogo') { coletar(el); emp().logo = ''; salvar(); aplicarLogo(); return App.render('onboarding'); }
      if (a === 'concluir') { const o = ob(); if (progresso().feitas === ETAPAS.length && !o.concluidoEm) o.concluidoEm = new Date().toISOString(); o.visto = true; salvar(); V.etapa = null; return App.go('hoje'); }
    };
    const c = el.querySelector('#ob-cnpj');
    if (c) {
      let tm = 0;
      c.oninput = () => { const pos = c.value.length; c.value = CNPJ.mascara(c.value); clearTimeout(tm); if (CNPJ.limpar(c.value).length === 14) tm = setTimeout(() => buscarCnpj(el, true), 600); else { const m = el.querySelector('#ob-cnpj-msg'); if (m) { m.className = 'ob-msg inf'; m.textContent = ''; } } void pos; };
      c.onblur = () => { clearTimeout(tm); if (CNPJ.limpar(c.value).length === 14) buscarCnpj(el, true); };
    }
    const cep = el.querySelector('#ob-cep'); if (cep) cep.oninput = () => { cep.value = cepFmt(cep.value.replace(/\D/g, '').slice(0, 8)); };
    const tel = el.querySelector('#ob-telefone'); if (tel) tel.onblur = () => { tel.value = telFmt(tel.value); };
    const uf = el.querySelector('#ob-uf'); if (uf) uf.oninput = () => { uf.value = uf.value.replace(/[^a-z]/gi, '').toUpperCase().slice(0, 2); };
    const tipo = el.querySelector('#ob-ct-tipo'); if (tipo) { const f = () => ['#ob-ct-banco', '#ob-ct-ag', '#ob-ct-cc'].forEach(s => { const n = el.querySelector(s); if (n) n.closest('.field').style.display = tipo.value === 'banco' ? '' : 'none'; }); tipo.onchange = f; f(); }
    const lg = el.querySelector('#ob-logo'); if (lg) lg.onchange = async () => { try { coletar(el); emp().logo = await lerLogo(lg.files[0]); salvar(); aplicarLogo(); App.render('onboarding'); } catch (e) { App.toast('Logo não carregada', e.message, 'warn', 'alert'); } };
    el.oninput = ev => { if (ev.target.closest('.ob-panel') && V.etapa) { ob().tocadas[V.etapa] = true; } };
  }

  function aplicarLogo() {
    const e = CONFIG.empresa || {}; let s = document.getElementById('ob-logo-css');
    if (!e.logo || !/^data:image\/png;base64,/.test(e.logo)) { if (s) s.remove(); return; }
    if (!s) { s = document.createElement('style'); s.id = 'ob-logo-css'; document.head.appendChild(s); }
    s.textContent = `.brand-mark{background:center/72% no-repeat url("${e.logo}"),var(--glass-2)!important}.brand-mark i,.brand-mark::after{display:none!important}`;
  }

  /* ---------------- Painel de primeiro uso (sem dados operacionais) ---------------- */
  function semDados() {
    const vendas = (typeof ORDERS !== 'undefined' && ORDERS.length) || (typeof DELIVERY !== 'undefined' && DELIVERY.length) || (+TODAY.revenue > 0) || (CASH && Array.isArray(CASH.moves) && CASH.moves.length);
    return !vendas;
  }
  function painelPrimeiroUso() {
    const p = progresso(), d = p.total - p.feitas;
    const cards = [
      ['receipt', 'info', 'Você ainda não possui vendas registradas.', 'Abra o caixa e lance o primeiro pedido no PDV.', PRODUCTS.length ? `<button class="btn sm primary" data-go="pdv">${ic('receipt')} Novo pedido</button>` : `<span class="muted" style="font-size:12px">Cadastre produtos para vender.</span>`],
      ['utensils', 'violet', PRODUCTS.length ? `${qtdTxt(PRODUCTS.length, 'produto cadastrado', 'produtos cadastrados')}.` : 'Cadastre seus primeiros produtos.', 'Categorias, preço, custo e praça de preparo.', `${UI.manageBtn('produtos', PRODUCTS.length ? 'Gerenciar produtos' : 'Cadastrar produtos').replace('btn sm ghost', 'btn sm')}`],
      ['box', 'warn', INVENTORY.length ? `${qtdTxt(INVENTORY.length, 'insumo cadastrado', 'insumos cadastrados')}, sem movimentações.` : 'Seu estoque ainda não possui movimentações.', 'Cadastre insumos com estoque inicial e mínimo.', UI.manageBtn('insumos', 'Cadastrar insumos').replace('btn sm ghost', 'btn sm')],
      ['wallet', 'pos', 'Nenhuma movimentação financeira registrada.', 'Configure contas e meios de pagamento.', App.can('financeiro') ? `<button class="btn sm" data-go="financeiro">${ic('wallet')} Abrir financeiro</button>` : ''],
      ['bike', 'info', 'Sua empresa ainda não possui pedidos.', 'Pedidos de delivery, retirada e mesa aparecem aqui.', App.can('delivery') ? `<button class="btn sm" data-go="delivery">${ic('bike')} Central de Delivery</button>` : ''],
      ['heart', 'neg', CUSTOMERS.length ? `${qtdTxt(CUSTOMERS.length, 'cliente', 'clientes')} na base.` : 'Nenhum cliente cadastrado ainda.', 'Os clientes entram sozinhos a cada pedido, ou você cadastra.', UI.manageBtn('clientes', 'Cadastrar cliente').replace('btn sm ghost', 'btn sm')],
    ];
    return `${UI.head({ eyebrow: `${ic('calendar')} ${UI.today()} · ${esc(CONFIG.restaurant)}`, title: `${UI.greet()}, <em>${esc(App.user().name.split(' ')[0])}</em>.`, sub: 'Sua empresa está começando agora. Os números aparecem aqui conforme você usa o sistema.' })}
      <div class="grid">
        ${App.can('onboarding') ? `<div class="c-12 glass card"><div class="row between wrap" style="gap:14px"><div style="flex:1;min-width:240px"><div class="card-h" style="margin:0"><h3>${ic('sliders')} Configuração inicial <span class="sub">${p.feitas} de ${p.total} etapas</span></h3></div>
          <div class="ob-prog" role="progressbar" aria-valuemin="0" aria-valuemax="${p.total}" aria-valuenow="${p.feitas}" aria-label="Progresso da configuração"><i style="width:${p.feitas / p.total * 100}%"></i></div>
          <div class="row wrap" style="gap:6px">${ETAPAS.map(x => { const s = status(x.id); return `<span class="tag ${ROT[s][1]}" title="${ROT[s][0]}">${s === 'concluida' ? ic('check') : ''}${x.n}</span>`; }).join('')}</div></div>
          <button class="btn primary" data-go="onboarding">${ic('chevR')} ${d ? (p.feitas ? 'Continuar configuração' : 'Começar configuração') : 'Rever configuração'}</button></div></div>` : ''}
        ${cards.map(([i, k, t, s, b]) => `<div class="c-4 glass ob-empty"><span class="li-ic ${k}">${ic(i)}</span><b>${t}</b><p>${s}</p>${b}</div>`).join('')}
      </div>`;
  }

  // envolve o Início: sem dados operacionais numa empresa nova, mostra o painel de 1º uso
  const H = App.views.hoje;
  if (H) { const r0 = H.render; H.render = function () { if (ativa() && semDados()) { try { return painelPrimeiroUso(); } catch (e) { console.error('1º uso', e); } } return r0.apply(this, arguments); }; }

  // primeira entrada do dono numa empresa nova: abre as boas-vindas uma vez
  window.LunorOnboarding = {
    ETAPAS, status, progresso, criterio, CNPJ, ativa, semDados, aplicarLogo,
    iniciar() {
      if (!ativa()) return;
      emp(); fin(); op(); registrarStatus(); aplicarLogo(); Nuvem.carregar().finally(() => Nuvem.agendar());
      const o = ob();
      if (!o.visto && !o.concluidoEm && App.can('onboarding') && (App.current === 'hoje' || !App.current)) { o.visto = true; Store.save(); App.go('onboarding'); }
    },
  };
})();

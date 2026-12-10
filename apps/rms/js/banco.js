/* =========================================================================
   Integrações bancárias (Pluggy) — tela de gestão dentro do módulo Financeiro.
   - Camada visual apenas: todo segredo e toda chamada ao Pluggy ficam na
     Edge Function "pluggy" do Supabase. Aqui só autenticamos o usuário e
     exibimos/solicitamos. Nada de Client Secret no navegador.
   - Online por natureza: supabase-js e o widget do Pluggy são carregados sob
     demanda; se não houver internet, a tela avisa e o resto do RMS segue igual.
   ========================================================================= */
(function () {
  const SUPABASE_URL = 'https://cucwzueinzfgaybzsccr.supabase.co';
  const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN1Y3d6dWVpbnpmZ2F5YnpzY2NyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ2NDI2NzMsImV4cCI6MjExMDIxODY3M30.KMVxTNIeIeJFvHwRnYCoPraeK2NHq8Aox-J0qKqasA8';
  const SUPABASE_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js';
  const PLUGGY_WIDGET = 'https://cdn.pluggy.ai/pluggy-connect/v2.9.0/pluggy-connect.js';

  const B = {
    sb: null, session: null, email: null, empresaId: null, provedorOk: null,
    conexoes: [], contas: [], transacoes: [], logs: [], carregando: false, erro: null, aba: 'contas',
  };

  const scriptCache = {};
  function carregarScript(src) {
    if (scriptCache[src]) return scriptCache[src];
    scriptCache[src] = new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = src; s.async = true;
      s.onload = res; s.onerror = () => rej(new Error('falha ao carregar ' + src));
      document.head.appendChild(s);
    });
    return scriptCache[src];
  }

  async function cliente() {
    if (B.sb) return B.sb;
    await carregarScript(SUPABASE_JS);
    const lib = window.supabase;
    if (!lib || !lib.createClient) throw new Error('biblioteca do Supabase não carregou (sem internet?)');
    B.sb = lib.createClient(SUPABASE_URL, SUPABASE_ANON, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'lunor-banco-auth' },
    });
    const { data } = await B.sb.auth.getSession();
    B.session = data.session || null;
    B.email = B.session && B.session.user ? B.session.user.email : null;
    B.sb.auth.onAuthStateChange((_e, sess) => { B.session = sess; B.email = sess && sess.user ? sess.user.email : null; if (App.current === 'banco') App.rerender(); });
    return B.sb;
  }

  async function chamar(action, extra) {
    const sb = await cliente();
    if (!B.session) throw new Error('entre com sua conta para continuar');
    const { data, error } = await sb.functions.invoke('pluggy', { body: Object.assign({ action }, extra || {}) });
    if (error) {
      // tenta extrair a mensagem do corpo (a função devolve {erro, codigo})
      let msg = error.message || 'falha na comunicação';
      try { const c = await error.context.json(); if (c && c.erro) msg = c.erro; } catch (e) { }
      const err = new Error(msg); err.detalhe = data; throw err;
    }
    return data;
  }

  async function carregarDados() {
    const sb = await cliente();
    if (!B.session) return;
    B.carregando = true; B.erro = null;
    try {
      const st = await chamar('status');
      B.empresaId = st.empresa_id; B.provedorOk = !!st.provedor_configurado;
      const [cx, ct, tx, lg] = await Promise.all([
        sb.from('banco_conexoes').select('*').order('criado_em', { ascending: false }),
        sb.from('banco_contas').select('*').order('atualizado_em', { ascending: false }),
        sb.from('banco_transacoes').select('*').order('data', { ascending: false }).limit(50),
        sb.from('banco_sync_log').select('*').order('inicio', { ascending: false }).limit(20),
      ]);
      B.conexoes = (cx && cx.data) || [];
      B.contas = (ct && ct.data) || [];
      B.transacoes = (tx && tx.data) || [];
      B.logs = (lg && lg.data) || [];
    } catch (e) { B.erro = e.message; }
    B.carregando = false;
    if (App.current === 'banco') App.rerender();
  }

  /* ---------- Autenticação (mesma conta do Lunor Launcher) ---------- */
  async function entrarGoogle() {
    try {
      const sb = await cliente();
      await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
    } catch (e) { App.toast('Não foi possível entrar', e.message, 'warn', 'alert'); }
  }
  async function entrarEmail(email, senha) {
    try {
      const sb = await cliente();
      const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password: senha });
      if (error) throw new Error(error.message);
      App.toast('Conectado', email, 'pos', 'check'); carregarDados();
    } catch (e) { App.toast('Falha ao entrar', e.message, 'warn', 'alert'); }
  }
  async function sair() {
    try { const sb = await cliente(); await sb.auth.signOut(); B.session = null; B.email = null; B.conexoes = []; B.contas = []; B.transacoes = []; B.logs = []; App.rerender(); } catch (e) { }
  }

  /* ---------- Conectar banco (widget oficial do Pluggy) ---------- */
  async function conectarBanco() {
    try {
      App.toast('Preparando conexão segura…', 'Pluggy', 'info', 'bank');
      const r = await chamar('connect-token');
      if (!r || !r.connectToken) throw new Error('não foi possível obter o token de conexão');
      await carregarScript(PLUGGY_WIDGET);
      if (!window.PluggyConnect) throw new Error('widget do Pluggy não carregou');
      const connect = new window.PluggyConnect({
        connectToken: r.connectToken,
        includeSandbox: true,
        onSuccess: async (itemData) => {
          const itemId = itemData && (itemData.item ? itemData.item.id : itemData.id);
          App.toast('Banco autorizado', 'Importando contas e transações…', 'pos', 'check');
          try { const reg = await chamar('register-item', { itemId }); App.toast('Importação concluída', `${reg.contas} conta(s) · ${reg.novas} transação(ões)`, 'pos', 'download'); carregarDados(); }
          catch (e) { App.toast('Erro ao importar', e.message, 'warn', 'alert'); carregarDados(); }
        },
        onError: (err) => { App.toast('Conexão não concluída', (err && err.message) || 'tente novamente', 'warn', 'alert'); },
      });
      connect.init();
    } catch (e) { App.toast('Não foi possível conectar', e.message, 'warn', 'alert'); }
  }

  async function sincronizar(conexaoId) {
    try { App.toast('Sincronizando…', '', 'info', 'refresh'); const r = await chamar('sync', conexaoId ? { conexao_id: conexaoId } : {}); App.toast('Sincronizado', `${r.novas || 0} nova(s) transação(ões)`, 'pos', 'check'); carregarDados(); }
    catch (e) { App.toast('Falha na sincronização', e.message, 'warn', 'alert'); }
  }
  function desconectar(conexaoId, nome) {
    App.confirm({
      title: 'Desconectar banco', kind: 'neg', ok: 'Desconectar',
      text: `Isso encerra a autorização de “${esc(nome || 'banco')}” no Pluggy e para a sincronização. As transações já importadas permanecem no histórico.`,
      onOk: async () => { try { await chamar('disconnect', { conexao_id: conexaoId }); App.toast('Desconectado', nome || '', 'pos', 'check'); carregarDados(); } catch (e) { App.toast('Falha ao desconectar', e.message, 'warn', 'alert'); } },
    });
  }

  /* ---------- Rótulos de status ---------- */
  const STATUS = {
    conectado: ['pos', 'Conectado'], atualizando: ['info', 'Atualizando'], login_required: ['warn', 'Reautenticar'],
    erro: ['neg', 'Erro'], desconectado: ['', 'Desconectado'], criando: ['info', 'Criando'],
  };
  function tagStatus(s) { const m = STATUS[s] || ['', s || '—']; return `<span class="tag ${m[0]}"><span class="dotc"></span>${m[1]}</span>`; }
  function quando(d) { if (!d) return '—'; const t = new Date(d); const dif = (Date.now() - t) / 60000; if (dif < 1) return 'agora'; if (dif < 60) return `há ${Math.floor(dif)} min`; if (dif < 1440) return `há ${Math.floor(dif / 60)} h`; return t.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }); }

  /* ---------- Render ---------- */
  function painelEntrar() {
    const sugEmail = (window.__LUNOR_SSO__ && window.__LUNOR_SSO__.email) || B.email || '';
    return `<div class="glass card" style="max-width:460px;margin:24px auto;padding:24px">
      <div style="text-align:center;margin-bottom:16px">${ic('bank')}<h2 style="margin:8px 0 2px">Acesso às integrações bancárias</h2>
      <p class="dim" style="margin:0;font-size:13px">Entre com a mesma conta do Lunor Launcher. Seus dados financeiros ficam isolados por empresa.</p></div>
      <button class="btn primary" data-action="banco-google" style="width:100%;justify-content:center;margin-bottom:12px">${ic('user')} Entrar com Google</button>
      <div class="dim" style="text-align:center;font-size:12px;margin:8px 0">ou com e-mail e senha</div>
      <form id="bancoLogin">
        <input class="input" name="email" type="email" placeholder="e-mail" value="${esc(sugEmail)}" style="width:100%;margin-bottom:8px" autocomplete="username">
        <input class="input" name="senha" type="password" placeholder="senha" style="width:100%;margin-bottom:12px" autocomplete="current-password">
        <button class="btn" type="submit" style="width:100%;justify-content:center">Entrar</button>
      </form>
      <p class="dim" style="font-size:11px;margin:14px 0 0;text-align:center">Protegido por Supabase Auth. Não guardamos senhas bancárias nem credenciais no aparelho.</p>
    </div>`;
  }

  function faixaEtapas() {
    const bancosOk = B.conexoes.filter(c => c.pluggy_item_id && c.status !== 'desconectado').length;
    const dados = B.transacoes.length;
    const et = [
      ['Provedor configurado', B.provedorOk ? 'Pluggy ativo' : 'Pendente (credenciais)', B.provedorOk],
      ['Banco autorizado', bancosOk ? `${bancosOk} autorizado(s)` : 'Nenhum ainda', bancosOk > 0],
      ['Conta conectada', B.contas.length ? `${B.contas.length} conta(s)` : 'Nenhuma', B.contas.length > 0],
      ['Dados importados', dados ? `${dados}+ transação(ões)` : 'Nada ainda', dados > 0],
    ];
    return `<div class="banco-etapas">${et.map(([t, s, ok], i) => `<div class="banco-etapa ${ok ? 'ok' : ''}"><div class="be-n">${i + 1}</div><div><b>${t}</b><small>${esc(s)}</small></div>${ok ? ic('check') : ''}</div>`).join('<span class="be-sep"></span>')}</div>`;
  }

  function cardsResumo() {
    const saldo = B.contas.reduce((s, c) => s + (Number(c.saldo) || 0), 0);
    const entradas = B.transacoes.filter(t => Number(t.valor) > 0).reduce((s, t) => s + Number(t.valor), 0);
    const saidas = B.transacoes.filter(t => Number(t.valor) < 0).reduce((s, t) => s + Number(t.valor), 0);
    return `<div class="grid">
      <div class="c-3">${UI.kpi({ label: 'Saldo somado', value: fmt.k(saldo), icon: 'wallet', foot: `${B.contas.length} conta(s)` })}</div>
      <div class="c-3">${UI.kpi({ label: 'Entradas (recentes)', value: fmt.k(entradas), icon: 'up', foot: 'últimas transações' })}</div>
      <div class="c-3">${UI.kpi({ label: 'Saídas (recentes)', value: fmt.k(Math.abs(saidas)), icon: 'down', foot: 'últimas transações' })}</div>
      <div class="c-3">${UI.kpi({ label: 'Bancos conectados', value: String(B.conexoes.filter(c => c.status !== 'desconectado').length), icon: 'bank', foot: 'via Pluggy' })}</div>
    </div>`;
  }

  function listaConexoes() {
    if (!B.conexoes.length) return `<div class="glass card empty" style="padding:28px;text-align:center"><div class="serif" style="font-size:18px">Nenhum banco conectado</div><p class="dim">Clique em “Conectar banco” para autorizar o Itaú, o Bradesco ou outra instituição pelo fluxo oficial do Pluggy.</p></div>`;
    return `<div class="list">${B.conexoes.map(c => {
      const contas = B.contas.filter(x => x.conexao_id === c.id);
      return `<div class="glass card" style="padding:14px 16px;margin-bottom:10px">
        <div class="row between" style="align-items:flex-start">
          <div><div style="display:flex;align-items:center;gap:8px"><b style="font-size:15px">${esc(c.instituicao || 'Instituição')}</b> ${tagStatus(c.status)}</div>
          <small class="dim">Última sincronização: ${quando(c.ultima_sync)}${c.status_detalhe ? ` · <span style="color:var(--neg)">${esc(c.status_detalhe)}</span>` : ''}</small></div>
          <div style="display:flex;gap:6px">
            <button class="btn ghost sm" data-action="banco-sync" data-id="${c.id}">${ic('refresh')} Sincronizar</button>
            ${c.status !== 'desconectado' ? `<button class="btn ghost sm" data-action="banco-desc" data-id="${c.id}" data-nome="${esc(c.instituicao || '')}">${ic('x')} Desconectar</button>` : ''}
          </div>
        </div>
        ${contas.length ? `<table class="table no-cards" style="margin-top:10px"><thead><tr><th>Conta</th><th>Tipo</th><th style="text-align:right">Saldo</th></tr></thead><tbody>
          ${contas.map(a => `<tr><td>${esc(a.nome || a.numero || '—')}</td><td>${esc(a.tipo || '')}${a.subtipo ? ' · ' + esc(a.subtipo) : ''}</td><td style="text-align:right">${a.saldo != null ? fmt.brl(Number(a.saldo)) : '—'}</td></tr>`).join('')}
        </tbody></table>` : ''}
      </div>`;
    }).join('')}</div>`;
  }

  function listaTransacoes() {
    if (!B.transacoes.length) return `<p class="dim" style="padding:16px">Nenhuma transação importada ainda.</p>`;
    const nomeConta = id => { const c = B.contas.find(x => x.id === id); return c ? (c.nome || c.numero || '—') : '—'; };
    return `<table class="table"><thead><tr><th>Data</th><th>Descrição</th><th>Conta</th><th style="text-align:right">Valor</th></tr></thead><tbody>
      ${B.transacoes.map(t => `<tr><td>${t.data ? new Date(t.data + 'T00:00:00').toLocaleDateString('pt-BR') : '—'}</td><td>${esc(t.descricao || '')}</td><td>${esc(nomeConta(t.conta_id))}</td><td style="text-align:right;color:${Number(t.valor) < 0 ? 'var(--neg)' : 'var(--pos)'}">${fmt.brl(Number(t.valor))}</td></tr>`).join('')}
    </tbody></table>`;
  }

  function listaHistorico() {
    if (!B.logs.length) return `<p class="dim" style="padding:16px">Sem histórico de sincronização.</p>`;
    return `<table class="table"><thead><tr><th>Início</th><th>Status</th><th>Contas</th><th>Novas</th><th>Mensagem</th></tr></thead><tbody>
      ${B.logs.map(l => `<tr><td>${new Date(l.inicio).toLocaleString('pt-BR')}</td><td>${l.status === 'ok' ? '<span class="tag pos">ok</span>' : l.status === 'erro' ? '<span class="tag neg">erro</span>' : '<span class="tag info">rodando</span>'}</td><td>${l.contas || 0}</td><td>${l.transacoes_novas || 0}</td><td class="dim" style="max-width:280px">${esc(l.mensagem || '—')}</td></tr>`).join('')}
    </tbody></table>`;
  }

  App.register({
    id: 'banco', title: 'Integrações bancárias', icon: 'bank', desc: 'Conexão com bancos via Pluggy (Open Finance)',
    render() {
      if (!B.session) {
        // dispara o carregamento do cliente/sessão (assíncrono) e mostra login enquanto isso
        if (!B._init) { B._init = true; cliente().then(() => { if (B.session) carregarDados(); App.current === 'banco' && App.rerender(); }).catch(() => App.current === 'banco' && App.rerender()); }
        return UI.head({ eyebrow: 'Financeiro', title: 'Integrações bancárias', sub: 'Importe saldos e extratos dos seus bancos com segurança, pelo Pluggy.' }) + painelEntrar();
      }
      if (!B._carregou) { B._carregou = true; carregarDados(); }
      const head = UI.head({
        eyebrow: 'Financeiro · ' + (B.email || ''), title: 'Integrações bancárias',
        sub: 'Provedor Pluggy (Open Finance). Dados isolados por empresa.',
        actions: `<button class="btn ghost sm" data-action="banco-reload">${ic('refresh')} Atualizar</button>
          <button class="btn primary" data-action="banco-conectar">${ic('plus')} Conectar banco</button>
          <button class="btn ghost sm" data-action="banco-sair">Sair</button>`,
      });
      let avisos = '';
      if (B.provedorOk === false) avisos += `<div class="glass card" style="padding:12px 16px;margin-bottom:12px;border-left:3px solid var(--warn)"><b>${ic('alert')} Credenciais do Pluggy ainda não configuradas.</b><p class="dim" style="margin:4px 0 0;font-size:13px">Defina <code>PLUGGY_CLIENT_ID</code> e <code>PLUGGY_CLIENT_SECRET</code> nos Secrets das Edge Functions do Supabase. Enquanto isso, a conexão com bancos fica indisponível.</p></div>`;
      if (B.erro) avisos += `<div class="glass card" style="padding:12px 16px;margin-bottom:12px;border-left:3px solid var(--neg)"><b>${ic('alert')} ${esc(B.erro)}</b></div>`;
      const abas = UI.seg([['contas', 'Bancos e contas'], ['transacoes', 'Transações'], ['historico', 'Histórico']], B.aba, 'banco-aba');
      let corpo = '';
      if (B.aba === 'contas') corpo = listaConexoes();
      else if (B.aba === 'transacoes') corpo = listaTransacoes();
      else corpo = listaHistorico();
      return head + faixaEtapas() + avisos + cardsResumo() + `<div style="margin:14px 0 10px">${abas}</div>` + corpo;
    },
  });

  // navegação: adiciona ao grupo Gestão e libera para dono e financeiro
  const gestao = App.GROUPS.find(g => g[0] === 'Gestão'); if (gestao && !gestao[1].includes('banco')) gestao[1].splice(gestao[1].indexOf('notas') + 1, 0, 'banco');
  if (App.ACCESS.financeiro && !App.ACCESS.financeiro.includes('banco')) App.ACCESS.financeiro.push('banco');

  Object.assign(App.actions, {
    'banco-google': () => entrarGoogle(),
    'banco-sair': () => sair(),
    'banco-reload': () => carregarDados(),
    'banco-conectar': () => conectarBanco(),
    'banco-sync': (_el, id) => sincronizar(id),
    'banco-desc': (el, id) => desconectar(id, el && el.dataset.nome),
    'banco-aba': (_el, id) => { B.aba = id; App.rerender(); },
  });

  // submit do formulário de e-mail/senha
  document.addEventListener('submit', (e) => {
    if (e.target && e.target.id === 'bancoLogin') { e.preventDefault(); const f = e.target; entrarEmail(f.email.value, f.senha.value); }
  });

  // estilo da faixa de etapas (separação clara: provedor → banco → conta → dados)
  const estilo = document.createElement('style');
  estilo.textContent = `
    .banco-etapas { display:flex; align-items:stretch; gap:0; flex-wrap:wrap; margin:14px 0; }
    .banco-etapa { display:flex; align-items:center; gap:10px; padding:10px 14px; border-radius:12px; background:var(--glass-2); flex:1; min-width:180px; opacity:.7; }
    .banco-etapa.ok { opacity:1; background:color-mix(in oklab, var(--pos) 12%, var(--glass-2)); }
    .banco-etapa .be-n { width:24px; height:24px; border-radius:50%; display:grid; place-items:center; background:var(--glass-3); font-weight:700; font-size:12px; flex:none; }
    .banco-etapa.ok .be-n { background:var(--pos); color:#06270f; }
    .banco-etapa b { display:block; font-size:13px; } .banco-etapa small { color:var(--ink-3); font-size:11.5px; }
    .banco-etapa .ic { width:16px; height:16px; color:var(--pos); margin-left:auto; }
    .be-sep { width:14px; align-self:center; height:1px; background:var(--line); }
    @media (max-width:860px){ .be-sep{ display:none; } }
    .btn.sm { padding:5px 10px; font-size:12.5px; }
  `;
  document.head.appendChild(estilo);

  // ícones usados nesta tela (caso ainda não existam no conjunto)
  if (typeof ICONS !== 'undefined') {
    ICONS.bank = ICONS.bank || '<path d="M3 21h18M4 10h16M5 10V21M19 10V21M9 10V21M15 10V21M12 3 3 7h18Z"/>';
    ICONS.download = ICONS.download || '<path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>';
  }
})();

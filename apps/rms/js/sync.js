/* =========================================================================
   Sincronização entre aparelhos.
   Quando o app é aberto pelo servidor da casa (node server.js), cada
   alteração é enviada como diferença por registro e chega aos outros
   aparelhos em tempo real. Sem conexão, tudo continua funcionando e é
   enviado quando a rede volta. Aberto sem servidor, funciona só local.
   ========================================================================= */
const Sync = {
  on: false, connected: false, version: 0, last: null, devices: [], urls: [],
  client: (() => { try { let c = sessionStorage.getItem('lunor-client'); if (!c) { c = 'c' + Math.random().toString(36).slice(2, 10); sessionStorage.setItem('lunor-client', c); } return c; } catch (e) { return 'c' + Math.random().toString(36).slice(2, 10); } })(),
  key: '', es: null, pushing: false, again: false, lastSyncAt: null, waitingRender: false,

  hdr() { return { 'Content-Type': 'application/json', 'X-Key': this.key }; },
  snap() { return JSON.parse(JSON.stringify(Store.objs())); },
  status() {
    if (!this.on) return { cls: 'local', text: 'Modo local · só este aparelho' };
    if (!this.connected) return { cls: 'off', text: 'Sem conexão · alterações guardadas' };
    return { cls: 'on', text: `Sincronizado · ${this.devices.length} aparelho${this.devices.length === 1 ? '' : 's'} online` };
  },

  async start() {
    if (!location.protocol.startsWith('http')) return;
    const qk = new URLSearchParams(location.search).get('k');
    try { if (qk) localStorage.setItem('lunor-sync-key', qk); this.key = qk || localStorage.getItem('lunor-sync-key') || ''; } catch (e) { this.key = qk || ''; }
    if (qk) history.replaceState(null, '', location.pathname + location.hash);
    let info;
    try { const r = await fetch('/api/info', { headers: this.hdr(), cache: 'no-store' }); if (r.status === 403) { this.denied = true; App.toast('Aparelho não autorizado', 'Abra o link com a chave mostrada no computador do restaurante', 'warn', 'lock'); return; } if (!r.ok) return; info = await r.json(); } catch (e) { return; } // servidor estático: modo local
    if (info.key) { this.key = info.key; this.urls = info.urls || []; try { localStorage.setItem('lunor-sync-key', info.key); } catch (e) { } }
    this.on = true;
    await this.initial();
    this.listen();
    App.paintIsland();
  },

  async initial() {
    const r = await fetch('/api/state', { headers: this.hdr(), cache: 'no-store' }).then(r => r.json());
    // empresa recém-zerada: a base nova deste aparelho substitui a do servidor (os dados antigos não voltam)
    if (r.data && this.resetPendente) {
      const data = this.snap();
      const p = await fetch('/api/state', { method: 'PUT', headers: this.hdr(), body: JSON.stringify({ client: this.client, data, reset: true }) }).then(x => x.ok ? x.json() : null).catch(() => null);
      if (p && p.version != null) { this.version = p.version; this.last = data; try { localStorage.removeItem('lunor-reset-pendente:' + this.resetPendente); } catch (e) { } this.resetPendente = ''; this.lastSyncAt = new Date(); return; }
    }
    if (!r.data) {
      // servidor novo: este aparelho envia a base atual
      const data = this.snap();
      const p = await fetch('/api/state', { method: 'PUT', headers: this.hdr(), body: JSON.stringify({ client: this.client, data }) }).then(r => r.json());
      this.version = p.version; this.last = data;
      if (this.resetPendente) { try { localStorage.removeItem('lunor-reset-pendente:' + this.resetPendente); } catch (e) { } this.resetPendente = ''; }
    } else {
      Store.applyAll(r.data); this.version = r.version; this.last = this.snap();
      Store.saveLocal(); this.refresh(true);
    }
    this.lastSyncAt = new Date();
  },

  applyOps(ops, onLive = true, onLast = true) {
    const live = Store.objs();
    Object.keys(ops).forEach(k => {
      if (onLive && live[k] !== undefined) { const op = ops[k]; if (op.t === 'set') Store.fill(live[k], op.v); else SyncCore.apply(live[k], op); }
      if (onLast && this.last) this.last[k] = SyncCore.apply(this.last[k], ops[k]);
    });
  },

  async catchUp() {
    if (!this.last) return;
    const r = await fetch('/api/ops?since=' + this.version, { headers: this.hdr(), cache: 'no-store' }).then(r => r.json());
    const pending = SyncCore.diffAll(this.last, this.snap()); // o que este aparelho fez sem conexão
    if (r.reset) {
      const s = await fetch('/api/state', { headers: this.hdr(), cache: 'no-store' }).then(r => r.json());
      Store.applyAll(s.data); this.last = this.snap(); this.version = s.version;
    } else {
      r.entries.filter(e => e.client !== this.client).forEach(e => this.applyOps(e.ops));
      this.version = r.version;
    }
    this.applyOps(pending, true, false); // reaplica as alterações locais por cima
    this.refresh();
    await this.push();
  },

  async push() {
    if (!this.on || !this.last) return;
    if (this.pushing) { this.again = true; return; }
    const cur = this.snap();
    const ops = SyncCore.diffAll(this.last, cur);
    if (!Object.keys(ops).length) return;
    this.pushing = true;
    try {
      const r = await fetch('/api/ops', { method: 'POST', headers: this.hdr(), body: JSON.stringify({ client: this.client, who: App.user().name, ops }) });
      if (r.ok) { const j = await r.json(); this.last = cur; this.version = Math.max(this.version, j.version); this.lastSyncAt = new Date(); }
      else if (r.status === 409) { await this.initial(); }
    } catch (e) { this.connected = false; App.paintIsland(); }
    finally { this.pushing = false; if (this.again) { this.again = false; this.push(); } }
  },

  listen() {
    if (this.es) this.es.close();
    const u = App.user();
    const qs = new URLSearchParams({ client: this.client, k: this.key, name: u.name, role: ROLES[App.state.role].name });
    this.es = new EventSource('/api/events?' + qs);
    this.es.onopen = () => { const was = this.connected; this.connected = true; App.paintIsland(); if (!was && this.last) this.catchUp(); };
    this.es.onerror = () => { this.connected = false; App.paintIsland(); };
    this.es.onmessage = ev => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.t === 'presence') { this.devices = m.devices; App.paintIsland(); if (App.current === 'config') this.refresh(); return; }
      if (m.t === 'reset') { if (m.client !== this.client) this.initial(); return; }
      if (m.t === 'ops') {
        if (m.client === this.client) { this.version = Math.max(this.version, m.v); return; }
        if (m.v <= this.version) return;
        if (m.v !== this.version + 1) { this.catchUp(); return; }
        this.applyOps(m.ops); this.version = m.v; this.lastSyncAt = new Date();
        Store.saveLocal();
        if (m.ops.ORDERS && App.current === 'kds') App.toast('Pedido atualizado', m.who ? `por ${m.who}` : 'em outro aparelho', 'info', 'refresh');
        this.refresh();
      }
    };
  },

  hello() { if (!this.on) return; fetch('/api/presence', { method: 'POST', headers: this.hdr(), body: JSON.stringify({ client: this.client, name: App.user().name, role: ROLES[App.state.role].name }) }).catch(() => { }); },

  // redesenha a tela sem atrapalhar quem está digitando ou com um formulário aberto
  refresh(force) {
    const busy = !$('#overlay').hidden || (document.activeElement && document.activeElement.closest && document.activeElement.closest('#view') && document.activeElement.matches('input, textarea, select'));
    if (busy && !force) { if (!this.waitingRender) { this.waitingRender = true; setTimeout(() => { this.waitingRender = false; this.refresh(); }, 1500); } return; }
    if (App.current) App.rerender();
    App.dock(); App.paintIsland();
  },
};

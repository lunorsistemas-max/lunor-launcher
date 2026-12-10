/* =========================================================================
   Núcleo do sistema: roteador, shell (ilha, dock, paleta, launcher),
   cargos e permissões, atalhos, toasts, modais e utilitários de gráfico.
   ========================================================================= */

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const fmt = {
  brl: (v, d = 2) => (v < 0 ? '−' : '') + 'R$ ' + Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }),
  brl0: v => fmt.brl(v, 0),
  k: v => {
    const a = Math.abs(v), s = v < 0 ? '−' : '';
    if (a >= 1e6) return s + 'R$ ' + (a / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi';
    if (a >= 1e3) return s + 'R$ ' + (a / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil';
    return s + 'R$ ' + a.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
  },
  pct: (v, d = 1) => !isFinite(v) ? '—' : (v * 100).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }) + '%',
  n: (v, d = 0) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }),
  time: d => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
  mmss: ms => { const s = Math.max(0, Math.floor(ms / 1000)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); },
};

function delta(v, invert = false) {
  const up = v >= 0; const good = invert ? !up : up;
  return `<span class="delta ${good ? 'up' : 'down'}">${ic(up ? 'up' : 'down')}${fmt.pct(Math.abs(v))}</span>`;
}

/* ---------- Atualização incremental do DOM ----------
   Compara a tela nova com a atual e altera só os nós diferentes, em vez
   de recriar tudo (o que fazia a tela "piscar" no celular a cada toque). */
function morph(target, html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  patchChildren(target, tpl.content);
}
function patchChildren(a, b) {
  const an = [...a.childNodes], bn = [...b.childNodes];
  bn.forEach((nb, i) => {
    const na = an[i];
    if (!na) { a.appendChild(nb); return; }
    if (na.nodeType !== nb.nodeType || na.nodeName !== nb.nodeName || (na.nodeType === 1 && (na.id || '') !== (nb.id || ''))) { a.replaceChild(nb, na); return; }
    if (na.nodeType !== 1) { if (na.nodeValue !== nb.nodeValue) na.nodeValue = nb.nodeValue; return; }
    patchAttrs(na, nb);
    if (na.matches('input, textarea, select')) {
      if (document.activeElement !== na) {
        if (na.type === 'checkbox' || na.type === 'radio') na.checked = nb.hasAttribute('checked');
        else if (na.tagName === 'SELECT') { patchChildren(na, nb); const s = [...nb.options].findIndex(o => o.hasAttribute('selected')); if (s >= 0) na.selectedIndex = s; }
        else if (na.tagName === 'TEXTAREA') { if (na.value !== nb.textContent) na.value = nb.textContent; }
        else { const v = nb.getAttribute('value') ?? ''; if (na.value !== v) na.value = v; }
      }
      return;
    }
    if (na.classList.contains('chart-box')) return; // o gráfico é redesenhado logo em seguida
    patchChildren(na, nb);
  });
  for (let j = an.length - 1; j >= bn.length; j--) if (an[j].parentNode === a) a.removeChild(an[j]);
}
function patchAttrs(a, b) {
  [...a.attributes].forEach(at => { if (!b.hasAttribute(at.name) && at.name !== 'style') a.removeAttribute(at.name); });
  [...b.attributes].forEach(at => { if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value); });
  if (a.hasAttribute('style') && !b.hasAttribute('style')) { const mx = a.style.getPropertyValue('--mx'), my = a.style.getPropertyValue('--my'); a.removeAttribute('style'); if (mx) { a.style.setProperty('--mx', mx); a.style.setProperty('--my', my); } }
}

/* ---------- Gráficos em SVG (sem dependências) ---------- */
const charts = {
  spark(values, { w = 96, h = 30, color = 'var(--ink-2)', fill = true } = {}) {
    const min = Math.min(...values), max = Math.max(...values), r = max - min || 1;
    const pts = values.map((v, i) => [i / (values.length - 1) * w, h - 3 - (v - min) / r * (h - 6)]);
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const id = 'g' + Math.random().toString(36).slice(2, 8);
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
      <defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".28"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
      ${fill ? `<path d="${d} L${w} ${h} L0 ${h} Z" fill="url(#${id})"/>` : ''}
      <path d="${d}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
      <circle cx="${pts[pts.length - 1][0]}" cy="${pts[pts.length - 1][1]}" r="2.4" fill="${color}"/></svg>`;
  },

  /* Linhas com faixa de incerteza opcional. series: [{values, color, dash, fill, label}] */
  line({ w = 640, h = 220, series = [], band = null, labels = [], yfmt = v => v, nowIndex = null, pad = [12, 10, 22, 44], markers = [] }) {
    const [pt, pr, pb, pl] = pad;
    const all = series.flatMap(s => s.values.filter(v => v != null)).concat(band ? band.lo.concat(band.hi) : []);
    let min = Math.min(...all), max = Math.max(...all);
    const span = max - min || 1; min -= span * .08; max += span * .08;
    const n = Math.max(...series.map(s => s.values.length), band ? band.lo.length : 0);
    const X = i => pl + i / (n - 1) * (w - pl - pr);
    const Y = v => pt + (1 - (v - min) / (max - min)) * (h - pt - pb);
    let g = '';
    for (let k = 0; k <= 4; k++) {
      const v = min + (max - min) * k / 4, y = Y(v);
      g += `<line class="grid-l" x1="${pl}" x2="${w - pr}" y1="${y}" y2="${y}"/><text x="${pl - 8}" y="${y + 3}" text-anchor="end">${yfmt(v)}</text>`;
    }
    const step = Math.ceil(labels.length / 12);
    labels.forEach((l, i) => { if (i % step === 0 || i === labels.length - 1) g += `<text x="${X(i)}" y="${h - 4}" text-anchor="middle">${l}</text>`; });
    if (band) {
      const top = band.hi.map((v, i) => [X(i + (band.offset || 0)), Y(v)]);
      const bot = band.lo.map((v, i) => [X(i + (band.offset || 0)), Y(v)]).reverse();
      g += `<path d="M${top.map(p => p.join(' ')).join(' L')} L${bot.map(p => p.join(' ')).join(' L')} Z" fill="${band.color || 'var(--ink)'}" opacity=".09"/>`;
    }
    if (nowIndex != null) {
      const x = X(nowIndex);
      g += `<line x1="${x}" x2="${x}" y1="${pt}" y2="${h - pb}" stroke="var(--ink-3)" stroke-dasharray="3 3"/><text x="${x}" y="${pt - 1}" text-anchor="middle" style="fill:var(--ink-2);font-weight:600">agora</text>`;
    }
    series.forEach((s, si) => {
      const pts = s.values.map((v, i) => v == null ? null : [X(i), Y(v)]);
      const segs = []; let cur = [];
      pts.forEach(p => { if (p) cur.push(p); else if (cur.length) { segs.push(cur); cur = []; } });
      if (cur.length) segs.push(cur);
      segs.forEach(seg => {
        const d = seg.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
        if (s.fill) {
          const id = 'lg' + si + Math.random().toString(36).slice(2, 6);
          g += `<defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${s.color}" stop-opacity=".3"/><stop offset="1" stop-color="${s.color}" stop-opacity="0"/></linearGradient></defs>`;
          g += `<path d="${d} L${seg[seg.length - 1][0]} ${h - pb} L${seg[0][0]} ${h - pb} Z" fill="url(#${id})"/>`;
        }
        g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2}" ${s.dash ? 'stroke-dasharray="5 5"' : ''} stroke-linecap="round" stroke-linejoin="round"/>`;
      });
    });
    markers.forEach(m => { g += `<circle cx="${X(m.i)}" cy="${Y(m.v)}" r="4" fill="${m.color || 'var(--neg)'}" stroke="var(--bg)" stroke-width="2"/>${m.label ? `<text x="${X(m.i)}" y="${Y(m.v) - 9}" text-anchor="middle" style="fill:var(--ink-2)">${m.label}</text>` : ''}`; });
    return `<svg class="chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="height:${h}px">${g}</svg>`;
  },

  bars({ w = 640, h = 200, items = [], color = 'var(--ink-2)', yfmt = v => v, pad = [10, 6, 22, 40] }) {
    const [pt, pr, pb, pl] = pad;
    const max = Math.max(...items.map(i => Math.max(i.v, i.v2 || 0))) * 1.1 || 1;
    const bw = (w - pl - pr) / items.length;
    let g = '';
    for (let k = 0; k <= 3; k++) { const v = max * k / 3, y = pt + (1 - v / max) * (h - pt - pb); g += `<line class="grid-l" x1="${pl}" x2="${w - pr}" y1="${y}" y2="${y}"/><text x="${pl - 8}" y="${y + 3}" text-anchor="end">${yfmt(v)}</text>`; }
    items.forEach((it, i) => {
      const x = pl + i * bw + bw * .18, ww = bw * .64;
      const y = pt + (1 - it.v / max) * (h - pt - pb);
      if (it.v2 != null) { const y2 = pt + (1 - it.v2 / max) * (h - pt - pb); g += `<rect x="${x}" y="${y2}" width="${ww}" height="${h - pb - y2}" rx="6" fill="var(--ink)" opacity=".08"/>`; }
      g += `<rect x="${x}" y="${y}" width="${ww}" height="${Math.max(2, h - pb - y)}" rx="6" fill="${it.color || color}" opacity="${it.dim ? .45 : .9}"/>`;
      g += `<text x="${x + ww / 2}" y="${h - 5}" text-anchor="middle">${it.l}</text>`;
    });
    return `<svg class="chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" style="height:${h}px">${g}</svg>`;
  },

  ring(pct, { size = 120, stroke = 10, color = 'var(--pos)', label = '', sub = '' } = {}) {
    const r = (size - stroke) / 2, c = 2 * Math.PI * r, off = c * (1 - Math.min(1, Math.max(0, pct)));
    return `<div class="ring-wrap" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}" style="transform:rotate(-90deg)">
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="var(--glass-3)" stroke-width="${stroke}" fill="none"/>
      <circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="${color}" stroke-width="${stroke}" fill="none" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}" style="transition:stroke-dashoffset 1s var(--ease)"/></svg>
      <div class="ring-c"><b>${label}</b><small>${sub}</small></div></div>`;
  },

  donut(parts, { size = 140, stroke = 18 } = {}) {
    const r = (size - stroke) / 2, c = 2 * Math.PI * r; let acc = 0;
    const total = parts.reduce((s, p) => s + p.v, 0);
    const segs = parts.map(p => { const len = p.v / total * c; const s = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke="${p.color}" stroke-width="${stroke}" fill="none" stroke-dasharray="${Math.max(0, len - 3)} ${c}" stroke-dashoffset="${-acc}"/>`; acc += len; return s; }).join('');
    return `<svg width="${size}" height="${size}" style="transform:rotate(-90deg)">${segs}</svg>`;
  },
};

/* ---------- Aplicação ---------- */
const App = {
  views: {},
  order: [],
  actions: {},
  tickers: [],
  viewKeys: null,
  current: null,
  state: { role: 'dono', theme: 'dark', focus: false },

  GROUPS: [
    ['Operação', ['hoje', 'atividades', 'turno', 'salao', 'pdv', 'kds', 'delivery', 'caixa', 'reservas']],
    ['Cardápio e suprimentos', ['cardapio', 'estoque', 'compras', 'qualidade', 'manutencao']],
    ['Gestão', ['financeiro', 'notas', 'equipe', 'tarefas', 'metas']],
    ['Cliente e crescimento', ['clientes', 'avaliacoes', 'marketing']],
    ['Inteligência', ['copiloto', 'radar', 'previsao', 'simulador', 'automacoes']],
    ['Equipe e base da casa', ['chat', 'manual', 'eu', 'cadastros', 'governanca', 'config']],
  ],
  // Telas retiradas de um cargo que tem acesso total ('*').
  DENY: { dono: ['salao'] },
  ACCESS: {
    dono: '*',
    gerente: ['hoje', 'atividades', 'turno', 'pdv', 'kds', 'delivery', 'caixa', 'reservas', 'cardapio', 'estoque', 'compras', 'qualidade', 'manutencao', 'equipe', 'tarefas', 'metas', 'clientes', 'avaliacoes', 'marketing', 'copiloto', 'radar', 'previsao', 'simulador', 'automacoes', 'cadastros', 'chat', 'manual', 'eu'],
    garcom: ['atividades', 'reservas', 'pdv', 'cardapio', 'tarefas', 'metas', 'chat', 'manual', 'eu'],
    hostess: ['atividades', 'reservas', 'clientes', 'avaliacoes', 'tarefas', 'metas', 'chat', 'manual', 'eu'],
    cozinha: ['atividades', 'kds', 'qualidade', 'estoque', 'manutencao', 'cardapio', 'tarefas', 'metas', 'chat', 'manual', 'eu'],
    bar: ['atividades', 'kds', 'pdv', 'estoque', 'qualidade', 'cardapio', 'tarefas', 'metas', 'chat', 'manual', 'eu'],
    caixa: ['atividades', 'caixa', 'pdv', 'delivery', 'tarefas', 'metas', 'chat', 'manual', 'eu'],
    entregador: ['atividades', 'delivery', 'tarefas', 'chat', 'manual', 'eu'],
    estoque: ['atividades', 'estoque', 'compras', 'qualidade', 'manutencao', 'cardapio', 'tarefas', 'chat', 'manual', 'eu'],
    financeiro: ['hoje', 'atividades', 'financeiro', 'caixa', 'compras', 'cadastros', 'governanca', 'metas', 'tarefas', 'copiloto', 'radar', 'chat', 'manual', 'eu'],
    colab: ['atividades', 'eu', 'tarefas', 'qualidade', 'metas', 'chat', 'manual'],
  },
  DOCK: {
    dono: ['hoje', 'atividades', 'turno', 'financeiro', 'pdv', 'kds', 'delivery', 'estoque', 'clientes', 'copiloto'],
    gerente: ['turno', 'atividades', 'kds', 'delivery', 'pdv', 'reservas', 'tarefas', 'equipe', 'chat', 'copiloto'],
    garcom: ['atividades', 'reservas', 'pdv', 'chat', 'cardapio', 'tarefas', 'eu'],
    hostess: ['reservas', 'atividades', 'clientes', 'chat', 'avaliacoes', 'eu'],
    cozinha: ['kds', 'atividades', 'qualidade', 'estoque', 'chat', 'tarefas', 'manual', 'eu'],
    bar: ['kds', 'atividades', 'pdv', 'estoque', 'chat', 'qualidade', 'eu'],
    caixa: ['caixa', 'atividades', 'pdv', 'delivery', 'chat', 'eu'],
    entregador: ['delivery', 'atividades', 'chat', 'tarefas', 'eu'],
    estoque: ['estoque', 'atividades', 'compras', 'qualidade', 'chat', 'tarefas', 'manual'],
    financeiro: ['financeiro', 'atividades', 'caixa', 'hoje', 'compras', 'governanca', 'chat', 'copiloto'],
    colab: ['eu', 'atividades', 'tarefas', 'chat', 'manual'],
  },
  GOKEYS: { h: 'hoje', t: 'turno', s: 'salao', p: 'pdv', k: 'kds', d: 'delivery', b: 'caixa', j: 'reservas', c: 'cardapio', e: 'estoque', o: 'compras', w: 'qualidade', f: 'financeiro', q: 'equipe', l: 'clientes', m: 'marketing', i: 'copiloto', r: 'radar', v: 'previsao', u: 'simulador', a: 'automacoes', x: 'tarefas', n: 'manual', g: 'governanca', y: 'eu', z: 'config' },

  markActive(force) { const now = Date.now(); if (!force && now - (this._lastMark || 0) < 15000) return; this._lastMark = now; try { localStorage.setItem('lunor-active', String(now)); } catch (e) { } },
  sessionExpired() { const m = CONFIG.lockMinutes == null ? 15 : +CONFIG.lockMinutes; if (!m) return false; let t = 0; try { t = +localStorage.getItem('lunor-active') || 0; } catch (e) { return false; } return Date.now() - t > m * 60000; },
  user() {
    const u = USERS.find(x => x.id === this.state.userId);
    if (u && u.role === this.state.role) return u;
    const r = ROLES[this.state.role];
    return USERS.find(x => x.role === this.state.role) || { name: r.name, initials: r.initials, role: this.state.role };
  },
  applyBrand() {
    $('#brandName').textContent = CONFIG.system;
    $('#unitName').textContent = `${CONFIG.restaurant} · ${CONFIG.unit}`;
    const a = this.state.accent;
    const root = document.documentElement.style;
    if (a && a !== '#f4f3ef') {
      const n = parseInt(a.slice(1), 16), lum = (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255;
      root.setProperty('--primary', a); root.setProperty('--on-primary', lum > .6 ? '#111216' : '#fff');
    } else { root.removeProperty('--primary'); root.removeProperty('--on-primary'); }
    document.body.classList.toggle('no-ambient', !!this.state.noAmbient);
  },

  /* Tela de entrada: cada pessoa entra com o próprio PIN */
  lock() {
    const L = $('#lock'); L.hidden = false; this.closeOverlay();
    if (this._lockKh) document.removeEventListener('keydown', this._lockKh, true);
    let pick = null, pin = '', etapa = '', novo = '', aviso = '';   // etapa: '' (PIN atual) · 'novo' · 'conf' (primeiro acesso: a pessoa cria o próprio PIN)
    const paint = () => {
      const now = new Date();
      L.innerHTML = `<div class="lock-in">
        <div class="lock-top"><div class="serif lock-clock">${fmt.time(now)}</div><div class="muted">${now.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })} · ${esc(CONFIG.restaurant)}</div></div>
        ${!pick ? `<div class="lock-q">Quem está entrando?</div>
          <div class="lock-users">${USERS.filter(u => u.active !== false).map(u => `<button class="lock-u" data-u="${u.id}"><span class="avatar">${u.initials}</span><b>${esc(u.name.split(' ')[0])}</b><small>${ROLES[u.role].name}</small></button>`).join('')}</div>`
        : `<div class="lock-q"><span class="avatar" style="width:54px;height:54px;font-size:17px;margin:0 auto 10px">${pick.initials}</span>${esc(pick.name)}<small class="muted" style="display:block;font-size:13px;font-weight:400">${etapa === 'novo' ? 'Primeiro acesso · crie o seu PIN de 4 números' : etapa === 'conf' ? 'Digite o novo PIN de novo para confirmar' : ROLES[pick.role].name + ' · digite seu PIN'}</small>${aviso ? `<small style="display:block;font-size:12.5px;font-weight:500;color:var(--warn);margin-top:6px">${esc(aviso)}</small>` : ''}</div>
          <div class="pin-dots ${pin === 'x' ? 'shake' : ''}">${[0, 1, 2, 3].map(i => `<i class="${pin.length > i && pin !== 'x' ? 'on' : ''}"></i>`).join('')}</div>
          <div class="pin-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-k="${n}">${n}</button>`).join('')}<button data-k="back" class="pk-alt">Voltar</button><button data-k="0">0</button><button data-k="del" class="pk-alt">⌫</button></div>`}
        ${window.__LUNOR_MARCA__ ? '' : '<div class="lock-foot muted">PIN de demonstração: <b>1234</b> · em produção cada pessoa tem o seu</div>'}</div>`;
    };
    const press = k => {
      if (!pick) return;
      if (pin === 'x') pin = '';
      if (k === 'back') { pick = null; pin = ''; etapa = ''; novo = ''; aviso = ''; return paint(); }
      if (k === 'del') { pin = pin.slice(0, -1); return paint(); }
      if (pin.length < 4) pin += k;
      paint();
      if (pin.length === 4) setTimeout(() => {
        if (etapa === 'novo') {
          const fraco = /^(\d)\1{3}$/.test(pin) || ['1234', '4321', '0123', '9876'].includes(pin);
          const usado = USERS.some(u => u.id !== pick.id && u.active !== false && u.pin === pin);
          aviso = pin === pick.pin ? 'Escolha um PIN diferente do que você recebeu.' : fraco ? 'PIN fácil demais. Evite sequências e números repetidos.' : usado ? 'Esse PIN já é de outra pessoa. Escolha outro.' : '';
          if (aviso) { pin = 'x'; return paint(); }
          novo = pin; pin = ''; etapa = 'conf'; return paint();
        }
        if (etapa === 'conf') {
          if (pin !== novo) { aviso = 'Os PINs não conferem. Crie de novo.'; novo = ''; pin = 'x'; etapa = 'novo'; return paint(); }
          pick.pin = novo; delete pick.trocarPin; Store.save(); aviso = ''; etapa = '';
          AUDIT.unshift({ t: fmt.time(new Date()), who: pick.name, what: 'Criou o próprio PIN', obj: 'PIN', why: 'Primeiro acesso', before: '—', after: '—', ok: '—' });
        } else if (pin === pick.pin && pick.trocarPin) { pin = ''; etapa = 'novo'; aviso = ''; return paint(); }
        if (etapa === '' && (pin === pick.pin || novo)) { novo = ''; this.state.userId = pick.id; this.state.role = pick.role; this.save(); this.markActive(true); L.hidden = true; L.onclick = null; document.removeEventListener('keydown', kh, true); if (pick.role === 'bar') App.kds.station = 'bar'; this.applyRole(true); this.toast(`Olá, ${pick.name.split(' ')[0]}`, `${ROLES[pick.role].name} · ${ROLES[pick.role].desc}`, 'info', ROLES[pick.role].icon); AUDIT.unshift({ t: fmt.time(new Date()), who: pick.name, what: 'Entrada no sistema', obj: 'PIN', why: '—', before: '—', after: ROLES[pick.role].name, ok: '—' }); }
        else { pin = 'x'; paint(); if (navigator.vibrate) navigator.vibrate(120); }
      }, 160);
    };
    const kh = e => { if (L.hidden) return; if (/^\d$/.test(e.key)) { press(e.key); e.preventDefault(); e.stopPropagation(); } else if (e.key === 'Backspace') { press('del'); e.preventDefault(); e.stopPropagation(); } else if (e.key === 'Escape' && pick) { press('back'); e.stopPropagation(); } };
    document.addEventListener('keydown', kh, true); this._lockKh = kh;
    L.onclick = e => { const u = e.target.closest('[data-u]'); if (u) { pick = USERS.find(x => x.id === u.dataset.u); pin = ''; etapa = ''; novo = ''; aviso = ''; return paint(); } const k = e.target.closest('[data-k]'); if (k) press(k.dataset.k); };
    paint();
  },

  register(def) { this.views[def.id] = def; this.order.push(def.id); },
  can(id, role = this.state.role) { const a = this.ACCESS[role]; if ((this.DENY[role] || []).includes(id)) return false; return a === '*' || a.includes(id); },
  goKeyOf(id) { return Object.keys(this.GOKEYS).find(k => this.GOKEYS[k] === id); },

  load() {
    try { const s = JSON.parse(localStorage.getItem('lunor-os') || '{}'); Object.assign(this.state, s); } catch (e) { /* armazenamento indisponível */ }
  },
  save() { try { const { role, theme, userId, accent, noAmbient } = this.state; localStorage.setItem('lunor-os', JSON.stringify({ role, theme, userId, accent, noAmbient })); } catch (e) { } },

  start() {
    this.load();
    Store.load();
    if (!ROLES[this.state.role]) this.state.role = 'dono';
    document.documentElement.dataset.theme = this.state.theme;
    $$('[data-i]').forEach(el => { el.outerHTML = ic(el.dataset.i).replace('<svg', `<svg ${el.id ? `id="${el.id}"` : ''}`); });
    this.applyBrand();
    this.applyTheme();
    this.applyRole(false);
    this.bind();
    this.island();
    setInterval(() => this.tick(), 1000);
    window.addEventListener('hashchange', () => this.route());
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); this._installPrompt = e; });
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
    this.route();
    // login único pelo Lunor Launcher: entra direto como dono, sem passar pela tela de PIN
    if (window.__LUNOR_SSO__ && (!USERS.some(u => u.id === this.state.userId) || this.sessionExpired())) {
      const dono = USERS.find(u => u.role === 'dono' && u.active !== false) || USERS.find(u => u.active !== false) || USERS[0];
      if (dono) { this.state.userId = dono.id; this.state.role = dono.role; this.save(); this.markActive(true); this.applyRole(true); }
    }
    if (!USERS.some(u => u.id === this.state.userId) || this.sessionExpired()) this.lock();
    // bloqueio automático por inatividade (aparelhos compartilhados)
    ['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => { if ($('#lock').hidden) this.markActive(); }, { passive: true, capture: true }));
    setInterval(() => { if ($('#lock').hidden && this.sessionExpired()) this.lock(); }, 15000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && $('#lock').hidden && this.sessionExpired()) this.lock(); });
    Sync.start().then(() => { if (!$('#lock').hidden) this.lock(); });
    setTimeout(() => this.simulate(), 9000);
  },

  route() {
    let id = (location.hash.match(/#\/([\w-]+)/) || [])[1];
    if (!id || !this.views[id]) id = ROLES[this.state.role].home;
    if (!this.can(id)) {
      this.toast('Acesso restrito', `O cargo ${ROLES[this.state.role].name} não tem permissão para ${this.views[id].title}.`, 'warn', 'lock');
      id = ROLES[this.state.role].home;
      history.replaceState(null, '', '#/' + id);
    }
    this.render(id);
  },

  go(id) { if (location.hash === '#/' + id) this.render(id); else location.hash = '#/' + id; },

  render(id, keepScroll = false) {
    const v = this.views[id]; if (!v) return;
    const changed = this.current !== id;
    this.current = id;
    this.tickers = []; this.viewKeys = null;
    const el = $('#view');
    const y = window.scrollY;
    charts.begin('v');
    const html = v.render();
    charts.begin('m');
    // mesma tela: atualiza só o que mudou (sem piscar, mantém foco e rolagem)
    if (changed || !el.firstChild) el.innerHTML = html; else morph(el, html);
    el.classList.remove('enter');
    if (changed) { void el.offsetWidth; el.classList.add('enter'); }
    el.classList.remove('has-fab');
    if (v.mount) v.mount(el);
    charts.flush(el);
    UI.cardTables(el);
    Store.touch();
    if (changed && !keepScroll) window.scrollTo(0, 0); else window.scrollTo(0, y);
    document.title = `${v.title} — ${CONFIG.system} OS`;
    this.dock();
  },
  rerender() { if (this.current) this.render(this.current, true); },

  /* ---------- Shell ---------- */
  applyTheme() {
    document.documentElement.dataset.theme = this.state.theme;
    const t = $('#themeIcon'); if (t) t.outerHTML = ic(this.state.theme === 'dark' ? 'sun' : 'moon').replace('<svg', '<svg id="themeIcon"');
    $('meta[name=theme-color]').content = this.state.theme === 'dark' ? '#08090c' : '#eeece7';
  },
  applyRole(navigate = true) {
    const r = ROLES[this.state.role], u = this.user();
    $('#roleName').textContent = u.name.split(' ')[0];
    $('#roleUser').textContent = r.name;
    $('#roleAvatar').textContent = u.initials;
    this.dock();
    Sync.hello();
    if (navigate) this.go(r.home);
  },

  dock() {
    const mobile = window.innerWidth < 860;
    let items = this.DOCK[this.state.role].filter(id => this.views[id]);
    if (mobile) { items = items.slice(0, 4); if (this.current && !items.includes(this.current) && this.can(this.current)) items[3] = this.current; }
    const html = items.map((id, i) => {
      const v = this.views[id]; const b = v.badge ? v.badge() : 0;
      return `<button class="dock-item ${this.current === id ? 'on' : ''}" data-go="${id}" aria-label="${v.title}">
        ${ic(v.icon)}${b ? `<span class="badge">${b}</span>` : ''}
        <span class="tip">${v.title}${i < 9 ? `<kbd>Alt ${i + 1}</kbd>` : ''}</span></button>`;
    }).join('') + `<span class="dock-sep"></span>
      <button class="dock-item more" data-action="launcher" aria-label="Todos os apps">${ic('grid')}<span class="more-l">Mais</span><span class="tip">Todos os apps <kbd>L</kbd></span></button>`;
    $('#dock').innerHTML = html;
  },

  phase(d = new Date()) {
    const h = d.getHours() + d.getMinutes() / 60;
    if (h >= 6 && h < 11) return { id: 'prep', name: 'Preparação', icon: 'leaf' };
    if (h >= 11 && h < 15) return { id: 'almoco', name: 'Almoço', icon: 'utensils' };
    if (h >= 15 && h < 18) return { id: 'entre', name: 'Entre turnos', icon: 'coffee' };
    if (h >= 18 && h < 23.5) return { id: 'jantar', name: 'Jantar', icon: 'wine' };
    if (h >= 23.5 || h < 2) return { id: 'fecha', name: 'Fechamento', icon: 'lock' };
    return { id: 'off', name: 'Fora de serviço', icon: 'moon' };
  },

  liveStats() {
    const late = ORDERS.filter(o => o.status !== 'pronto' && (Date.now() - o.createdAt) / 60000 > o.promise).length;
    const occ = TABLES.filter(t => ['ocupada', 'conta', 'atencao'].includes(t.status)).length;
    const attention = TABLES.filter(t => t.status === 'atencao').length;
    const active = ORDERS.filter(o => o.status !== 'pronto').length;
    return { late, occ, attention, active, tables: TABLES.length };
  },

  island() {
    const el = $('#island');
    el.addEventListener('click', () => this.toggleIsland());
    el.addEventListener('keydown', e => { if (e.key === 'Enter') this.toggleIsland(); });
    const panel = document.createElement('div'); panel.className = 'island-panel'; panel.id = 'islandPanel';
    document.body.appendChild(panel);
    this.paintIsland();
  },
  toggleIsland(force) {
    const p = $('#islandPanel'); const open = force ?? !p.classList.contains('open');
    p.classList.toggle('open', open);
    if (open) this.paintIslandPanel();
  },
  paintIsland() {
    const s = this.liveStats(), ph = this.phase();
    const mood = s.late >= 3 || s.attention > 0 ? 'alert' : (ph.id === 'jantar' || ph.id === 'almoco') ? 'rush' : 'calm';
    document.body.dataset.mood = mood;
    const moodC = mood === 'alert' ? '#ff6f81' : mood === 'rush' ? '#ffc069' : '#5fd8a6';
    $('#island').style.setProperty('--mood-c', moodC);
    $('#island').innerHTML = `<span class="pulse"></span><span class="is-phase">${ph.name}</span><span class="is-sep"></span>
      <span class="is-stat keep"><b>${s.occ}</b>/${s.tables}<span class="lbl"> mesas</span></span>
      <span class="is-stat"><b>${s.active}</b> na cozinha</span>
      <span class="is-stat opt ${s.late ? 'bad' : ''}"><b>${s.late}</b> atrasos</span>
      <span class="is-clock" title="${new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}"><span class="is-date">${(d => `${d.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}, ${d.getDate()} ${d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}`)(new Date())}</span><b id="isClock">${fmt.time(new Date())}</b></span>`;
  },
  paintIslandPanel() {
    const s = this.liveStats();
    const pct = TODAY.revenue / TODAY.revenueGoal;
    $('#islandPanel').innerHTML = `
      <div class="row between"><div><div style="font-size:12px;color:rgba(244,243,239,.55)">Serviço ao vivo · ${CONFIG.restaurant}</div>
      <div class="serif" style="font-size:28px;line-height:1.1">${fmt.brl0(TODAY.revenue)} <span style="font-size:15px;color:rgba(244,243,239,.55)">de ${fmt.brl0(TODAY.revenueGoal)} da meta</span></div></div>
      <span class="net ${Sync.status().cls}"><i></i>${Sync.status().text}</span></div>
      <div class="bar pos" style="margin-top:10px;background:rgba(255,255,255,.1)"><i style="width:${pct * 100}%"></i></div>
      <div class="ip-grid">
        <div class="ip-cell"><small>Mesas ocupadas</small><b>${s.occ}/${s.tables}</b></div>
        <div class="ip-cell"><small>Pedidos ativos</small><b>${s.active}</b></div>
        <div class="ip-cell"><small>Atrasados</small><b style="color:${s.late ? '#ff8b99' : 'inherit'}">${s.late}</b></div>
        <div class="ip-cell"><small>Fila de espera</small><b>${WAITLIST.length}</b></div>
      </div>
      <div class="ip-feed">${FEED.slice(0, 5).map(f => `<div>${ic(f.icon)}<span style="flex:1">${esc(f.text)}</span><time>${fmt.time(f.t)}</time></div>`).join('')}</div>`;
  },

  tick() {
    const c = $('#isClock'); if (c) c.textContent = fmt.time(new Date());
    this.tickers.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
    if (Date.now() % 5000 < 1000) { this.paintIsland(); if ($('#islandPanel').classList.contains('open')) this.paintIslandPanel(); }
  },

  /* Simulação leve de eventos em tempo real (demonstração) */
  simulate() {
    if (window.__LUNOR_MARCA__) return; // restaurante real (marca própria): nada de pedidos simulados
    if (Sync.on) { setTimeout(() => this.simulate(), 30000); return; } // com servidor, só eventos reais
    const evs = [
      () => { const o = makeOrder(pick(['Retirada', 'Salão', 'Delivery próprio', 'QR Mesa']), pick(['Mesa 6', 'Mesa 11', 'Entrega · Clara', 'Mesa 21', 'Entrega · Tiago']), [[pick(['p2', 'p11', 'p24', 'p10', 'p6']), rint(1, 2)], [pick(['p13', 'p16', 'p17', 'p20']), 1]], 0); feed('receipt', `Novo pedido ${o.code} · ${o.origin}`); this.toast('Novo pedido', `${o.code} · ${o.origin} · ${o.ref}`, 'info', 'receipt'); },
      () => { TODAY.revenue += rint(120, 480); TODAY.orders++; feed('cash', 'Pagamento recebido via Pix'); },
      () => { const t = TABLES.find(t => t.status === 'livre'); if (t) { t.status = 'ocupada'; t.guests = Math.min(t.seats, rint(2, 4)); t.minutes = 0; t.total = 0; t.lastService = 0; feed('table', `Mesa ${t.num} ocupada · ${t.guests} pessoas`); } },
    ];
    pick(evs)();
    this.paintIsland();
    if (['kds', 'turno', 'salao'].includes(this.current) && !document.querySelector('.overlay:not([hidden])')) this.softRefresh?.();
    setTimeout(() => this.simulate(), rint(16000, 30000));
  },
  softRefresh() { const v = this.views[this.current]; if (v && v.live) this.rerender(); },

  /* ---------- Overlays ---------- */
  openOverlay(html, { center = false, onClose } = {}) {
    const ov = $('#overlay');
    ov.innerHTML = html; ov.hidden = false; ov.classList.toggle('center', center);
    this._onClose = onClose;
    ov.onclick = e => { if (e.target === ov) this.closeOverlay(); };
    return ov;
  },
  closeOverlay() { const ov = $('#overlay'); if (ov.hidden) return false; ov.hidden = true; ov.innerHTML = ''; this._onClose && this._onClose(); this._onClose = null; return true; },

  modal({ title, body, foot = '', size = '', onMount }) {
    const ov = this.openOverlay(`<div class="sheet glass ${size}" role="dialog" aria-label="${esc(title)}">
      <div class="sheet-h"><h2>${title}</h2><button class="btn ghost icon" data-action="close">${ic('x')}</button></div>
      <div class="sheet-b">${body}</div>${foot ? `<div class="sheet-f">${foot}</div>` : ''}</div>`);
    onMount && onMount(ov.firstElementChild);
    charts.flush(ov);
    UI.cardTables(ov);
    return ov.firstElementChild;
  },

  confirm({ title, text, ok = 'Confirmar', kind = 'primary', onOk }) {
    this.modal({ title, size: 'narrow', body: `<p class="dim" style="margin:0">${text}</p>`,
      foot: `<button class="btn ghost" data-action="close">Cancelar</button><button class="btn ${kind}" id="cfOk">${ok}</button>`,
      onMount: el => $('#cfOk', el).onclick = () => { this.closeOverlay(); onOk && onOk(); } });
  },

  toast(title, sub = '', kind = 'pos', icon = 'check') {
    const t = document.createElement('div');
    t.className = 'toast ' + kind;
    t.innerHTML = `<span class="t-ic">${ic(icon)}</span><div><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
    $('#toasts').appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 3800);
  },

  /* Paleta de comandos: navegação, ações e busca em todo o sistema */
  commands() {
    const cmds = [];
    this.GROUPS.forEach(([g, ids]) => ids.forEach(id => {
      const v = this.views[id]; if (!v || !this.can(id)) return;
      const k = this.goKeyOf(id);
      cmds.push({ group: 'Ir para', icon: v.icon, title: v.title, sub: v.desc, kb: k ? 'G ' + k.toUpperCase() : '', run: () => this.go(id) });
    }));
    const acts = [
      ['Novo pedido no PDV', 'receipt', 'N', () => this.go('pdv'), 'pdv'],
      ['Perguntar ao copiloto', 'sparkles', '', () => this.go('copiloto'), 'copiloto'],
      ['Trocar usuário (bloquear com PIN)', 'lock', 'R', () => this.lock()],
      ['Alternar tema claro/escuro', 'sun', 'T', () => this.actions.theme()],
      ['Modo foco (tela cheia)', 'focus', 'F', () => this.actions.focus()],
      ['Ver alertas', 'bell', 'A', () => this.actions.notifications()],
      ['Atalhos de teclado', 'keyboard', '?', () => this.actions.shortcuts()],
      ['Todos os apps', 'grid', 'L', () => this.actions.launcher()],
      ['Abrir contagem guiada de estoque', 'scan', '', () => { this.go('estoque'); setTimeout(() => this.actions.countGuided && this.actions.countGuided(), 300); }, 'estoque'],
      ['Simular preço de um prato', 'sliders', '', () => this.go('simulador'), 'simulador'],
      ['Criar automação', 'workflow', '', () => { this.go('automacoes'); setTimeout(() => this.actions.newAutomation && this.actions.newAutomation(), 300); }, 'automacoes'],
      ['Adicionar à fila de espera', 'clock', '', () => { this.go('salao'); setTimeout(() => this.actions.addWait && this.actions.addWait(), 300); }, 'salao'],
    ];
    acts.forEach(([t, i, k, run, need]) => { if (!need || this.can(need)) cmds.push({ group: 'Ações', icon: i, title: t, kb: k, run }); });
    if (this.can('cardapio')) PRODUCTS.forEach(p => cmds.push({ group: 'Cardápio', icon: 'utensils', title: p.name, sub: `${fmt.brl(p.price)} · margem ${fmt.pct(1 - p.cost / p.price, 0)}`, run: () => { this.go('cardapio'); setTimeout(() => this.actions.openProduct && this.actions.openProduct(null, p.id), 250); } }));
    if (this.can('clientes')) CUSTOMERS.forEach(c => cmds.push({ group: 'Clientes', icon: 'heart', title: c.name, sub: `${c.tier} · ${c.visits} visitas`, run: () => { this.go('clientes'); setTimeout(() => this.actions.openCustomer && this.actions.openCustomer(null, c.id), 250); } }));
    if (this.can('estoque')) INVENTORY.forEach(i => cmds.push({ group: 'Estoque', icon: 'box', title: i.name, sub: `${fmt.n(i.qty, 1)} ${i.unit} · mín. ${i.min}`, run: () => this.go('estoque') }));
    if (this.can('salao')) TABLES.forEach(t => cmds.push({ group: 'Mesas', icon: 'table', title: `Mesa ${t.num}`, sub: `${AREAS.find(a => a.id === t.area).name} · ${t.status}`, run: () => { this.go('salao'); setTimeout(() => this.actions.openTable && this.actions.openTable(null, t.id), 250); } }));
    STAFF.forEach(s => { if (this.can('equipe')) cmds.push({ group: 'Equipe', icon: 'user', title: s.name, sub: s.role, run: () => this.go('equipe') }); });
    return cmds;
  },

  palette() {
    const all = this.commands();
    this.openOverlay(`<div class="palette glass" role="dialog" aria-label="Paleta de comandos">
      <div class="pal-in">${ic('search')}<input id="palQ" placeholder="Buscar apps, pratos, mesas, clientes, ações…" autocomplete="off"><kbd>Esc</kbd></div>
      <div class="pal-list" id="palList"></div>
      <div class="pal-foot"><span><kbd>↑</kbd><kbd>↓</kbd> navegar</span><span><kbd>Enter</kbd> abrir</span><span><kbd>?</kbd> todos os atalhos</span><span style="margin-left:auto">Dica: experimente “paella”, “mesa 4” ou “estoque”</span></div></div>`);
    const q = $('#palQ'), list = $('#palList');
    let sel = 0, shown = [];
    const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const paint = () => {
      const term = norm(q.value.trim());
      shown = (term ? all.filter(c => norm(c.title + ' ' + (c.sub || '') + ' ' + c.group).includes(term)) : all.filter(c => c.group !== 'Cardápio' && c.group !== 'Clientes' && c.group !== 'Estoque' && c.group !== 'Mesas' && c.group !== 'Equipe')).slice(0, 40);
      sel = Math.min(sel, Math.max(0, shown.length - 1));
      let html = '', lastG = '';
      shown.forEach((c, i) => {
        if (c.group !== lastG) { html += `<div class="pal-group">${c.group}</div>`; lastG = c.group; }
        html += `<div class="pal-item ${i === sel ? 'sel' : ''}" data-i="${i}"><span class="pi-ic">${ic(c.icon)}</span><span class="pi-t">${esc(c.title)}${c.sub ? `<small>${esc(c.sub)}</small>` : ''}</span>${c.kb ? `<kbd>${c.kb}</kbd>` : ''}</div>`;
      });
      list.innerHTML = html || `<div class="empty"><span class="serif">Nada encontrado</span>Tente outro termo.</div>`;
      const s = $('.pal-item.sel', list); s && s.scrollIntoView({ block: 'nearest' });
    };
    const run = i => { const c = shown[i]; if (!c) return; this.closeOverlay(); c.run(); };
    q.addEventListener('input', () => { sel = 0; paint(); });
    q.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { sel = Math.min(shown.length - 1, sel + 1); paint(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); paint(); e.preventDefault(); }
      else if (e.key === 'Enter') { run(sel); e.preventDefault(); }
    });
    list.addEventListener('click', e => { const it = e.target.closest('.pal-item'); if (it) run(+it.dataset.i); });
    list.addEventListener('mousemove', e => { const it = e.target.closest('.pal-item'); if (it && +it.dataset.i !== sel) { sel = +it.dataset.i; $$('.pal-item', list).forEach(x => x.classList.toggle('sel', +x.dataset.i === sel)); } });
    paint(); q.focus();
  },

  /* ---------- Eventos globais ---------- */
  bind() {
    document.addEventListener('click', e => {
      const go = e.target.closest('[data-go]');
      if (go) { e.preventDefault(); this.closeOverlay(); this.toggleIsland(false); this.go(go.dataset.go); return; }
      const a = e.target.closest('[data-action]');
      if (a && this.actions[a.dataset.action]) { e.preventDefault(); this.actions[a.dataset.action](a, a.dataset.id, e); Store.touch(); return; }
      if (!e.target.closest('#island') && !e.target.closest('#islandPanel')) this.toggleIsland(false);
    });

    const onScroll = () => document.body.classList.toggle('scrolled', window.scrollY > 8);
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();

    // luz especular que acompanha o cursor no vidro
    let raf = 0, lastE;
    document.addEventListener('pointermove', e => {
      lastE = e; if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const g = lastE.target.closest && lastE.target.closest('.glass');
        if (g) { const r = g.getBoundingClientRect(); g.style.setProperty('--mx', (lastE.clientX - r.left) + 'px'); g.style.setProperty('--my', (lastE.clientY - r.top) + 'px'); }
      });
    }, { passive: true });

    // ampliação do dock (efeito de lente)
    const dock = $('#dock');
    dock.addEventListener('pointermove', e => {
      if (window.innerWidth < 860) return;
      $$('.dock-item', dock).forEach(it => {
        const r = it.getBoundingClientRect(); const d = Math.abs(e.clientX - (r.left + r.width / 2));
        const s = 1 + Math.max(0, 1 - d / 140) * .32; it.style.setProperty('--s', s.toFixed(3));
      });
    });
    dock.addEventListener('pointerleave', () => $$('.dock-item', dock).forEach(it => it.style.setProperty('--s', 1)));

    // teclado
    let gPending = 0;
    document.addEventListener('keydown', e => {
      if (!$('#lock').hidden) return;
      const typing = e.target.matches('input, textarea, select, [contenteditable]');
      const overlayOpen = !$('#overlay').hidden;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); overlayOpen ? this.closeOverlay() : this.palette(); return; }
      if (e.key === 'Escape') { if (this.closeOverlay()) return; this.toggleIsland(false); if (this.state.focus) this.actions.focus(); if (this.viewKeys) this.viewKeys(e); return; }
      if (typing || overlayOpen) return;
      if (e.altKey && /^[1-9]$/.test(e.key)) { const id = this.DOCK[this.state.role][+e.key - 1]; if (id) { e.preventDefault(); this.go(id); } return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (gPending && Date.now() - gPending < 1200) {
        gPending = 0; const id = this.GOKEYS[k];
        if (id) { e.preventDefault(); if (this.can(id)) this.go(id); else this.toast('Acesso restrito', `Seu cargo não acessa ${this.views[id].title}.`, 'warn', 'lock'); }
        return;
      }
      if (this.viewKeys && this.viewKeys(e) === true) return;
      if (k === 'g') { gPending = Date.now(); return; }
      if (k === '/') { e.preventDefault(); this.palette(); return; }
      if (e.key === '?') { this.actions.shortcuts(); return; }
      const map = { r: 'role', t: 'theme', f: 'focus', a: 'notifications', l: 'launcher' };
      if (map[k]) { e.preventDefault(); this.actions[map[k]](); return; }
      if (k === 'n' && this.can('pdv')) { this.go('pdv'); return; }
    });
  },
};

/* ---------- Ações globais ---------- */
Object.assign(App.actions, {
  close: () => App.closeOverlay(),
  palette: () => App.palette(),
  theme: () => { App.state.theme = App.state.theme === 'dark' ? 'light' : 'dark'; App.applyTheme(); App.save(); },
  focus: () => { App.state.focus = !App.state.focus; document.body.classList.toggle('focus', App.state.focus); if (App.state.focus) App.toast('Modo foco', 'Pressione F ou Esc para sair.', 'info', 'focus'); },
  // trocar de pessoa sempre passa pela tela do PIN (não há troca de cargo sem senha)
  role: () => App.lock(),
  lockNow: () => App.lock(),
  launcher: () => {
    const colors = ['#5b6cff', '#e0663c', '#2a9d8f', '#c2457a', '#8a5cf6', '#d19a2a'];
    App.openOverlay(`<div class="launcher glass" role="dialog" aria-label="Todos os apps">
      <div class="row between" style="position:relative;z-index:2"><div><div class="muted" style="font-size:12px;letter-spacing:.12em;text-transform:uppercase">${ROLES[App.state.role].name}</div><h2 class="serif" style="margin:2px 0 0;font-size:34px;font-weight:400">Todos os apps</h2></div>
      <button class="btn ghost icon" data-action="close">${ic('x')}</button></div>
      <div class="launch-grid">${App.GROUPS.map(([g, ids], gi) => {
        const ok = ids.filter(id => App.views[id] && App.can(id));
        if (!ok.length) return '';
        return `<div class="launch-sec">${g}</div>` + ok.map(id => { const v = App.views[id]; const k = App.goKeyOf(id); return `<button class="launch-app" data-go="${id}"><span class="la-ic" style="background:linear-gradient(145deg, ${colors[gi]}, color-mix(in oklab, ${colors[gi]} 55%, #000))">${ic(v.icon)}</span><span>${v.title}</span>${k ? `<small>G ${k.toUpperCase()}</small>` : ''}</button>`; }).join('');
      }).join('')}</div></div>`, { center: true });
  },
  notifications: () => {
    const items = ANOMALIES.slice(0, 4).map(a => ({ icon: 'radar', kind: a.sev === 'crit' ? 'neg' : a.sev === 'high' ? 'warn' : 'info', t: a.title, s: `${a.area} · impacto estimado ${fmt.brl0(a.impact)}`, go: App.can('radar') ? 'radar' : null }));
    const s = App.liveStats();
    if (s.late) items.unshift({ icon: 'clock', kind: 'neg', t: `${s.late} pedido(s) acima do tempo previsto`, s: 'Cozinha · agora', go: App.can('kds') ? 'kds' : null });
    App.modal({ title: 'Alertas', body: `<div class="list">${items.map(i => `<div class="li ${i.go ? 'clickable' : ''}" ${i.go ? `data-go="${i.go}"` : ''}><span class="li-ic ${i.kind}">${ic(i.icon)}</span><div class="li-main"><div class="li-t">${esc(i.t)}</div><div class="li-s">${esc(i.s)}</div></div>${i.go ? ic('chevR') : ''}</div>`).join('')}</div>` });
    $('#notifDot').style.display = 'none';
  },
  shortcuts: () => {
    const rows = [
      ['Paleta de comandos e busca', ['Ctrl', 'K']], ['Busca rápida', ['/']], ['Trocar usuário / bloquear', ['R']], ['Tema claro/escuro', ['T']],
      ['Modo foco', ['F']], ['Alertas', ['A']], ['Todos os apps', ['L']], ['Novo pedido (PDV)', ['N']],
      ['Apps do dock', ['Alt', '1–9']], ['Fechar / voltar', ['Esc']],
      ...Object.entries(App.GOKEYS).filter(([, id]) => App.views[id] && App.can(id)).map(([k, id]) => [App.views[id].title, ['G', k.toUpperCase()]]),
      ['PDV: adicionar produto', ['0–9']], ['PDV: pagar', ['Enter']], ['PDV: remover último', ['⌫']], ['PDV: dividir conta', ['D']],
      ['KDS: concluir pedido', ['1–9']], ['KDS: filtrar praça', ['Q W E R T']],
    ];
    App.modal({ title: 'Atalhos de teclado', size: 'wide', body: `<div class="keys">${rows.map(([l, ks]) => `<div class="key-row"><span>${l}</span><span>${ks.map(k => `<kbd>${k}</kbd>`).join('')}</span></div>`).join('')}</div>` });
  },
});

/* ---------- Componentes compartilhados ---------- */
const UI = {
  // no celular, cada linha de tabela vira um cartão com rótulos (lidos do cabeçalho)
  cardTables(root) {
    root.querySelectorAll('table.table').forEach(t => {
      if (t.classList.contains('no-cards')) return;
      const heads = [...t.querySelectorAll('thead th')].map(th => th.textContent.trim());
      if (!heads.length) return;
      t.classList.add('cards');
      t.querySelectorAll('tbody tr').forEach(tr => [...tr.children].forEach((td, i) => { if (heads[i] && !td.dataset.label) td.dataset.label = heads[i]; }));
    });
  },
  head({ eyebrow = '', title, sub = '', actions = '' }) {
    return `<div class="page-head"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="head-actions">${actions}</div></div>`;
  },
  kpi({ label, value, unit = '', foot = '', spark = null, color, icon }) {
    return `<div class="glass kpi"><div class="k-lbl">${icon ? ic(icon) : ''}${label}</div><div class="k-val">${value}${unit ? `<small>${unit}</small>` : ''}</div>
      <div class="k-foot"><span>${foot}</span>${spark ? charts.spark(spark, { color: color || 'var(--ink-2)' }) : ''}</div></div>`;
  },
  seg(items, active, action) {
    return `<div class="seg">${items.map(([id, l]) => `<button class="${id === active ? 'on' : ''}" data-action="${action}" data-id="${id}">${l}</button>`).join('')}</div>`;
  },
  sevTag(sev) { return { crit: '<span class="tag neg"><span class="dotc"></span>Crítico</span>', high: '<span class="tag warn"><span class="dotc"></span>Alto</span>', med: '<span class="tag info"><span class="dotc"></span>Médio</span>', low: '<span class="tag"><span class="dotc"></span>Baixo</span>' }[sev] || ''; },
  greet() { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; },
  today() { return new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }); },
};

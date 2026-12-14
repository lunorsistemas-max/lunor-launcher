/* =========================================================================
   Motor de gráficos v2 — medidos no tamanho real do contêiner (sem texto
   esticado), curvas suaves, eixos com números "redondos" e tooltip ao
   tocar/passar o mouse. Os gráficos são declarados no render e desenhados
   depois que o HTML entra na página (charts.flush).
   ========================================================================= */

(function () {
  const Q = [];          // fila de gráficos aguardando desenho
  const REG = {};        // dados para tooltip por id
  let seq = 0, prefix = 'm';
  // ids estáveis por tela: a atualização incremental reconhece o mesmo gráfico
  charts.begin = p => { prefix = p; if (p === 'v') { seq = 0; Q.splice(0); } else seq = Math.max(seq, 1000); };

  const niceStep = (span, n = 4) => {
    const raw = span / n, mag = Math.pow(10, Math.floor(Math.log10(raw || 1))), r = raw / mag;
    return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * mag;
  };
  const niceScale = (min, max, n = 4, zero = false) => {
    if (zero) { min = Math.min(0, min); max = Math.max(0, max); }
    if (min === max) { max += 1; min -= 1; }
    const st = niceStep(max - min, n);
    return { lo: Math.floor(min / st) * st, hi: Math.ceil(max / st) * st, st };
  };
  // curva monotônica (não "passa do ponto" como a Catmull-Rom)
  const smooth = pts => {
    if (pts.length < 3) return pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const n = pts.length, dx = [], dy = [], m = [], t = [];
    for (let i = 0; i < n - 1; i++) { dx[i] = pts[i + 1][0] - pts[i][0]; dy[i] = pts[i + 1][1] - pts[i][1]; m[i] = dy[i] / dx[i]; }
    t[0] = m[0]; t[n - 1] = m[n - 2];
    for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
    let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < n - 1; i++) {
      const h = dx[i] / 3;
      d += ` C${(pts[i][0] + h).toFixed(1)} ${(pts[i][1] + t[i] * h).toFixed(1)} ${(pts[i + 1][0] - h).toFixed(1)} ${(pts[i + 1][1] - t[i + 1] * h).toFixed(1)} ${pts[i + 1][0].toFixed(1)} ${pts[i + 1][1].toFixed(1)}`;
    }
    return d;
  };
  const shortK = v => { const a = Math.abs(v), s = v < 0 ? '−' : ''; return a >= 1e6 ? s + fmt.n(a / 1e6, 1) + 'mi' : a >= 1e3 ? s + fmt.n(a / 1e3, a >= 1e4 ? 0 : 1) + 'k' : s + fmt.n(a, 0); };

  function box(kind, opts) {
    const id = prefix + 'ch' + (++seq);
    Q.push({ id, kind, opts });
    return `<div class="chart-box" id="${id}" style="height:${opts.h || 220}px"></div>`;
  }

  /* ---------- LINHA / ÁREA ---------- */
  function drawLine(el, o, W) {
    const H = o.h || 220, pad = { t: 18, r: 14, b: 26, l: o.hideY ? 8 : 46, ...(o.padding || {}) };
    const series = o.series || [];
    const n = Math.max(...series.map(s => s.values.length), o.band ? o.band.lo.length : 0);
    const vals = series.flatMap(s => s.values.filter(v => v != null)).concat(o.band ? o.band.lo.concat(o.band.hi) : []);
    const sc = niceScale(Math.min(...vals), Math.max(...vals), o.ticks || 4, o.zero);
    const X = i => pad.l + (n === 1 ? .5 : i / (n - 1)) * (W - pad.l - pad.r);
    const Y = v => pad.t + (1 - (v - sc.lo) / (sc.hi - sc.lo)) * (H - pad.t - pad.b);
    const yf = o.yfmt || shortK;
    let g = '';
    for (let v = sc.lo; v <= sc.hi + 1e-9; v += sc.st) {
      const y = Y(v);
      g += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y}" y2="${y}" class="${Math.abs(v) < 1e-9 ? 'zero-l' : 'grid-l'}"/>`;
      if (!o.hideY) g += `<text x="${pad.l - 10}" y="${y + 3.5}" text-anchor="end">${yf(v)}</text>`;
    }
    const labels = o.labels || [];
    const maxLbl = Math.max(2, Math.floor((W - pad.l - pad.r) / 56));
    const step = Math.ceil(labels.length / maxLbl);
    labels.forEach((l, i) => { if (l !== '' && (i % step === 0)) g += `<text x="${X(i)}" y="${H - 7}" text-anchor="middle">${l}</text>`; });
    if (o.band) {
      const off = o.band.offset || 0;
      const top = o.band.hi.map((v, i) => [X(i + off), Y(v)]), bot = o.band.lo.map((v, i) => [X(i + off), Y(v)]).reverse();
      g += `<path d="${smooth(top)} L${smooth(bot).slice(1)} Z" fill="${o.band.color || 'var(--ink)'}" opacity=".08"/>`;
    }
    if (o.now != null) { const x = X(o.now); g += `<line x1="${x}" x2="${x}" y1="${pad.t - 6}" y2="${H - pad.b}" class="now-l"/><rect x="${x - 21}" y="${pad.t - 16}" width="42" height="15" rx="7.5" class="now-pill"/><text x="${x}" y="${pad.t - 5}" text-anchor="middle" class="now-t">${o.nowLabel || 'hoje'}</text>`; }
    (o.zones || []).forEach(z => { g += `<rect x="${X(z.from)}" y="${pad.t}" width="${X(z.to) - X(z.from)}" height="${H - pad.t - pad.b}" fill="${z.color}" opacity=".07"/>`; });
    series.forEach((s, si) => {
      const segs = []; let cur = [];
      s.values.forEach((v, i) => { if (v == null) { if (cur.length) segs.push(cur); cur = []; } else cur.push([X(i), Y(v)]); });
      if (cur.length) segs.push(cur);
      segs.forEach(seg => {
        const d = s.smooth === false ? seg.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join(' ') : smooth(seg);
        if (s.fill) {
          const gid = `${el.id}g${si}`;
          g += `<defs><linearGradient id="${gid}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${s.color}" stop-opacity="${s.fillOpacity || .32}"/><stop offset="1" stop-color="${s.color}" stop-opacity="0"/></linearGradient></defs>`;
          const base = Y(Math.max(sc.lo, Math.min(sc.hi, 0)));
          g += `<path d="${d} L${seg[seg.length - 1][0]} ${o.zero ? base : H - pad.b} L${seg[0][0]} ${o.zero ? base : H - pad.b} Z" fill="url(#${gid})"/>`;
        }
        g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2.2}" ${s.dash ? 'stroke-dasharray="4 5"' : ''} stroke-linecap="round" stroke-linejoin="round"/>`;
      });
      if (s.endLabel) { const last = s.values.map((v, i) => [v, i]).filter(x => x[0] != null).pop(); if (last) { const x = X(last[1]), y = Y(last[0]); g += `<circle cx="${x}" cy="${y}" r="4" fill="${s.color}" stroke="var(--bg)" stroke-width="2"/><text x="${Math.min(x, W - 30)}" y="${y - 10}" text-anchor="middle" class="end-t" style="fill:${s.color}">${(s.fmt || yf)(last[0])}</text>`; } }
    });
    (o.markers || []).forEach(m => { const x = X(m.i), y = Y(m.v); g += `<circle cx="${x}" cy="${y}" r="5" fill="${m.color || 'var(--warn)'}" stroke="var(--bg)" stroke-width="2.5"/>${m.label ? `<text x="${x}" y="${y - 11}" text-anchor="middle" class="end-t">${m.label}</text>` : ''}`; });
    g += `<g class="hover-g" style="display:none"><line class="hover-l" y1="${pad.t}" y2="${H - pad.b}"/>${series.map((s, si) => `<circle class="hover-d" data-s="${si}" r="4.5" fill="${s.color}" stroke="var(--bg)" stroke-width="2"/>`).join('')}</g>`;
    el.innerHTML = `<svg class="chart2" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}</svg>`;
    REG[el.id] = { type: 'line', n, X, Y, pad, H, W, series, labels: o.tipLabels || labels, tfmt: o.tfmt || (v => fmt.brl0(v)), extra: o.tipExtra };
  }

  /* ---------- BARRAS (agrupadas, empilhadas ou divergentes) ---------- */
  function drawBars(el, o, W) {
    const H = o.h || 220, pad = { t: 16, r: 12, b: 26, l: o.hideY ? 8 : 46 };
    const items = o.items, ser = o.series; // items: [{l, v:[...]}], series: [{name,color}]
    const stacked = o.mode === 'stack';
    const vals = items.flatMap(it => stacked ? [it.v.filter(x => x > 0).reduce((a, b) => a + b, 0), it.v.filter(x => x < 0).reduce((a, b) => a + b, 0)] : it.v).concat(o.line ? o.line.values : []);
    const sc = niceScale(Math.min(0, ...vals), Math.max(0, ...vals), o.ticks || 4, true);
    const Y = v => pad.t + (1 - (v - sc.lo) / (sc.hi - sc.lo)) * (H - pad.t - pad.b);
    const bw = (W - pad.l - pad.r) / items.length;
    const yf = o.yfmt || shortK;
    let g = '';
    for (let v = sc.lo; v <= sc.hi + 1e-9; v += sc.st) { const y = Y(v); g += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y}" y2="${y}" class="${Math.abs(v) < 1e-9 ? 'zero-l' : 'grid-l'}"/>${o.hideY ? '' : `<text x="${pad.l - 10}" y="${y + 3.5}" text-anchor="end">${yf(v)}</text>`}`; }
    const maxLbl = Math.max(2, Math.floor((W - pad.l - pad.r) / 44)), step = Math.ceil(items.length / maxLbl);
    items.forEach((it, i) => {
      const x0 = pad.l + i * bw, inner = bw * (o.gap ?? .28);
      const tip = esc(`<b>${it.tip || it.l}</b>` + ser.map((s, k) => it.v[k] != null ? `<span><i style="background:${s.color}"></i>${esc(s.name)}<em>${(o.tfmt || fmt.brl0)(it.v[k])}</em></span>` : '').join(''));
      g += `<rect x="${x0}" y="${pad.t}" width="${bw}" height="${H - pad.t - pad.b}" fill="transparent" class="bar-hit" data-tip="${tip}"/>`;
      if (stacked) {
        let up = 0, dn = 0;
        it.v.forEach((v, k) => { if (!v) return; const a = v > 0 ? up : dn, b = a + v; if (v > 0) up = b; else dn = b; const y1 = Y(Math.max(a, b)), y2 = Y(Math.min(a, b)); g += `<rect x="${x0 + inner / 2}" y="${y1}" width="${bw - inner}" height="${Math.max(1, y2 - y1)}" rx="${Math.min(5, (bw - inner) / 3)}" fill="${ser[k].color}" opacity="${it.dim ? .4 : .92}" pointer-events="none"/>`; });
      } else {
        const cw = (bw - inner) / ser.length;
        it.v.forEach((v, k) => { if (v == null) return; const y1 = Y(Math.max(0, v)), y2 = Y(Math.min(0, v)); g += `<rect x="${x0 + inner / 2 + k * cw}" y="${y1}" width="${Math.max(1, cw - 2)}" height="${Math.max(1.5, y2 - y1)}" rx="${Math.min(5, cw / 3)}" fill="${ser[k].color}" opacity="${it.dim ? .4 : .92}" pointer-events="none"/>`; });
      }
      if (i % step === 0) g += `<text x="${x0 + bw / 2}" y="${H - 7}" text-anchor="middle">${it.l}</text>`;
    });
    if (o.line) {
      const pts = o.line.values.map((v, i) => [pad.l + i * bw + bw / 2, Y(v)]);
      g += `<path d="${smooth(pts)}" fill="none" stroke="${o.line.color}" stroke-width="2.2" stroke-linecap="round" pointer-events="none"/>` + pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="2.6" fill="${o.line.color}" pointer-events="none"/>`).join('');
    }
    el.innerHTML = `<svg class="chart2" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}</svg>`;
  }

  /* ---------- CASCATA (DRE) ---------- */
  function drawWaterfall(el, o, W) {
    const H = o.h || 260, pad = { t: 22, r: 10, b: 44, l: 50 };
    const steps = o.steps; let run = 0; const bars = [];
    steps.forEach(s => { if (s.total) { bars.push({ ...s, a: 0, b: s.v }); run = s.v; } else { bars.push({ ...s, a: run, b: run + s.v }); run += s.v; } });
    const sc = niceScale(0, Math.max(...bars.map(b => Math.max(b.a, b.b))), 4, true);
    const Y = v => pad.t + (1 - (v - sc.lo) / (sc.hi - sc.lo)) * (H - pad.t - pad.b);
    const bw = (W - pad.l - pad.r) / bars.length;
    let g = '';
    for (let v = sc.lo; v <= sc.hi + 1e-9; v += sc.st) { const y = Y(v); g += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y}" y2="${y}" class="grid-l"/><text x="${pad.l - 10}" y="${y + 3.5}" text-anchor="end">${shortK(v)}</text>`; }
    bars.forEach((b, i) => {
      const x = pad.l + i * bw + bw * .14, w = bw * .72, y1 = Y(Math.max(b.a, b.b)), y2 = Y(Math.min(b.a, b.b));
      const col = b.total ? (b.hero ? 'var(--pos)' : 'var(--info)') : b.v < 0 ? 'var(--neg)' : 'var(--pos)';
      g += `<rect x="${x}" y="${y1}" width="${w}" height="${Math.max(2, y2 - y1)}" rx="5" fill="${col}" opacity="${b.total ? .95 : .78}" class="bar-hit" data-tip="${esc(`<b>${b.k}</b><span>${fmt.brl0(b.v)}</span>`)}"/>`;
      if (i < bars.length - 1) g += `<line x1="${x + w}" x2="${x + bw}" y1="${Y(b.b)}" y2="${Y(b.b)}" stroke="var(--ink-4)" stroke-dasharray="2 3"/>`;
      if (w > 26) g += `<text x="${x + w / 2}" y="${y1 - 6}" text-anchor="middle" class="end-t" style="fill:${b.total ? 'var(--ink)' : 'var(--ink-2)'}">${shortK(b.v)}</text>`;
      const lines = b.short.split(' ');
      g += `<text x="${x + w / 2}" y="${H - 26}" text-anchor="middle">${lines[0]}</text>${lines[1] ? `<text x="${x + w / 2}" y="${H - 13}" text-anchor="middle">${lines.slice(1).join(' ')}</text>` : ''}`;
    });
    el.innerHTML = `<svg class="chart2" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${g}</svg>`;
  }

  const draw = { line: drawLine, bars: drawBars, waterfall: drawWaterfall };

  charts.line = o => {
    if (o.nowIndex != null && o.now == null) { o.now = o.nowIndex; o.nowLabel = o.nowLabel || 'agora'; }
    if (Array.isArray(o.pad)) { if (o.pad[3] < 20) o.hideY = true; delete o.pad; }
    return box('line', o);
  };
  charts.bars2 = o => box('bars', o);
  charts.waterfall = o => box('waterfall', o);
  // compatibilidade: barras simples antigas
  charts.bars = o => box('bars', { h: o.h, yfmt: o.yfmt, series: [{ name: o.name || 'Valor', color: o.color || 'var(--info)' }], items: o.items.map(it => ({ l: it.l, v: [it.v], dim: it.dim })) });

  charts.flush = (root = document) => {
    const pending = Q.splice(0);
    pending.forEach(c => {
      const el = root.querySelector('#' + c.id) || document.getElementById(c.id);
      if (!el) return;
      const W = Math.max(120, Math.floor(el.clientWidth));
      el._chart = c;
      try { draw[c.kind](el, c.opts, W); } catch (e) { console.error('chart', e); }
    });
  };
  charts.redrawAll = () => { document.querySelectorAll('.chart-box').forEach(el => { if (el._chart) { const W = Math.max(120, Math.floor(el.clientWidth)); draw[el._chart.kind](el, el._chart.opts, W); } }); };

  /* ---------- donut com legenda (HTML) ---------- */
  charts.donutCard = (parts, { size = 150, center = '', sub = '', fmtv = fmt.brl0 } = {}) => {
    const total = parts.reduce((s, p) => s + p.v, 0);
    return `<div class="donut-wrap"><div class="ring-wrap" style="width:${size}px;height:${size}px">${charts.donut(total > 0 ? parts : [{ name: '', v: 1, color: 'rgba(255,255,255,.12)' }], { size, stroke: 16 })}<div class="ring-c"><b style="font-size:24px">${center}</b><small>${sub}</small></div></div>
      <div class="donut-leg">${parts.map(p => `<div class="dl-row"><i style="background:${p.color}"></i><span>${esc(p.name)}</span><b class="num">${fmt.pct(p.v / total, 0)}</b><em class="num">${fmtv(p.v)}</em></div>`).join('')}</div></div>`;
  };
  /* ---------- barras horizontais (HTML) ---------- */
  charts.hbars = (rows, { max, fmtv = fmt.brl0, color = 'var(--info)' } = {}) => {
    const m = max || Math.max(...rows.map(r => Math.max(r.v, r.ref || 0)));
    return `<div class="hbars">${rows.map(r => `<div class="hb-row"><span class="hb-l">${r.l}</span><div class="hb-track">${r.ref != null ? `<i class="hb-ref" style="left:${r.ref / m * 100}%"></i>` : ''}<i class="hb-fill" style="width:${r.v / m * 100}%;background:${r.color || color}"></i></div><span class="hb-v num">${fmtv(r.v)}${r.sub ? `<small>${r.sub}</small>` : ''}</span></div>`).join('')}</div>`;
  };
  /* ---------- mapa de calor (HTML) ---------- */
  charts.heat = (rowsL, colsL, m, { fmtv = v => fmt.n(v, 0) } = {}) => {
    const mx = Math.max(...m.flat());
    return `<div class="heat" style="grid-template-columns:34px repeat(${colsL.length}, minmax(0,1fr))"><span></span>${colsL.map(c => `<span class="hh">${c}</span>`).join('')}
      ${rowsL.map((r, i) => `<span class="hr">${r}</span>${m[i].map((v, j) => `<span class="hc" style="--a:${(v / mx).toFixed(2)}" data-tip="${esc(`<b>${r} · ${colsL[j]}</b><span>${fmtv(v)}</span>`)}"></span>`).join('')}`).join('')}</div>`;
  };

  /* ---------- tooltip ---------- */
  const tip = document.createElement('div'); tip.className = 'chart-tip'; tip.hidden = true;
  document.addEventListener('DOMContentLoaded', () => document.body.appendChild(tip));
  if (document.body) document.body.appendChild(tip);
  const place = (x, y) => { const r = tip.getBoundingClientRect(); let L = x + 14, T = y - r.height - 12; if (L + r.width > innerWidth - 8) L = x - r.width - 14; if (T < 8) T = y + 16; tip.style.transform = `translate(${L}px, ${T}px)`; };
  const hide = () => { tip.hidden = true; document.querySelectorAll('.hover-g').forEach(g => g.style.display = 'none'); };
  const move = e => {
    const pt = e.touches ? e.touches[0] : e;
    const t = document.elementFromPoint(pt.clientX, pt.clientY);
    if (!t) return hide();
    const hit = t.closest('[data-tip]');
    if (hit) { tip.innerHTML = hit.dataset.tip.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&'); tip.hidden = false; place(pt.clientX, pt.clientY); return; }
    const boxEl = t.closest('.chart-box'); const R = boxEl && REG[boxEl.id];
    if (!R) return hide();
    const rect = boxEl.getBoundingClientRect(); const x = pt.clientX - rect.left;
    let i = Math.round((x - R.pad.l) / ((R.W - R.pad.l - R.pad.r) / Math.max(1, R.n - 1)));
    i = Math.max(0, Math.min(R.n - 1, i));
    const hg = boxEl.querySelector('.hover-g'); hg.style.display = '';
    const hx = R.X(i); hg.querySelector('.hover-l').setAttribute('x1', hx); hg.querySelector('.hover-l').setAttribute('x2', hx);
    hg.querySelectorAll('.hover-d').forEach(c => { const s = R.series[+c.dataset.s]; const v = s.values[i]; if (v == null) { c.style.display = 'none'; } else { c.style.display = ''; c.setAttribute('cx', hx); c.setAttribute('cy', R.Y(v)); } });
    tip.innerHTML = `<b>${R.labels[i] ?? ''}</b>` + R.series.filter(s => s.name && s.values[i] != null).map(s => `<span><i style="background:${s.color}"></i>${esc(s.name)}<em>${(s.tfmt || R.tfmt)(s.values[i])}</em></span>`).join('') + (R.extra ? R.extra(i) : '');
    tip.hidden = false; place(pt.clientX, pt.clientY);
  };
  document.addEventListener('pointermove', move, { passive: true });
  document.addEventListener('touchstart', move, { passive: true });
  document.addEventListener('scroll', hide, { passive: true });

  let rw = innerWidth;
  window.addEventListener('resize', () => { clearTimeout(window.__crt); window.__crt = setTimeout(() => { if (Math.abs(innerWidth - rw) > 4) { rw = innerWidth; charts.redrawAll(); App.dock && App.dock(); } }, 150); });
})();

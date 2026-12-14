/* Segurança do RMS
   RMS-012 · PIN individual guardado só como hash (SHA-256 com sal por pessoa), nunca em texto;
             bloqueio progressivo após tentativas erradas.
   RMS-008 · Nenhum número de cartão é salvo: sequências de 13 a 19 dígitos que passam no
             teste de Luhn são mascaradas antes de gravar, sincronizar ou exportar. */
const PinSeg = (function () {
  function sha256(msg) {
    const K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    const b = Array.from(new TextEncoder().encode(msg)); const l = b.length * 8; b.push(0x80);
    while (b.length % 64 !== 56) b.push(0);
    for (let i = 7; i >= 0; i--) b.push(i >= 4 ? 0 : (l >>> (i * 8)) & 255);
    let H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    const r = (x, n) => (x >>> n) | (x << (32 - n));
    for (let o = 0; o < b.length; o += 64) {
      const w = new Array(64);
      for (let i = 0; i < 16; i++) w[i] = (b[o + i * 4] << 24) | (b[o + i * 4 + 1] << 16) | (b[o + i * 4 + 2] << 8) | b[o + i * 4 + 3];
      for (let i = 16; i < 64; i++) { const s0 = r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0; }
      let [a, bb, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) { const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0, t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & bb) ^ (a & c) ^ (bb & c))) | 0; h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0; }
      H = H.map((x, i) => (x + [a, bb, c, d, e, f, g, h][i]) | 0);
    }
    return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }
  const hash = (u, pin) => { let h = 'lunor-rms-pin|' + u.id + '|' + pin; for (let i = 0; i < 500; i++) h = sha256(h); return h; };
  // converte PINs em texto (dados antigos, cadastro novo) para hash
  function migrar(users) { (users || []).forEach(u => { if (u && u.pin != null && u.pin !== '') { u.pinH = hash(u, String(u.pin)); } if (u) delete u.pin; }); }
  const ok = (u, pin) => !!u && (u.pinH ? u.pinH === hash(u, String(pin)) : u.pin != null && String(u.pin) === String(pin));
  // bloqueio: 5 erros → 30 s, dobrando a cada nova falha (máx. 15 min)
  const T = {};
  const bloqueadoAte = (u) => (T[u.id] && T[u.id].ate) || 0;
  function falhou(u) { const t = T[u.id] = T[u.id] || { n: 0, ate: 0 }; t.n++; if (t.n >= 5) t.ate = Date.now() + Math.min(900e3, 30e3 * 2 ** (t.n - 5)); return t; }
  const acertou = (u) => { delete T[u.id]; };
  return { sha256, hash, migrar, ok, bloqueadoAte, falhou, acertou };
})();

const CartaoSeg = (function () {
  const luhn = (d) => { let s = 0, dbl = false; for (let i = d.length - 1; i >= 0; i--) { let n = +d[i]; if (dbl) { n *= 2; if (n > 9) n -= 9; } s += n; dbl = !dbl; } return s % 10 === 0; };
  const RE = /\b\d(?:[ -]?\d){12,18}\b/g;
  const mascarar = (s) => s.replace(RE, (m) => { const d = m.replace(/\D/g, ''); return d.length >= 13 && d.length <= 19 && luhn(d) ? '•••• ' + d.slice(-4) : m; });
  function limpar(v) {
    if (typeof v === 'string') return mascarar(v);
    if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) v[i] = limpar(v[i]); return v; }
    if (v && typeof v === 'object') { for (const k of Object.keys(v)) { if (/^(cvv|cvc|cartao|cardNumber|numeroCartao|pan)$/i.test(k)) { delete v[k]; continue; } v[k] = limpar(v[k]); } return v; }
    return v;
  }
  return { luhn, mascarar, limpar };
})();

/* RMS-006 · Alçadas reais: desconto, cortesia e cancelamento acima do limite do cargo
   exigem a aprovação de outra pessoa com alçada suficiente (PIN dela) e motivo.
   Limites ajustáveis em CONFIG.alcadas (fração 0–1 do valor). */
const Alcada = (function () {
  const PADRAO = { dono: 1, gerente: 0.3, caixa: 0.1, garcom: 0.05 };
  const limite = (role) => { const c = (typeof CONFIG !== 'undefined' && CONFIG.alcadas) || {}; return c[role] != null ? +c[role] : (PADRAO[role] != null ? PADRAO[role] : 0); };
  const atual = () => (typeof USERS !== 'undefined' && USERS.find(u => u.id === App.state.userId)) || null;
  const registrar = (quem, oque, obj, motivo, antes, aprov) => AUDIT.unshift({ t: fmt.time(new Date()), who: quem, what: oque, obj, why: motivo, before: antes, after: '—', ok: aprov });
  /* pedir({ acao:'Desconto 15%', frac:0.15, obj:'Mesa 4', antes:'R$ 100', onOk() }) */
  function pedir(p) {
    const eu = atual(); const nome = eu ? eu.name : 'Operador';
    if (eu && p.frac <= limite(eu.role) && !p.sempreMotivo) { registrar(nome, p.acao, p.obj, 'Dentro da alçada', p.antes || '—', nome); return p.onOk(); }
    const aprovadores = USERS.filter(u => u.active !== false && (!eu || u.id !== eu.id || limite(u.role) >= p.frac) && limite(u.role) >= p.frac);
    if (!aprovadores.length) { App.toast('Ninguém com alçada para aprovar', 'Ajuste as alçadas em Cadastros', 'warn', 'shield'); return; }
    App.modal({ title: 'Aprovação necessária', size: 'narrow', body: `<p class="dim" style="margin-top:0">${esc(p.acao)} passa da alçada de ${esc(nome)}. Quem aprova digita o próprio PIN.</p>
      <div class="field"><label for="alAp">Quem aprova</label><select class="input" id="alAp">${aprovadores.map(u => `<option value="${esc(u.id)}">${esc(u.name)}</option>`).join('')}</select></div>
      <div class="field"><label for="alPin">PIN de quem aprova</label><input class="input" id="alPin" type="password" inputmode="numeric" maxlength="4" autocomplete="off"></div>
      <div class="field"><label for="alMot">Motivo</label><input class="input" id="alMot" required minlength="4" placeholder="Ex.: prato voltou frio"></div><p class="neg" id="alErr" role="alert" style="min-height:1em"></p>`,
      foot: `<button class="btn primary" id="alOk">Aprovar</button>`,
      onMount: m => { m.querySelector('#alOk').onclick = () => {
        const ap = USERS.find(u => u.id === m.querySelector('#alAp').value), pin = m.querySelector('#alPin').value, mot = m.querySelector('#alMot').value.trim(), err = m.querySelector('#alErr');
        if (mot.length < 4) { err.textContent = 'Escreva o motivo.'; return; }
        if (PinSeg.bloqueadoAte(ap) > Date.now()) { err.textContent = 'PIN bloqueado por tentativas. Aguarde.'; return; }
        if (!PinSeg.ok(ap, pin)) { PinSeg.falhou(ap); err.textContent = 'PIN não confere.'; registrar(nome, p.acao + ' (recusado)', p.obj, 'PIN do aprovador errado', p.antes || '—', '—'); return; }
        PinSeg.acertou(ap); registrar(nome, p.acao, p.obj, mot, p.antes || '—', ap.name); App.closeOverlay(); App.toast('Aprovado por ' + ap.name, 'Registrado na auditoria', 'pos', 'shield'); p.onOk();
      }; } });
  }
  return { PADRAO, limite, pedir };
})();

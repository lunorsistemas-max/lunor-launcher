/* =========================================================================
   Núcleo de sincronização — compartilhado entre o app (navegador) e o
   servidor (Node). Calcula diferenças registro a registro e aplica-as,
   para que duas pessoas mexendo em itens diferentes da mesma lista
   (ex.: duas tarefas criadas ao mesmo tempo) não se sobrescrevam.
   ========================================================================= */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SyncCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  const recordList = arr => arr.every(isObj);

  // chave estável: id/código quando existe; senão o próprio conteúdo (+ ocorrência, p/ repetidos)
  function keysOf(arr) {
    const seen = {};
    return arr.map(x => {
      const base = x.id != null ? 'i:' + x.id : x.code != null ? 'c:' + x.code : 'j:' + JSON.stringify(x);
      seen[base] = (seen[base] || 0) + 1;
      return seen[base] > 1 ? base + '#' + seen[base] : base;
    });
  }

  function diff(a, b) {
    if (Array.isArray(a) && Array.isArray(b) && recordList(a) && recordList(b)) {
      const ak = keysOf(a), bk = keysOf(b);
      const am = new Map(ak.map((k, i) => [k, a[i]]));
      const up = {}; let changed = false;
      bk.forEach((k, i) => { const o = am.get(k); if (!o || JSON.stringify(o) !== JSON.stringify(b[i])) { up[k] = b[i]; changed = true; } });
      const bs = new Set(bk);
      const del = ak.filter(k => !bs.has(k));
      if (del.length) changed = true;
      if (!changed && ak.join('\u0001') === bk.join('\u0001')) return null;
      return { t: 'arr', up: clone(up), del, order: bk };
    }
    if (isObj(a) && isObj(b)) {
      const set = {}, del = []; let changed = false;
      Object.keys(b).forEach(k => { const d = k in a ? diff(a[k], b[k]) : { t: 'set', v: clone(b[k]) }; if (d) { set[k] = d; changed = true; } });
      Object.keys(a).forEach(k => { if (!(k in b)) { del.push(k); changed = true; } });
      return changed ? { t: 'obj', set, del } : null;
    }
    return JSON.stringify(a) === JSON.stringify(b) ? null : { t: 'set', v: clone(b) };
  }

  // aplica no próprio objeto/lista (mantém a referência) e devolve o resultado
  function apply(target, op) {
    if (!op) return target;
    if (op.t === 'set') return clone(op.v);
    if (op.t === 'arr') {
      if (!Array.isArray(target)) target = [];
      const tk = keysOf(target);
      const m = new Map(tk.map((k, i) => [k, target[i]]));
      op.del.forEach(k => m.delete(k));
      Object.keys(op.up).forEach(k => m.set(k, clone(op.up[k])));
      const out = [], used = new Set();
      op.order.forEach(k => { if (m.has(k) && !used.has(k)) { out.push(m.get(k)); used.add(k); } });
      m.forEach((v, k) => { if (!used.has(k)) out.push(v); }); // itens que outro aparelho criou ao mesmo tempo
      target.splice(0, target.length, ...out);
      return target;
    }
    if (op.t === 'obj') {
      if (!isObj(target)) target = {};
      op.del.forEach(k => { delete target[k]; });
      Object.keys(op.set).forEach(k => { target[k] = apply(target[k], op.set[k]); });
      return target;
    }
    return target;
  }

  function diffAll(a, b) {
    const ops = {};
    Object.keys(b).forEach(k => { const d = diff(a ? a[k] : undefined, b[k]); if (d) ops[k] = d; });
    return ops;
  }

  return { diff, apply, diffAll, clone, keysOf };
});

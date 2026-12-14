/* =========================================================================
   Persistência local: tudo o que é feito no sistema fica salvo no aparelho
   (funciona offline). Com o servidor da casa ativo, o módulo Sync envia
   as alterações aos outros aparelhos. Exportável em JSON a qualquer momento.
   ========================================================================= */
const Store = (function () {
  // cada empresa com marca própria (Launcher) tem o seu espaço no aparelho: dados nunca se misturam
  const KEY_BASE = 'lunor-os-data-v1';
  const chave = () => KEY_BASE + (window.__LUNOR_MARCA__ && window.__LUNOR_MARCA__.marca ? ':' + window.__LUNOR_MARCA__.marca : '');
  let timer = 0, ready = false;
  const objs = () => ({
    CONFIG, PRODUCTS, TABLES, ORDERS, INVENTORY, TASKS, CUSTOMERS, CAMPAIGNS, EVENTS, AUTOMATIONS, AUDIT, ANNOUNCEMENTS,
    CHECKLISTS, WAITLIST, RESERVATIONS, MANUAL, PAYABLES, RECON, TODAY, USERS, DELIVERY, DRIVERS, STORES, CASH, REVIEWS,
    TEMPS, LABELS, TICKETS, EQUIPMENT, CHAT, REQUESTS, STAFF, ATIVIDADES, RECEIVABLES: FIN.receivables,
    CATEGORIES, AREAS, SUPPLIERS, TIERS, GOALS, TIPS, DRE, BUDGET: FIN.budget,
    FIN_MONTHS: FIN.months, FIN_REV: FIN.revenue, FIN_COST: FIN.costs, FIN_PROFIT: FIN.profit,
    // Leitura inteligente de notas fiscais
    NOTAS: typeof NOTAS !== 'undefined' ? NOTAS : [], STOCK_MOVES: typeof STOCK_MOVES !== 'undefined' ? STOCK_MOVES : [], COST_HISTORY: typeof COST_HISTORY !== 'undefined' ? COST_HISTORY : [],
    // Central de Delivery (configurações por unidade, adicionais e permissões)
    DLV: typeof DLV !== 'undefined' ? DLV : {},
    // Fichas técnicas e registro de importações inteligentes
    FICHAS: typeof FICHAS !== 'undefined' ? FICHAS : [], IMPORTACOES: typeof IMPORTACOES !== 'undefined' ? IMPORTACOES : [],
  });
  /* Sistema próprio, sem marketplace: remove o iFood de dados salvos por versões anteriores.
     Roda a cada carregamento e não faz nada quando já não há referências. */
  function semIfood(o) {
    const re = /ifood|marketplace/i;
    const troca = s => typeof s !== 'string' || !re.test(s) ? s : s
      .replace(/repasse (semanal )?do iFood/gi, 'repasse do crédito').replace(/contestação (do )?iFood/gi, 'contestação da adquirente')
      .replace(/taxa (promocional )?(do )?iFood/gi, 'tarifa da adquirente').replace(/iFood/gi, 'delivery próprio')
      .replace(/(do|no|pelo) marketplace/gi, 'da adquirente').replace(/marketplaces?/gi, 'adquirente');
    const textos = (arr, ks) => (Array.isArray(arr) ? arr : []).forEach(x => x && ks.forEach(k => { if (typeof x[k] === 'string') x[k] = troca(x[k]); }));
    if (Array.isArray(o.STORES)) for (let i = o.STORES.length - 1; i >= 0; i--) if (re.test((o.STORES[i] || {}).name || '')) o.STORES.splice(i, 1);
    (o.DELIVERY || []).forEach(d => { if (re.test(d.channel || '')) d.channel = 'Próprio'; if (re.test(d.origem || '')) d.origem = 'tradicional'; if (re.test(d.canalDetalhe || '')) d.canalDetalhe = 'Telefone'; if (d.pagamento && d.pagamento.metodo === 'online') d.pagamento.metodo = 'dinheiro'; });
    (o.ORDERS || []).forEach(x => { if (re.test(x.origin || '')) x.origin = 'Delivery próprio'; });
    (o.CUSTOMERS || []).forEach(c => { if (re.test(c.channel || '')) c.channel = 'Delivery próprio'; });
    (o.REVIEWS || []).forEach(r => { if (re.test(r.src || '')) r.src = 'Google'; });
    (o.RECON || []).forEach(r => { if (re.test(r.src || '')) { r.src = 'Rede · crédito (D+30)'; if (r.note) r.note = String(r.note).replace(/taxa promocional/i, 'Tarifa de antecipação'); } });
    (o.RECEIVABLES || []).forEach(r => { if (re.test(r.name || '')) r.name = 'Rede · crédito (D+30)'; });
    textos(o.TASKS, ['title', 'origin', 'evidence']); textos(o.AUDIT, ['what', 'obj', 'why']); textos(o.ANNOUNCEMENTS, ['title', 'body']);
    textos(o.CAMPAIGNS, ['name', 'seg', 'channel', 'note']); textos(o.CUSTOMERS, ['complaint']);
    if (o.CHAT && typeof o.CHAT === 'object') Object.values(o.CHAT).forEach(arr => textos(arr, ['text']));
  }
  const fill = (target, src) => {
    if (Array.isArray(target) && Array.isArray(src)) target.splice(0, target.length, ...src);
    else if (target && typeof target === 'object' && src && typeof src === 'object') { Object.keys(target).forEach(k => delete target[k]); Object.assign(target, src); }
  };
  return {
    objs, fill,
    snapshot() { if (typeof PinSeg !== 'undefined') { PinSeg.migrar(USERS); CartaoSeg.limpar(objs()); } return { savedAt: Date.now(), seq: ORDER_SEQ, data: objs() }; },
    saveLocal() { if (!ready) return; try { PinSeg.migrar(USERS); CartaoSeg.limpar(objs()); localStorage.setItem(chave(), JSON.stringify(this.snapshot())); } catch (e) { /* armazenamento cheio ou bloqueado */ } },
    save() { this.saveLocal(); if (typeof Sync !== 'undefined') Sync.push(); },
    touch() { clearTimeout(timer); timer = setTimeout(() => this.save(), 350); },
    applyAll(data) { const o = objs(); Object.keys(o).forEach(k => { if (data && data[k] != null) fill(o[k], JSON.parse(JSON.stringify(data[k]))); }); semIfood(o); },
    /* Transação atômica: tira um retrato de todo o estado, executa fn (que altera
       estoque, financeiro, custos, auditoria…) e salva UMA vez. Se fn lançar erro,
       restaura o retrato — nenhum módulo fica com lançamento pela metade. */
    tx(fn) {
      const o = objs(); const back = {};
      Object.keys(o).forEach(k => { try { back[k] = JSON.parse(JSON.stringify(o[k])); } catch (e) { back[k] = null; } });
      try { const r = fn(); this.save(); return r; }
      catch (e) { Object.keys(o).forEach(k => { if (back[k] != null) fill(o[k], back[k]); }); throw e; }
    },
    load() {
      ready = true;
      let s; try { s = JSON.parse(localStorage.getItem(chave()) || 'null'); } catch (e) { s = null; }
      if (!s || !s.data) return false;
      const stale = Date.now() - s.savedAt > 6 * 3600e3; // pedidos antigos não voltam para a cozinha
      const o = objs();
      // a fila da cozinha antiga não volta; o histórico de delivery é mantido (relatórios e pedidos em aberto)
      Object.keys(o).forEach(k => { if (s.data[k] == null) return; if (stale && k === 'ORDERS') return; fill(o[k], s.data[k]); });
      if (s.seq) ORDER_SEQ = window.__LUNOR_MARCA__ && window.__LUNOR_MARCA__.zerado ? s.seq : Math.max(ORDER_SEQ, s.seq);   // empresa real: numeração própria, não a da demonstração
      semIfood(o); PinSeg.migrar(USERS); CartaoSeg.limpar(o);
      return true;
    },
    clear() { try { localStorage.removeItem(chave()); localStorage.removeItem('lunor-os'); } catch (e) { } },
    download(name, text, type) {
      const url = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }));
      const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
  };
})();
window.addEventListener('pagehide', () => Store.saveLocal());

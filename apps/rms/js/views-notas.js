/* =========================================================================
   LEITURA INTELIGENTE DE NOTAS FISCAIS
   Foto/arquivo da nota → OCR (Tesseract local) ou leitura de XML NF-e →
   conferência obrigatória do proprietário → lançamento ATÔMICO em:
     • Estoque (entrada somando ao saldo, com custo médio ponderado)
     • Histórico de custos por insumo (último preço guardado à parte)
     • Financeiro (conta a pagar + saída prevista, só para notas a prazo)
   Nada é lançado sem a confirmação do dono. Exclusiva do proprietário.
   Não há backend: as regras de "backend/transação/isolamento" valem no app.
   ========================================================================= */

// Tabelas novas (persistidas pelo Store junto com o resto do estado)
const NOTAS = [];        // notas fiscais processadas
const STOCK_MOVES = [];  // histórico de movimentações de estoque (entradas e estornos)
const COST_HISTORY = []; // histórico de custo médio por insumo

App.notas = { step: 'inicio', draft: null, busy: false, msg: '', filtro: '' };
const notaDono = () => App.state.role === 'dono';
const nid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/* ---------- unidades e conversão (só quando a dimensão é compatível) ---------- */
const UN_ALIAS = { un: 'un', und: 'un', unid: 'un', unidade: 'un', pc: 'un', pct: 'un', cx: 'un', gf: 'un', garrafa: 'un', kg: 'kg', kgs: 'kg', quilo: 'kg', g: 'g', grama: 'g', gr: 'g', l: 'l', lt: 'l', litro: 'l', ml: 'ml' };
const UN_DIM = { un: 'un', kg: 'massa', g: 'massa', l: 'vol', ml: 'vol' };
const UN_FAT = { kg: 1000, g: 1, l: 1000, ml: 1 }; // massa→g ; volume→ml
function normUn(u) { u = String(u || '').toLowerCase().replace(/[^a-zç]/g, ''); return UN_ALIAS[u] || (['un', 'kg', 'g', 'l', 'ml'].includes(u) ? u : 'un'); }
// converte qtd da unidade "de" para "para". Devolve null se forem incompatíveis (ex.: kg→un).
function converteUn(qtd, de, para) {
  de = normUn(de); para = normUn(para); if (de === para) return qtd;
  if (UN_DIM[de] && UN_DIM[de] === UN_DIM[para] && UN_FAT[de]) return qtd * UN_FAT[de] / UN_FAT[para];
  return null;
}

/* ---------- comparação de descrições (vínculo com o estoque) ---------- */
function normTxt(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }
function simTxt(a, b) {
  a = normTxt(a); b = normTxt(b); if (!a || !b) return 0;
  const ta = new Set(a.split(' ')), tb = new Set(b.split(' '));
  let inter = 0; ta.forEach(t => { if (tb.has(t)) inter++; });
  let j = inter / new Set([...ta, ...tb]).size;
  if (a.includes(b) || b.includes(a)) j = Math.max(j, .72);
  return j;
}
function sugerirInsumo(desc, codigo) {
  if (codigo) { const porCod = INVENTORY.find(i => i.codigo && String(i.codigo) === String(codigo)); if (porCod) return { insumo: porCod, score: 1, nivel: 'auto' }; }
  let best = null, bs = 0;
  INVENTORY.forEach(i => { const s = simTxt(desc, i.name); if (s > bs) { bs = s; best = i; } });
  return { insumo: best, score: +bs.toFixed(2), nivel: bs >= .6 ? 'auto' : bs >= .32 ? 'conf' : 'nenhum' };
}

/* ---------- utilidades fiscais ---------- */
const soNum = s => (String(s).match(/\d/g) || []).join('');
function moeda(s) { if (typeof s === 'number') return s; s = String(s || '').replace(/[^\d.,-]/g, ''); if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); return parseFloat(s) || 0; }
async function sha256(buf) { try { const h = await crypto.subtle.digest('SHA-256', buf); return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join(''); } catch (e) { return 'h' + (buf.byteLength || 0) + '-' + Date.now(); } }
function fmtDataBr(iso) { const m = String(iso || '').match(/(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[3]}/${m[2]}/${m[1]}`; const b = String(iso || '').match(/(\d{2})\/(\d{2})\/(\d{4})/); return b ? b[0] : (iso || '—'); }

/* ---------- leitura de XML da NF-e (quando o arquivo é XML) ---------- */
function parseNfeXml(texto) {
  const doc = new DOMParser().parseFromString(texto, 'text/xml');
  const get = (el, tag) => { const n = el && el.getElementsByTagName(tag)[0]; return n ? n.textContent.trim() : ''; };
  const inf = doc.getElementsByTagName('infNFe')[0]; if (!inf) return null;
  const emit = inf.getElementsByTagName('emit')[0] || inf, ide = inf.getElementsByTagName('ide')[0] || inf, tot = (inf.getElementsByTagName('ICMSTot')[0]) || inf;
  const nota = {
    origem: 'xml', chave: (inf.getAttribute('Id') || '').replace(/\D/g, '') || '',
    numero: get(ide, 'nNF'), serie: get(ide, 'serie'),
    cnpj: get(emit, 'CNPJ'), fornecedor: get(emit, 'xNome') || get(emit, 'xFant'),
    emissao: (get(ide, 'dhEmi') || get(ide, 'dEmi') || '').slice(0, 10),
    valorProdutos: moeda(get(tot, 'vProd')), desconto: moeda(get(tot, 'vDesc')), frete: moeda(get(tot, 'vFrete')),
    impostos: moeda(get(tot, 'vICMS')) + moeda(get(tot, 'vIPI')) + moeda(get(tot, 'vST')),
    valorTotal: moeda(get(tot, 'vNF')), confianca: 100, itens: [], pagamento: null,
  };
  [...inf.getElementsByTagName('det')].forEach(det => {
    const p = det.getElementsByTagName('prod')[0]; if (!p) return;
    nota.itens.push({ desc: get(p, 'xProd'), codigo: get(p, 'cProd'), qtd: moeda(get(p, 'qCom')) || 0, unidade: get(p, 'uCom') || 'UN', vunit: moeda(get(p, 'vUnCom')) || 0, vtotal: moeda(get(p, 'vProd')) || 0, desconto: moeda(get(p, 'vDesc')) || 0 });
  });
  // pagamento: duplicatas (parcelas) ou indicador à vista/prazo
  const dups = [...inf.getElementsByTagName('dup')];
  const indPag = get(inf, 'indPag'); // 0 à vista, 1 a prazo
  const tPag = get(inf, 'tPag');     // 01 dinheiro, 03/04 cartão, 15 boleto, 17 pix, 90 sem pagamento
  const formaMap = { '01': 'Dinheiro', '02': 'Cheque', '03': 'Cartão de crédito', '04': 'Cartão de débito', '15': 'Boleto', '17': 'PIX', '90': 'Sem pagamento' };
  if (dups.length) {
    nota.pagamento = { situacao: 'pendente', condicao: dups.length > 1 ? `${dups.length}x` : 'a prazo', forma: formaMap[tPag] || 'Boleto futuro', parcelas: dups.map((d, i) => ({ n: i + 1, valor: moeda(get(d, 'vDup')), venc: get(d, 'dVenc') })) };
  } else if (indPag === '0' || tPag === '17' || tPag === '01' || tPag === '03' || tPag === '04') {
    nota.pagamento = { situacao: 'pago', condicao: 'à vista', forma: formaMap[tPag] || 'À vista', parcelas: [] };
  } else {
    nota.pagamento = { situacao: 'inconclusivo', condicao: '', forma: '', parcelas: [] };
  }
  return nota.itens.length ? nota : null;
}

/* ---------- OCR (Tesseract local) + pré-tratamento ---------- */
let _ntWorker = null, _ntWorkerP = null;
const ocrNotaDisp = () => !!window.Tesseract;
async function workerNota() {
  if (_ntWorker) return _ntWorker;
  if (!_ntWorkerP) _ntWorkerP = (async () => { notaMsg('Preparando o leitor de OCR…'); const w = await Tesseract.createWorker('por', 1, { workerPath: new URL('vendor/ocr/worker.min.js', location.href).href, corePath: new URL('vendor/ocr/', location.href).href, langPath: new URL('vendor/ocr', location.href).href, gzip: true, workerBlobURL: false, logger: m => { if (m && m.status === 'recognizing text') notaMsg(`Reconhecendo texto… ${Math.round((m.progress || 0) * 100)}%`); } }); _ntWorker = w; return w; })();
  return _ntWorkerP;
}
function tratarCanvas(fonte, w, h) {
  const maxLado = 2200, base = Math.max(w, h); let esc = base < 1400 ? 2 : base < 1900 ? 1.4 : 1; esc = Math.min(esc, maxLado / base); if (!(esc > 0) || esc < 1) esc = 1;
  const cv = document.createElement('canvas'); cv.width = Math.round(w * esc); cv.height = Math.round(h * esc);
  const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.drawImage(fonte, 0, 0, cv.width, cv.height);
  try { const d = ctx.getImageData(0, 0, cv.width, cv.height), a = d.data; let mn = 255, mx = 0;
    for (let i = 0; i < a.length; i += 4) { const g = a[i] * .299 + a[i + 1] * .587 + a[i + 2] * .114; if (g < mn) mn = g; if (g > mx) mx = g; }
    const rng = Math.max(20, mx - mn);
    for (let i = 0; i < a.length; i += 4) { let g = a[i] * .299 + a[i + 1] * .587 + a[i + 2] * .114; g = (g - mn) / rng * 255; g = g < 0 ? 0 : g > 255 ? 255 : g; a[i] = a[i + 1] = a[i + 2] = g; }
    ctx.putImageData(d, 0, 0);
  } catch (e) { }
  return cv;
}
async function ocrImagem(file) {
  notaMsg('Analisando a imagem…'); let bmp; try { bmp = await createImageBitmap(file); } catch (e) { throw new Error('não foi possível abrir a imagem'); }
  const cv = tratarCanvas(bmp, bmp.width, bmp.height); if (bmp.close) bmp.close();
  notaMsg('Executando o reconhecimento (OCR)…'); const w = await workerNota(); const { data } = await w.recognize(cv);
  return { texto: data.text || '', confianca: Math.round(data.confidence || 0) };
}
async function ocrPdf(file) {
  if (!window.pdfjsLib) throw new Error('leitor de PDF não carregou'); if (pdfjsLib.GlobalWorkerOptions) pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
  const doc = await pdfjsLib.getDocument({ isEvalSupported: false, data: await file.arrayBuffer() }).promise; let texto = ''; const confs = [];
  // 1) tenta a camada de texto de cada página
  const semTexto = [];
  for (let p = 1; p <= doc.numPages; p++) { const pg = await doc.getPage(p); const c = await pg.getTextContent(); const t = c.items.map(i => i.str).join(' '); texto += t + '\n'; if (t.replace(/\s/g, '').length < 20) semTexto.push(p); }
  // 2) páginas-imagem → OCR
  if (semTexto.length && ocrNotaDisp()) {
    for (const p of semTexto) { notaMsg(`Analisando a página ${p} de ${doc.numPages}…`); const pg = await doc.getPage(p); const vp = pg.getViewport({ scale: 2 });
      const cv0 = document.createElement('canvas'); cv0.width = vp.width; cv0.height = vp.height; await pg.render({ canvasContext: cv0.getContext('2d'), viewport: vp }).promise;
      const cv = tratarCanvas(cv0, cv0.width, cv0.height); notaMsg(`OCR na página ${p} de ${doc.numPages}…`); const w = await workerNota(); const { data } = await w.recognize(cv); texto += (data.text || '') + '\n'; confs.push(Math.round(data.confidence || 0)); }
  }
  const confianca = confs.length ? Math.round(confs.reduce((s, x) => s + x, 0) / confs.length) : (texto.replace(/\s/g, '').length > 40 ? 90 : 0);
  return { texto, confianca };
}

/* ---------- extração heurística a partir do texto (foto/escaneado/DANFE) ---------- */
function parseNotaTexto(texto, confianca) {
  const nota = { origem: 'ocr', chave: '', numero: '', serie: '', cnpj: '', fornecedor: '', emissao: '', valorProdutos: 0, desconto: 0, frete: 0, impostos: 0, valorTotal: 0, confianca: confianca || 0, itens: [], pagamento: null, pendencias: [] };
  const chave = (texto.replace(/\s/g, '').match(/\d{44}/) || [])[0]; if (chave) nota.chave = chave;
  const cnpj = (texto.match(/\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}/) || [])[0]; if (cnpj) nota.cnpj = soNum(cnpj);
  const nnf = texto.match(/(?:n[º°.]?\s*|nota\s*(?:fiscal)?\s*n?[º°.]?\s*|nf-?e?\s*n?[º°.]?\s*)(\d{3,9})/i); if (nnf) nota.numero = nnf[1];
  const serie = texto.match(/s[ée]rie\s*[:.]?\s*(\d{1,3})/i); if (serie) nota.serie = serie[1];
  const dt = texto.match(/(\d{2}\/\d{2}\/\d{4})/); if (dt) { const m = dt[1].split('/'); nota.emissao = `${m[2]}-${m[1]}-${m[0]}`; }
  const tot = texto.match(/(?:valor\s*total\s*(?:da\s*nota|nf-?e?)?|total\s*(?:geral|da\s*nota)|v\.?\s*total)\s*[:.r$ ]*([\d.]+,\d{2})/i); if (tot) nota.valorTotal = moeda(tot[1]);
  // razão social: linha com "LTDA / ME / EIRELI / S.A."
  const rs = texto.split(/\r?\n/).map(l => l.trim()).find(l => /(ltda|eireli|s\.?a\.?\b|\bme\b|comercio|distribuidora|frigor|atacad|mercado|horta|latic)/i.test(l) && l.length > 6 && l.length < 70);
  if (rs) nota.fornecedor = rs.replace(/\s{2,}/g, ' ');
  // itens: linhas com qtd + unidade + 2 valores monetários
  const unRe = '(un|und|unid|pç|pc|cx|kg|kgs|g|gr|l|lt|ml|dz)';
  texto.split(/\r?\n/).forEach(l => {
    const m = l.match(new RegExp('^(.+?)\\s+(\\d+(?:[.,]\\d+)?)\\s*' + unRe + '\\s+([\\d.]+,\\d{2})\\s+([\\d.]+,\\d{2})', 'i'));
    if (m && m[1].replace(/[^a-zç]/gi, '').length >= 3) nota.itens.push({ desc: m[1].replace(/^\d+\s*/, '').trim(), codigo: '', qtd: moeda(m[2]), unidade: m[3], vunit: moeda(m[4]), vtotal: moeda(m[5]), desconto: 0 });
  });
  if (!nota.itens.length) nota.pendencias.push('Nenhum item reconhecido automaticamente — adicione os itens na conferência.');
  nota.valorProdutos = nota.itens.reduce((s, i) => s + i.vtotal, 0);
  if (!nota.valorTotal) nota.valorTotal = nota.valorProdutos;
  // pagamento inconclusivo por padrão (o dono decide)
  const temBoleto = /boleto|duplicata|a\s*prazo|vencimento|\bparcel/i.test(texto), temVista = /[àa]\s*vista|pix|dinheiro|cart[aã]o/i.test(texto);
  nota.pagamento = { situacao: temBoleto && !temVista ? 'pendente' : temVista && !temBoleto ? 'pago' : 'inconclusivo', condicao: temBoleto ? 'a prazo' : temVista ? 'à vista' : '', forma: '', parcelas: [] };
  return nota;
}

/* ---------- leitura de um arquivo de nota ---------- */
async function lerNota(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const buf = await file.arrayBuffer(); const hash = await sha256(buf);
  const dataUrl = await new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => res(''); r.readAsDataURL(file); });
  let nota;
  if (ext === 'xml' || /^\s*<\?xml/.test(await file.slice(0, 64).text().catch(() => ''))) {
    const t = new TextDecoder().decode(buf); nota = parseNfeXml(t); if (!nota) throw new Error('XML enviado não é uma NF-e reconhecível (sem infNFe/itens).');
  } else if (ext === 'pdf') {
    const r = await ocrPdf(file); nota = parseNotaTexto(r.texto, r.confianca);
  } else if (['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
    if (!ocrNotaDisp()) throw new Error('O leitor de OCR não carregou (é preciso internet na primeira vez). Reabra conectado e tente de novo.');
    const r = await ocrImagem(file); nota = parseNotaTexto(r.texto, r.confianca);
  } else throw new Error(`Formato .${ext} não suportado. Use JPG, PNG, WEBP, PDF ou XML.`);
  nota.id = nid('nf'); nota.hash = hash; nota.arquivoNome = file.name; nota.arquivoDataUrl = dataUrl; nota.criado_em = Date.now();
  // sugere vínculo de cada item com o estoque
  nota.itens.forEach(it => { const s = sugerirInsumo(it.desc, it.codigo); it.insumoId = s.nivel === 'auto' ? s.insumo.id : null; it.sugId = s.insumo ? s.insumo.id : null; it.vincScore = s.score; it.vinc = s.nivel === 'auto' ? 'auto' : s.nivel === 'conf' ? 'conf' : 'nenhum'; if (!it.vunit && it.qtd) it.vunit = +(it.vtotal / it.qtd).toFixed(4); });
  return nota;
}

/* ---------- duplicidade ---------- */
function notaDuplicada(nota) {
  return NOTAS.find(n => n.status !== 'estornada' && (
    (nota.chave && n.chave && n.chave === nota.chave) ||
    (nota.hash && n.hash === nota.hash) ||
    (nota.cnpj && nota.numero && n.cnpj === nota.cnpj && n.numero === nota.numero && (n.serie || '') === (nota.serie || ''))
  ));
}

/* ---------- rateio de frete/desconto proporcional ao valor dos itens ---------- */
function custoAquisicao(nota, it) {
  const baseProd = nota.itens.reduce((s, x) => s + x.vtotal, 0) || 1;
  const encargos = (nota.frete || 0) - (nota.desconto || 0) + (nota.impostos || 0);
  const rateio = encargos * (it.vtotal / baseProd);
  const totalItem = it.vtotal - (it.desconto || 0) + rateio;
  return it.qtd ? totalItem / it.qtd : 0; // custo por unidade DA NOTA
}

/* =========================== LANÇAMENTO (atômico) =========================== */
function confirmarNota(nota, usuario) {
  if (!notaDono()) throw new Error('Apenas o proprietário pode confirmar lançamentos.');
  const dup = notaDuplicada(nota); if (dup) throw new Error('DUPLICADA');
  return Store.tx(() => {
    const moveIds = [], custoIds = [], payableIds = [];
    const quando = new Date().toISOString().slice(0, 10);
    nota.itens.forEach(it => {
      // resolve o insumo (vincular a existente ou criar novo)
      let ins = it.insumoId ? INVENTORY.find(i => i.id === it.insumoId) : null;
      if (!ins && it.novo) { ins = { id: nid('i'), name: it.desc, unit: normUn(it.unidade), qty: 0, min: 0, max: 0, cost: 0, lastCost: 0, daily: 0, cat: it.cat || 'Outros', lot: '—', exp: 999, theo: 0, phys: null, supplier: nota.fornecedor || '', codigo: it.codigo || '' }; INVENTORY.push(ins); }
      if (!ins) throw new Error(`Item "${it.desc}" sem vínculo com o estoque. Vincule ou cadastre antes de confirmar.`);
      // quantidade na unidade do insumo (conversão só se a dimensão for compatível)
      let qtdEntra = converteUn(it.qtd, it.unidade, ins.unit);
      if (qtdEntra == null) throw new Error(`Unidade incompatível em "${it.desc}": nota em ${normUn(it.unidade).toUpperCase()}, estoque em ${ins.unit.toUpperCase()}. Ajuste a unidade ou o cadastro.`);
      const custoNota = custoAquisicao(nota, it);               // custo por unidade DA NOTA
      const custoUnitInsumo = it.qtd ? custoNota * it.qtd / qtdEntra : custoNota; // por unidade DO ESTOQUE
      // custo médio ponderado
      const qAnt = +ins.qty || 0, cAnt = +ins.cost || 0;
      const novoMedio = (qAnt + qtdEntra) > 0 ? (qAnt * cAnt + qtdEntra * custoUnitInsumo) / (qAnt + qtdEntra) : custoUnitInsumo;
      const varPct = cAnt ? novoMedio / cAnt - 1 : 0;
      ins.qty = +(qAnt + qtdEntra).toFixed(4); ins.theo = ins.qty; ins.lastCost = +custoUnitInsumo.toFixed(4); ins.cost = +novoMedio.toFixed(4);
      if (nota.fornecedor) ins.supplier = ins.supplier || nota.fornecedor;
      const mv = { id: nid('mv'), tipo: 'entrada', insumoId: ins.id, insumo: ins.name, qtd: +qtdEntra.toFixed(4), unit: ins.unit, custoUnit: ins.lastCost, custoTotal: +(custoUnitInsumo * qtdEntra).toFixed(2), fornecedor: nota.fornecedor, notaId: nota.id, nf: nota.numero, data: quando, usuario };
      STOCK_MOVES.unshift(mv); moveIds.push(mv.id);
      const ch = { id: nid('ch'), insumoId: ins.id, insumo: ins.name, data: quando, fornecedor: nota.fornecedor, nf: nota.numero, notaId: nota.id, qtd: +qtdEntra.toFixed(4), unit: ins.unit, custoAquisicao: ins.lastCost, medioAnterior: +cAnt.toFixed(4), medioNovo: ins.cost, varPct: +varPct.toFixed(4) };
      COST_HISTORY.unshift(ch); custoIds.push(ch.id);
      it.insumoId = ins.id;
    });
    // financeiro — só para notas com pagamento FUTURO
    const pg = nota.pagamento || { situacao: 'inconclusivo' };
    if (pg.situacao === 'pendente') {
      const parcelas = (pg.parcelas && pg.parcelas.length) ? pg.parcelas : [{ n: 1, valor: nota.valorTotal, venc: pg.venc || '' }];
      parcelas.forEach(pc => {
        const p = { id: nid('cp'), name: `${nota.fornecedor || 'Fornecedor'}${parcelas.length > 1 ? ` · parcela ${pc.n}/${parcelas.length}` : ''}`, value: +(+pc.valor).toFixed(2), due: fmtDataBr(pc.venc) || 'A definir', dueISO: (pc.venc || '').slice(0, 10), cat: 'Fornecedores', doc: true, status: 'aberto', notaId: nota.id, nf: nota.numero, emissao: nota.emissao };
        PAYABLES.unshift(p); payableIds.push(p.id);
      });
    }
    nota.status = 'lancada'; nota.pago = pg.situacao === 'pago'; nota.usuario = usuario; nota.confirmadoEm = Date.now();
    nota.lancamentos = { moveIds, custoIds, payableIds };
    delete nota.arquivoDataUrl_tmp;
    NOTAS.unshift(nota);
    AUDIT.unshift({ t: fmt.time(new Date()), who: usuario, what: 'Lançamento de nota fiscal', obj: `NF ${nota.numero || '—'} · ${nota.fornecedor || ''}`, why: pg.situacao === 'pago' ? 'Paga à vista' : 'A prazo', before: '—', after: fmt.brl(nota.valorTotal), ok: nota.valorTotal > 5000 ? 'Dono' : '—' });
    return nota;
  });
}

/* ---------- estorno (movimentações inversas, preservando o histórico) ---------- */
function estornarNota(id, usuario) {
  if (!notaDono()) throw new Error('Apenas o proprietário pode estornar.');
  const nota = NOTAS.find(n => n.id === id); if (!nota || nota.status !== 'lancada') throw new Error('Nota não encontrada ou já estornada.');
  // bloqueio: se alguma conta a pagar da nota já foi paga, exige tratamento manual
  const pagas = (nota.lancamentos.payableIds || []).map(pid => PAYABLES.find(p => p.id === pid)).filter(p => p && p.status === 'pago');
  if (pagas.length) throw new Error('Há parcela(s) já paga(s) desta nota. Estorno automático bloqueado — trate no Financeiro antes.');
  return Store.tx(() => {
    (nota.lancamentos.moveIds || []).forEach(mid => {
      const mv = STOCK_MOVES.find(m => m.id === mid); if (!mv) return; const ins = INVENTORY.find(i => i.id === mv.insumoId); if (!ins) return;
      ins.qty = +Math.max(0, ins.qty - mv.qtd).toFixed(4); ins.theo = ins.qty;
      STOCK_MOVES.unshift({ id: nid('mv'), tipo: 'estorno', insumoId: ins.id, insumo: ins.name, qtd: -mv.qtd, unit: ins.unit, custoUnit: mv.custoUnit, custoTotal: -mv.custoTotal, fornecedor: nota.fornecedor, notaId: nota.id, nf: nota.numero, data: new Date().toISOString().slice(0, 10), usuario });
    });
    (nota.lancamentos.payableIds || []).forEach(pid => { const p = PAYABLES.find(x => x.id === pid); if (p && p.status === 'aberto') p.status = 'estornado'; });
    nota.status = 'estornada'; nota.estornadoEm = Date.now(); nota.estornadoPor = usuario;
    AUDIT.unshift({ t: fmt.time(new Date()), who: usuario, what: 'Estorno de nota fiscal', obj: `NF ${nota.numero || '—'} · ${nota.fornecedor || ''}`, why: 'Cancelamento', before: fmt.brl(nota.valorTotal), after: 'Estornada', ok: 'Dono' });
  });
}

/* ================================ INTERFACE ================================ */
function notaMsg(m) { App.notas.msg = m; const el = document.getElementById('ntMsg'); if (el) el.textContent = m; }
const PAG_OPCOES = [['pago', 'Paga à vista (PIX/cartão/dinheiro)'], ['pendente', 'A prazo (boleto/duplicata)'], ['inconclusivo', 'Não identificado']];

App.register({
  id: 'notas', title: 'Leitura de notas', icon: 'scan', desc: 'Leitura inteligente de notas fiscais → estoque, custos e financeiro',
  render() {
    if (!notaDono()) return `${UI.head({ eyebrow: `${ic('lock')} Acesso restrito`, title: 'Leitura de notas', sub: '' })}<div class="glass card"><p class="dim" style="margin:0">Esta funcionalidade é exclusiva do proprietário.</p></div>`;
    const st = App.notas;
    const head = UI.head({ eyebrow: `${ic('scan')} OCR + leitura de XML · lançamento conferido e atômico`, title: 'Leitura inteligente de <em>notas fiscais</em>', sub: 'Fotografe ou envie a nota. O sistema identifica os produtos e valores, você confere, e ao confirmar atualiza estoque, custo médio e financeiro de uma vez.' });
    let body;
    if (st.step === 'processando') body = notaProcessando();
    else if (st.step === 'conferencia' && st.draft) body = notaConferencia(st.draft);
    else body = notaInicio();
    return head + body + notaHistorico();
  },
});

function notaInicio() {
  return `<div class="grid">
    <div class="c-12 glass card">
      <div class="nt-drop" id="ntDrop">
        <div class="nt-ic">${ic('scan')}</div>
        <b>Arraste a nota fiscal para cá</b><span class="dim">JPG, PNG, WEBP, PDF ou XML da NF-e</span>
        <div class="row" style="gap:10px;margin-top:14px;flex-wrap:wrap;justify-content:center">
          <button class="btn primary" data-action="ntFoto">${ic('scan')} Tirar foto da nota</button>
          <button class="btn" data-action="ntArquivo">${ic('upload')} Enviar arquivo</button>
        </div>
      </div>
      <input type="file" id="ntCam" accept="image/*" capture="environment" hidden>
      <input type="file" id="ntFile" accept=".jpg,.jpeg,.png,.webp,.pdf,.xml,image/*,application/pdf,text/xml" hidden>
      <p class="dim" style="font-size:12px;margin:12px 2px 0">Nenhum lançamento é feito sem a sua conferência e confirmação. ${ocrNotaDisp() ? '' : '<span class="warn">OCR indisponível agora (sem internet) — XML e PDFs com texto ainda funcionam.</span>'}</p>
    </div>
  </div>`;
}

function notaProcessando() {
  return `<div class="grid"><div class="c-12 glass card" style="text-align:center;padding:40px 20px">
    <div class="nt-spin"></div>
    <h3 class="serif" style="font-size:24px;margin:16px 0 6px">Analisando a nota fiscal…</h3>
    <p class="dim" id="ntMsg">${esc(App.notas.msg || 'Identificando os produtos para atualizar o estoque e o financeiro.')}</p>
  </div></div>`;
}

function notaConferencia(n) {
  const totalItens = n.itens.reduce((s, i) => s + (i.vtotal || 0), 0);
  const pg = n.pagamento || { situacao: 'inconclusivo' };
  const insOpts = sel => INVENTORY.map(i => `<option value="${i.id}" ${sel === i.id ? 'selected' : ''}>${esc(i.name)} (${i.unit})</option>`).join('');
  const vincTag = it => it.vinc === 'auto' ? '<span class="tag pos">vinculado</span>' : it.vinc === 'conf' ? '<span class="tag warn">confira</span>' : it.vinc === 'novo' ? '<span class="tag info">novo insumo</span>' : '<span class="tag neg">sem vínculo</span>';
  const pgTag = pg.situacao === 'pago' ? '<span class="tag pos">Paga</span>' : pg.situacao === 'pendente' ? '<span class="tag warn">A prazo</span>' : '<span class="tag neg">Definir</span>';
  return `<div class="grid">
    <div class="c-12 glass card">
      <div class="card-h"><h3>${ic('file')} Conferência da nota ${n.confianca < 60 && n.origem !== 'xml' ? '<span class="tag warn">leitura com baixa confiança</span>' : ''}</h3>
        <div class="row" style="gap:8px"><button class="btn sm" data-action="ntVerArquivo">${ic('eye')} Ver original</button></div></div>
      <div class="nt-fields">
        <label class="field"><span>Fornecedor</span><input class="input" id="ntForn" value="${esc(n.fornecedor || '')}"></label>
        <label class="field"><span>CNPJ</span><input class="input" id="ntCnpj" value="${esc(n.cnpj || '')}"></label>
        <label class="field"><span>Nº da nota</span><input class="input" id="ntNum" value="${esc(n.numero || '')}"></label>
        <label class="field"><span>Série</span><input class="input" id="ntSerie" value="${esc(n.serie || '')}"></label>
        <label class="field"><span>Emissão</span><input class="input" id="ntEmis" type="date" value="${(n.emissao || '').slice(0, 10)}"></label>
        <label class="field"><span>Valor total</span><input class="input" id="ntTot" type="number" step="0.01" value="${n.valorTotal || 0}"></label>
      </div>
    </div>

    <div class="c-12 glass card">
      <div class="card-h"><h3>${ic('box')} Produtos identificados · ${n.itens.length}</h3><button class="btn sm" data-action="ntAddItem">${ic('plus')} Adicionar item</button></div>
      <div class="table-wrap"><table class="table no-cards"><thead><tr><th>Descrição na nota</th><th class="r">Qtd</th><th>Un.</th><th class="r">Vlr unit.</th><th class="r">Total</th><th>Insumo no estoque</th><th class="r">Custo médio</th><th></th></tr></thead><tbody>
      ${n.itens.map((it, ix) => { const ins = it.insumoId ? INVENTORY.find(i => i.id === it.insumoId) : null;
        const custoNota = custoAquisicao(n, it); let novoMedio = '—';
        if (ins) { const q2 = converteUn(it.qtd, it.unidade, ins.unit); if (q2 != null) { const cu = it.qtd ? custoNota * it.qtd / q2 : custoNota; const nm = (ins.qty + q2) > 0 ? (ins.qty * ins.cost + q2 * cu) / (ins.qty + q2) : cu; novoMedio = `${fmt.brl(nm)}<div class="dim" style="font-size:10.5px">antes ${fmt.brl(ins.cost)}</div>`; } else novoMedio = '<span class="neg">un. incompatível</span>'; }
        return `<tr data-ix="${ix}">
          <td><input class="input sm" data-nt="desc" value="${esc(it.desc)}" style="min-width:150px"> ${vincTag(it)}</td>
          <td class="r"><input class="input sm r" data-nt="qtd" type="number" step="0.001" value="${it.qtd}" style="width:70px"></td>
          <td><input class="input sm" data-nt="unidade" value="${esc(it.unidade || '')}" style="width:52px"></td>
          <td class="r"><input class="input sm r" data-nt="vunit" type="number" step="0.0001" value="${it.vunit}" style="width:80px"></td>
          <td class="r"><input class="input sm r" data-nt="vtotal" type="number" step="0.01" value="${it.vtotal}" style="width:84px"></td>
          <td><select class="select sm" data-nt="insumoId" style="min-width:150px"><option value="">— não vincular —</option><option value="__novo__" ${it.vinc === 'novo' ? 'selected' : ''}>+ cadastrar novo insumo</option>${insOpts(it.insumoId)}</select></td>
          <td class="r num">${novoMedio}</td>
          <td class="r"><button class="btn sm ghost icon" data-action="ntDelItem" data-id="${ix}">${ic('x')}</button></td></tr>`; }).join('')}
      </tbody></table></div>
      <div class="row between" style="margin-top:8px"><span class="dim" style="font-size:12px">Soma dos itens: <b>${fmt.brl(totalItens)}</b> · frete ${fmt.brl(n.frete || 0)} · desconto ${fmt.brl(n.desconto || 0)}</span></div>
    </div>

    <div class="c-6 glass card">
      <div class="card-h"><h3>${ic('wallet')} Pagamento ${pgTag}</h3></div>
      <label class="field"><span>Situação</span><select class="select" id="ntPag">${PAG_OPCOES.map(([v, l]) => `<option value="${v}" ${pg.situacao === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <div id="ntPagPrazo" style="${pg.situacao === 'pendente' ? '' : 'display:none'}">
        ${(pg.parcelas && pg.parcelas.length > 1) ? `<p class="dim" style="font-size:12px;margin:8px 0">${pg.parcelas.length} parcelas: ${pg.parcelas.map(p => `${fmt.brl(p.valor)} (${fmtDataBr(p.venc)})`).join(' · ')}</p>`
          : `<label class="field"><span>Vencimento</span><input class="input" id="ntVenc" type="date" value="${(pg.venc || '').slice(0, 10)}"></label>`}
      </div>
      <p class="dim" style="font-size:12px;margin:8px 0 0">Nota <b>paga</b> não gera conta a pagar nem saída prevista. Nota <b>a prazo</b> cria a conta a pagar e a saída no fluxo de caixa.</p>
    </div>
    <div class="c-6 glass card">
      <div class="card-h"><h3>${ic('layers')} O que será lançado</h3></div>
      <div class="list" style="font-size:13px">
        <div class="li"><span class="li-ic pos">${ic('box')}</span><div class="li-main"><b>Estoque</b><div class="dim">${n.itens.filter(i => i.insumoId || i.vinc === 'novo').length} item(ns) somados ao saldo, com custo médio ponderado</div></div></div>
        <div class="li"><span class="li-ic info">${ic('history')}</span><div class="li-main"><b>Histórico de custos</b><div class="dim">registro por insumo (último preço guardado à parte)</div></div></div>
        <div class="li"><span class="li-ic ${pg.situacao === 'pendente' ? 'warn' : ''}">${ic('cash')}</span><div class="li-main"><b>Financeiro</b><div class="dim">${pg.situacao === 'pendente' ? 'conta a pagar + saída prevista' : pg.situacao === 'pago' ? 'nenhum lançamento (já paga)' : 'defina a situação do pagamento'}</div></div></div>
      </div>
    </div>

    <div class="c-12" style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap">
      <button class="btn ghost" data-action="ntCancelar">Cancelar operação</button>
      <button class="btn primary" data-action="ntConfirmar">${ic('check')} Confirmar e realizar lançamentos</button>
    </div>
  </div>`;
}

function notaHistorico() {
  if (!notaDono() || App.notas.step !== 'inicio') return NOTAS.length && App.notas.step === 'conferencia' ? '' : notaHistTabela();
  return notaHistTabela();
}
function notaHistTabela() {
  const f = normTxt(App.notas.filtro);
  const list = NOTAS.filter(n => !f || normTxt(n.fornecedor + ' ' + n.numero + ' ' + n.cnpj).includes(f));
  return `<div class="grid"><div class="c-12 glass card">
    <div class="card-h"><h3>${ic('history')} Notas processadas · ${NOTAS.length}</h3><input class="input sm" placeholder="Buscar fornecedor ou nº" value="${esc(App.notas.filtro)}" oninput="App.notas.filtro=this.value" onkeydown="if(event.key==='Enter')App.rerender()" style="width:200px"></div>
    ${list.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Fornecedor</th><th>Nº</th><th>Emissão</th><th class="r">Valor</th><th>Pagamento</th><th>Situação</th><th></th></tr></thead><tbody>
      ${list.map(n => `<tr><td style="font-weight:500">${esc(n.fornecedor || '—')}<div class="dim" style="font-size:11px">${esc(n.cnpj || '')}</div></td><td>${esc(n.numero || '—')}</td><td>${fmtDataBr(n.emissao)}</td><td class="r num">${fmt.brl(n.valorTotal)}</td>
        <td>${n.pago ? '<span class="tag pos">Paga</span>' : (n.pagamento && n.pagamento.situacao === 'pendente') ? '<span class="tag warn">A prazo</span>' : '<span class="tag">—</span>'}</td>
        <td>${n.status === 'lancada' ? '<span class="tag pos">Lançada</span>' : n.status === 'estornada' ? '<span class="tag neg">Estornada</span>' : '<span class="tag">' + n.status + '</span>'}</td>
        <td class="r"><button class="btn sm" data-action="ntDetalhe" data-id="${n.id}">Ver</button></td></tr>`).join('')}
    </tbody></table></div>` : '<p class="dim" style="margin:0">Nenhuma nota processada ainda.</p>'}
  </div></div>`;
}

/* ---------------- ações ---------------- */
function notaReset() { App.notas.step = 'inicio'; App.notas.draft = null; App.notas.busy = false; App.notas.msg = ''; App.rerender(); }
async function notaProcessarArquivo(file) {
  if (!notaDono()) return App.toast('Acesso restrito', 'Somente o proprietário.', 'warn', 'lock');
  if (App.notas.busy) return;
  if (file.size > 25 * 1024 * 1024) return App.toast('Arquivo muito grande', 'Limite de 25 MB.', 'warn', 'alert');
  App.notas.busy = true; App.notas.step = 'processando'; App.notas.msg = 'Identificando o formato do arquivo…'; App.rerender();
  try {
    const nota = await lerNota(file);
    const dup = notaDuplicada(nota);
    App.notas.busy = false;
    if (dup) { App.notas.step = 'inicio'; App.rerender(); return App.confirm({ title: 'Nota já registrada', text: `Esta nota fiscal (${dup.fornecedor || ''} · NF ${dup.numero || '—'}) já foi lançada. Deseja consultar o lançamento existente?`, ok: 'Consultar', onOk: () => App.actions.ntDetalhe(null, dup.id) }); }
    App.notas.draft = nota; App.notas.step = 'conferencia'; App.rerender();
  } catch (e) { App.notas.busy = false; App.notas.step = 'inicio'; App.rerender(); App.toast('Não foi possível ler a nota', e.message, 'warn', 'alert'); }
}
function notaCapturaInput(id) {
  const inp = document.getElementById(id); if (!inp) return;
  inp.value = ''; inp.onchange = () => { const f = inp.files[0]; if (f) notaProcessarArquivo(f); };
  inp.click();
}

Object.assign(App.actions, {
  ntFoto: () => notaCapturaInput('ntCam'),
  ntArquivo: () => notaCapturaInput('ntFile'),
  ntCancelar: () => notaReset(),
  ntAddItem: () => { App.notas.draft.itens.push({ desc: '', codigo: '', qtd: 1, unidade: 'un', vunit: 0, vtotal: 0, desconto: 0, insumoId: null, vinc: 'nenhum' }); App.rerender(); },
  ntDelItem: (el, ix) => { App.notas.draft.itens.splice(+ix, 1); App.rerender(); },
  ntVerArquivo: () => { const n = App.notas.draft; if (!n || !n.arquivoDataUrl) return App.toast('Sem pré-visualização', '', 'info', 'eye'); const img = /^data:image/.test(n.arquivoDataUrl); App.modal({ title: 'Nota original · ' + esc(n.arquivoNome || ''), size: 'wide', body: img ? `<img src="${n.arquivoDataUrl}" style="max-width:100%;border-radius:10px">` : `<iframe src="${n.arquivoDataUrl}" style="width:100%;height:70vh;border:0;border-radius:10px"></iframe>` }); },
  ntConfirmar: () => {
    const n = App.notas.draft; if (!n) return;
    // lê os campos editados da tela para dentro do rascunho
    coletarConferencia(n);
    if (n.pagamento.situacao === 'inconclusivo') return App.toast('Defina o pagamento', 'Escolha se a nota está paga ou a prazo antes de confirmar.', 'warn', 'wallet');
    if (!n.itens.length) return App.toast('Sem itens', 'Adicione ao menos um item.', 'warn', 'alert');
    const semVinc = n.itens.filter(it => !it.insumoId && it.vinc !== 'novo');
    if (semVinc.length) return App.toast('Itens sem vínculo', `${semVinc.length} item(ns) sem insumo. Vincule a um insumo ou marque "cadastrar novo".`, 'warn', 'box');
    App.confirm({ title: 'Confirmar lançamentos', text: `Vou lançar <b>${n.itens.length} item(ns)</b> no estoque com custo médio ponderado${n.pagamento.situacao === 'pendente' ? ' e criar conta(s) a pagar no financeiro' : ' (nota paga — sem conta a pagar)'}. Tudo numa única transação.`, ok: 'Confirmar', onOk: () => {
      try { confirmarNota(n, App.user().name); App.notas.step = 'inicio'; App.notas.draft = null; App.rerender(); App.dock(); App.toast('Nota lançada', `${n.fornecedor || ''} · ${fmt.brl(n.valorTotal)} · estoque e financeiro atualizados`, 'pos', 'check'); }
      catch (e) { if (e.message === 'DUPLICADA') App.toast('Nota duplicada', 'Esta nota já foi lançada.', 'warn', 'alert'); else App.toast('Falha no lançamento', e.message + ' · nada foi alterado.', 'neg', 'alert'); }
    } });
  },
  ntDetalhe: (el, id) => {
    const n = NOTAS.find(x => x.id === id); if (!n) return;
    const moves = STOCK_MOVES.filter(m => m.notaId === n.id && m.tipo === 'entrada');
    const pays = PAYABLES.filter(p => p.notaId === n.id);
    App.modal({ title: `NF ${n.numero || '—'} · ${esc(n.fornecedor || '')}`, size: 'wide', body: `
      <div class="row wrap" style="gap:8px;margin-bottom:10px">${n.status === 'lancada' ? '<span class="tag pos">Lançada</span>' : '<span class="tag neg">Estornada</span>'}${n.pago ? '<span class="tag pos">Paga à vista</span>' : (n.pagamento && n.pagamento.situacao === 'pendente' ? '<span class="tag warn">A prazo</span>' : '')}<span class="tag">${fmtDataBr(n.emissao)}</span><span class="tag">${fmt.brl(n.valorTotal)}</span><span class="dim" style="font-size:12px;align-self:center">por ${esc(n.usuario || '')}</span></div>
      <div class="table-wrap"><table class="table no-cards"><thead><tr><th>Insumo</th><th class="r">Qtd</th><th class="r">Custo un.</th><th class="r">Custo total</th></tr></thead><tbody>
        ${moves.map(m => `<tr><td>${esc(m.insumo)}</td><td class="r num">${fmt.n(m.qtd, 2)} ${m.unit}</td><td class="r num">${fmt.brl(m.custoUnit)}</td><td class="r num">${fmt.brl(m.custoTotal)}</td></tr>`).join('') || '<tr><td colspan="4" class="dim">—</td></tr>'}
      </tbody></table></div>
      ${pays.length ? `<div class="card-h" style="margin-top:14px"><h3>${ic('cash')} Financeiro</h3></div><div class="list">${pays.map(p => `<div class="li"><span class="li-ic ${p.status === 'pago' ? 'pos' : p.status === 'estornado' ? 'neg' : 'warn'}">${ic('file')}</span><div class="li-main"><b>${esc(p.name)}</b><div class="dim">vence ${p.due} · ${p.status}</div></div><b class="num">${fmt.brl(p.value)}</b></div>`).join('')}</div>` : '<p class="dim" style="font-size:12px;margin-top:12px">Sem lançamentos financeiros (nota paga à vista).</p>'}`,
      foot: `${n.arquivoDataUrl ? `<button class="btn" onclick="App.notas.draft={arquivoDataUrl:'${n.arquivoDataUrl ? '' : ''}'};" style="display:none"></button>` : ''}<button class="btn ghost" data-action="close">Fechar</button>${n.status === 'lancada' ? `<button class="btn warn" data-action="ntEstornar" data-id="${n.id}">${ic('refresh')} Estornar nota</button>` : ''}` });
  },
  ntEstornar: (el, id) => App.confirm({ title: 'Estornar nota', text: 'O estoque voltará ao saldo anterior e as contas a pagar em aberto serão canceladas. O histórico é preservado. Confirmar?', kind: 'warn', ok: 'Estornar', onOk: () => {
    try { estornarNota(id, App.user().name); App.closeOverlay(); App.rerender(); App.dock(); App.toast('Nota estornada', 'Estoque e financeiro ajustados · histórico preservado', 'pos', 'refresh'); }
    catch (e) { App.toast('Não foi possível estornar', e.message, 'warn', 'alert'); } } }),
});

// lê os inputs da tela de conferência para o rascunho (antes de confirmar)
function coletarConferencia(n) {
  const g = id => { const e = document.getElementById(id); return e ? e.value : ''; };
  n.fornecedor = g('ntForn') || n.fornecedor; n.cnpj = soNum(g('ntCnpj')); n.numero = g('ntNum'); n.serie = g('ntSerie');
  n.emissao = g('ntEmis') || n.emissao; n.valorTotal = +g('ntTot') || n.valorTotal;
  document.querySelectorAll('#view tbody tr[data-ix]').forEach(tr => {
    const it = n.itens[+tr.dataset.ix]; if (!it) return;
    tr.querySelectorAll('[data-nt]').forEach(inp => { const k = inp.dataset.nt; if (k === 'insumoId') { if (inp.value === '__novo__') { it.insumoId = null; it.novo = true; it.vinc = 'novo'; } else { it.insumoId = inp.value || null; it.novo = false; it.vinc = inp.value ? 'manual' : 'nenhum'; } } else if (['qtd', 'vunit', 'vtotal'].includes(k)) it[k] = +inp.value || 0; else it[k] = inp.value; });
    if (it.qtd && (!it.vtotal || Math.abs(it.vtotal - it.qtd * it.vunit) > 0.02) && it.vunit) it.vtotal = +(it.qtd * it.vunit).toFixed(2);
  });
  const ps = g('ntPag'); if (ps) { n.pagamento = n.pagamento || {}; n.pagamento.situacao = ps; if (ps === 'pendente' && (!n.pagamento.parcelas || n.pagamento.parcelas.length <= 1)) { n.pagamento.venc = g('ntVenc'); n.pagamento.parcelas = []; } if (ps !== 'pendente') n.pagamento.parcelas = []; }
}
// alterna o campo de vencimento conforme a situação do pagamento (sem re-render)
document.addEventListener('change', e => { if (e.target && e.target.id === 'ntPag') { const box = document.getElementById('ntPagPrazo'); if (box) box.style.display = e.target.value === 'pendente' ? '' : 'none'; } });
// arrastar-e-soltar na área inicial
document.addEventListener('dragover', e => { if (e.target.closest && e.target.closest('#ntDrop')) { e.preventDefault(); e.target.closest('#ntDrop').classList.add('sobre'); } });
document.addEventListener('drop', e => { const d = e.target.closest && e.target.closest('#ntDrop'); if (d) { e.preventDefault(); d.classList.remove('sobre'); const f = e.dataTransfer.files[0]; if (f) notaProcessarArquivo(f); } });

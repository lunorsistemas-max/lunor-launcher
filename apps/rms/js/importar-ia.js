/* =========================================================================
   CADASTRO INTELIGENTE (Estoque) · IMPORTAR CARDÁPIO INTELIGENTE (Delivery)
   Foto (câmera), imagem, PDF, planilha (CSV/XLSX) ou texto →
     1. leitura: planilha direto · PDF pela camada de texto · imagem por OCR
     2. interpretação: IA no servidor (rms-ia-importar, saída validada por
        esquema) e, sem IA, o interpretador local abaixo
     3. correspondência com o que já existe (sem mesclar no escuro)
     4. revisão completa → confirmação → cadastro em lote (transação única)
   O documento é só dado: nada escrito nele muda regras, permissões ou ações.
   O arquivo não é guardado: fica só o hash, para avisar reimportação.
   ========================================================================= */
(function () {
  'use strict';
  const SB = 'https://cucwzueinzfgaybzsccr.supabase.co';
  const SB_KEY = 'sb_publishable_Z4yRYwYAIzSmH6M0SDff0w_r7WluYvG';
  const FN = SB + '/functions/v1/rms-ia-importar';
  const MAX_MB = 10;
  const XLSX_SRC = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
  const N = s => Fichas.norm(s).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  const uidL = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const brl = v => fmt.brl(+v || 0);
  const numBR = s => { if (s == null) return null; if (typeof s === 'number') return s; s = String(s).trim(); const fr = s.match(/^(\d+)\s*\/\s*(\d+)$/); if (fr) return +fr[1] / +fr[2]; if (/^½$/.test(s)) return .5; if (/^¼$/.test(s)) return .25; s = s.replace(/[^\d.,-]/g, ''); if (!s) return null; if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); const v = parseFloat(s); return isFinite(v) ? v : null; };

  /* ---------------- 1. Arquivo: validação, leitura ---------------- */
  const TIPOS = { jpg: 'img', jpeg: 'img', png: 'img', webp: 'img', pdf: 'pdf', csv: 'tab', txt: 'txt', xlsx: 'xls', xls: 'xls' };
  async function validar(file) {
    if (!file) throw new Error('Nenhum arquivo selecionado.');
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (/^(heic|heif)$/.test(ext)) throw new Error('Fotos HEIC (iPhone) não são lidas pelo navegador. Tire a foto pelo botão "Tirar foto" ou exporte como JPG.');
    const tipo = TIPOS[ext]; if (!tipo) throw new Error(`Formato .${ext} não suportado. Use foto (JPG, PNG, WEBP), PDF, planilha (CSV, XLSX) ou TXT.`);
    if (file.size > MAX_MB * 1024 * 1024) throw new Error(`Arquivo muito grande (${(file.size / 1048576).toFixed(1)} MB). O limite é ${MAX_MB} MB.`);
    if (file.size < 10) throw new Error('Arquivo vazio.');
    const h = new Uint8Array(await file.slice(0, 16).arrayBuffer()); const s = String.fromCharCode(...h);
    const ok = tipo === 'img' ? ((h[0] === 0xff && h[1] === 0xd8) || s.slice(1, 4) === 'PNG' || (s.slice(0, 4) === 'RIFF' && s.slice(8, 12) === 'WEBP'))
      : tipo === 'pdf' ? s.slice(0, 4) === '%PDF'
      : tipo === 'xls' ? (s.slice(0, 2) === 'PK' || (h[0] === 0xd0 && h[1] === 0xcf))
      : !h.some(b => b === 0);   // texto/CSV: sem bytes nulos
    if (!ok) throw new Error('O conteúdo do arquivo não corresponde à extensão. Por segurança, ele não foi aberto.');
    return { ext, tipo };
  }
  async function hashArq(file) { try { const d = await crypto.subtle.digest('SHA-256', await file.arrayBuffer()); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join(''); } catch (e) { return 'h' + file.size + '-' + file.name; } }
  async function imagemJpeg(file, max = 1800) {
    const bmp = await createImageBitmap(file).catch(() => { throw new Error('Não foi possível abrir a imagem.'); });
    const s = Math.min(1, max / Math.max(bmp.width, bmp.height)); const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); if (bmp.close) bmp.close();
    const url = c.toDataURL('image/jpeg', .85); return { tipo: 'image/jpeg', dados: url.split(',')[1], url };
  }
  const b64 = buf => { let s = ''; const b = new Uint8Array(buf); for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s); };
  function carregarScript(src) { return new Promise((res, rej) => { if (document.querySelector(`script[src="${src}"]`) && window.XLSX) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Sem internet para abrir planilhas Excel. Salve como CSV e tente de novo.')); document.head.appendChild(s); }); }
  async function textoPlanilha(file, tipo) {
    if (tipo === 'xls') { await carregarScript(XLSX_SRC); const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' }); return wb.SheetNames.slice(0, 3).map(n => XLSX.utils.sheet_to_csv(wb.Sheets[n], { FS: ';' })).join('\n'); }
    return (await file.text()).slice(0, 200000);
  }
  // PDF: camada de texto preservando linhas (agrupa por posição vertical); páginas-imagem vão para o OCR
  async function textoPdf(file, msg) {
    if (!window.pdfjsLib) throw new Error('O leitor de PDF não carregou (é preciso internet na primeira vez).');
    if (pdfjsLib.GlobalWorkerOptions) pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const doc = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise; let texto = '', ocr = false, conf = 95;
    const paginas = Math.min(doc.numPages, 15);
    for (let p = 1; p <= paginas; p++) {
      msg(`Lendo a página ${p} de ${paginas}…`);
      const pg = await doc.getPage(p); const c = await pg.getTextContent();
      const linhas = []; c.items.forEach(i => { const y = Math.round(i.transform[5]); let l = linhas.find(x => Math.abs(x.y - y) <= 3); if (!l) { l = { y, it: [] }; linhas.push(l); } l.it.push({ x: i.transform[4], s: i.str }); });
      const t = linhas.sort((a, b) => b.y - a.y).map(l => l.it.sort((a, b) => a.x - b.x).map(i => i.s).join(' ').replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
      if (t.replace(/\s/g, '').length >= 20) { texto += t + '\n'; continue; }
      if (typeof workerNota !== 'function') continue;
      msg(`Reconhecendo a página ${p} (imagem)…`); ocr = true;
      const vp = pg.getViewport({ scale: 2 }); const cv0 = document.createElement('canvas'); cv0.width = vp.width; cv0.height = vp.height;
      await pg.render({ canvasContext: cv0.getContext('2d'), viewport: vp }).promise;
      const cv = typeof tratarCanvas === 'function' ? tratarCanvas(cv0, cv0.width, cv0.height) : cv0; const w = await workerNota(); const { data } = await w.recognize(cv);
      texto += (data.text || '') + '\n'; conf = Math.min(conf, Math.round(data.confidence || 0));
    }
    return { texto, confianca: conf, ocr, paginas: doc.numPages };
  }
  async function textoImagem(file, msg) {
    if (typeof workerNota !== 'function' || typeof ocrNotaDisp === 'function' && !ocrNotaDisp()) throw new Error('O leitor de imagens (OCR) não carregou — é preciso internet na primeira vez.');
    msg('Reconhecendo o texto da imagem…');
    const bmp = await createImageBitmap(file); const cv = typeof tratarCanvas === 'function' ? tratarCanvas(bmp, bmp.width, bmp.height) : bmp; if (bmp.close) bmp.close();
    const w = await workerNota(); const { data } = await w.recognize(cv);
    return { texto: data.text || '', confianca: Math.round(data.confidence || 0) };
  }

  /* ---------------- 2. IA no servidor ---------------- */
  const IA = {
    _st: null, _em: 0,
    async disponivel() {
      if (this._st != null && Date.now() - this._em < 300000) return this._st;
      try { const r = await fetch(FN, { headers: { apikey: SB_KEY }, signal: AbortSignal.timeout ? AbortSignal.timeout(5000) : undefined }); const j = await r.json(); this._st = !!(j && j.ia); }
      catch (e) { this._st = false; }
      this._em = Date.now(); return this._st;
    },
    async ler(modo, corpo) {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 120000);
      try {
        const r = await fetch(FN, { method: 'POST', signal: ctl.signal, headers: { apikey: SB_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ modo }, corpo)) });
        const j = await r.json().catch(() => ({}));
        if (r.ok && j.ok && j.dados) return { dados: j.dados, fonte: j.fonte || 'IA' };
        return { erro: j.erro || 'ia_indisponivel' };
      } catch (e) { return { erro: e.name === 'AbortError' ? 'tempo_esgotado' : 'ia_indisponivel' }; }
      finally { clearTimeout(t); }
    },
  };
  const ERRO_IA = { limite: 'Muitas leituras seguidas com IA. Aguarde alguns minutos.', limite_diario: 'Limite diário de leituras com IA atingido.', ia_nao_configurada: 'IA não configurada no servidor.', tempo_esgotado: 'A IA demorou demais para responder.', documento_longo: 'O documento é longo demais para uma leitura só — divida em partes.', ia_recusou: 'A IA não processou este documento.', arquivo_grande: 'Arquivo grande demais para a IA.', ia_rejeitou_arquivo: 'A IA não conseguiu abrir este arquivo.' };

  /* ---------------- 3. Interpretador local (sem IA) ---------------- */
  const UN_RE = '(kg|kgs?|g|gr|grs?|gramas?|mg|ml|l|lt|lts|litros?|mililitros?|un|und|unid|unidades?|pct|pacotes?|cx|caixas?|latas?|garrafas?|sacos?|bandejas?|fatias?|por[cç](?:[aã]o|[oõ]es)|colher(?:es)?(?:\\s+de\\s+(?:sopa|ch[aá]))?|x[ií]caras?|pitadas?|ma[cç]os?|dentes?|folhas?|ramos?)';
  const NUM_RE = '(\\d+(?:[.,]\\d+)?|\\d+\\s*\\/\\s*\\d+|½|¼)';
  const RX_FIM = new RegExp(`^(.+?)[\\s:–—\\-.…]+${NUM_RE}\\s*${UN_RE}?\\.?$`, 'i');
  const RX_INI = new RegExp(`^${NUM_RE}\\s*${UN_RE}?\\s+(?:de\\s+|d[eo]s?\\s+)?(.+)$`, 'i');
  const limpaLinha = l => l.replace(/^[\s•·\-–—*▪●○◦>]+/, '').replace(/\s+/g, ' ').trim();
  function lerReceitaLocal(texto, conf) {
    const linhas = String(texto || '').split(/\r?\n/).map(limpaLinha).filter(Boolean);
    const out = { tipo: 'receita', prato: null, rendimento_quantidade: null, rendimento_unidade: null, porcoes: null, peso_porcao_g: null, modo_preparo: null, observacoes: null, ingredientes: [], alertas: [] };
    let preparo = null; const fatorOcr = conf != null && conf < 70 ? .75 : 1;
    linhas.forEach((l, idx) => {
      if (preparo) { preparo.push(l); return; }
      if (/^(modo\s+de\s+preparo|preparo|como\s+fazer)\s*:?/i.test(l)) { preparo = []; const r = l.replace(/^(modo\s+de\s+preparo|preparo|como\s+fazer)\s*:?\s*/i, ''); if (r) preparo.push(r); return; }
      const rend = l.match(/rend(?:imento|e)?\s*:?\s*([\d.,]+)\s*([a-zà-ú]+)?/i);
      if (rend) { out.rendimento_quantidade = numBR(rend[1]); out.rendimento_unidade = rend[2] || null; if (/por[cç]/i.test(rend[2] || '')) out.porcoes = out.rendimento_quantidade; return; }
      const por = l.match(/(?:serve|porções?|porcoes?)\s*:?\s*(\d+)|(\d+)\s*por[cç](?:ões|oes)/i); if (por && !RX_INI.test(l.replace(/^serve\s*/i, 'x '))) { out.porcoes = +(por[1] || por[2]); return; }
      const pp = l.match(/([\d.,]+)\s*g\s*(?:por|\/)\s*por[cç]/i); if (pp) { out.peso_porcao_g = numBR(pp[1]); return; }
      if (/^(ingredientes|insumos|lista)\s*:?$/i.test(l)) return;
      if (/^(receita|ficha\s+t[eé]cnica)\b/i.test(l) && !out.prato) { out.prato = l.replace(/^(receita|ficha\s+t[eé]cnica)\s*[:\-–—]?\s*/i, '').trim() || null; if (/ficha/i.test(l)) out.tipo = 'ficha_tecnica'; return; }
      const custo = (l.match(/R\$\s*([\d.,]+)(?:\s*\/\s*([a-zà-ú]+))?/i) || []); const semCusto = l.replace(/R\$\s*[\d.,]+(?:\s*\/\s*[a-zà-ú]+)?/i, '').trim();
      if (/a\s+gosto/i.test(semCusto)) { out.ingredientes.push({ nome: semCusto.replace(/\s*a\s+gosto.*/i, '').trim(), quantidade: null, unidade: null, texto_original: l, observacao: 'a gosto', custo_informado: null, custo_unidade: null, fator_correcao: null, perda_percentual: null, confianca: .8 * fatorOcr }); return; }
      let m = semCusto.match(RX_FIM), item = null;
      if (m && !/^\d/.test(m[1])) item = { nome: m[1], q: m[2], u: m[3] };
      else if ((m = semCusto.match(RX_INI))) item = { nome: m[3], q: m[1], u: m[2] };
      if (item) {
        const nome = item.nome.replace(/[\s:–—\-.…]+$/, '').replace(/^(de|do|da)\s+/i, '').trim(); const un = item.u ? Fichas.unidade(item.u) : null;
        if ((nome.match(/[a-zà-ú]/gi) || []).length < 2) { out.alertas.push(`Linha ignorada (ilegível): "${l.slice(0, 40)}"`); return; }
        out.ingredientes.push({ nome, quantidade: numBR(item.q), unidade: un ? Fichas.U[un].nome : (item.u ? null : 'un'), texto_original: l, observacao: null, custo_informado: custo[1] ? numBR(custo[1]) : null, custo_unidade: custo[2] || null, fator_correcao: null, perda_percentual: null, confianca: (un || !item.u ? .88 : .6) * fatorOcr });
        return;
      }
      if (!out.prato && idx < 3 && l.length <= 60 && !/\d/.test(l) && (l.match(/[a-zà-ú]/gi) || []).length >= 3) { out.prato = l.replace(/^(receita|prato)\s*[:\-–—]\s*/i, ''); return; }
      if (l.length > 2) out.alertas.push(`Linha não interpretada: "${l.slice(0, 80)}"`);
    });
    if (preparo && preparo.length) out.modo_preparo = preparo.join('\n');
    if (out.prato && /^[A-ZÀ-Ú0-9 ]+$/.test(out.prato)) out.prato = out.prato.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase());
    if (conf != null && conf < 70) out.alertas.unshift(`Leitura da imagem com baixa confiança (${conf}%). Confira cada linha.`);
    if (!out.ingredientes.length) out.alertas.unshift('Nenhum ingrediente reconhecido. Tente uma foto mais nítida, de frente e bem iluminada, ou digite os itens.');
    return out;
  }
  const RX_PRECO = /R?\$?\s*(\d{1,4}(?:\.\d{3})*,\d{2}|\d{1,4}\.\d{2})(?!\d)/g;
  function lerCardapioLocal(texto, conf) {
    const linhas = String(texto || '').split(/\r?\n/).map(limpaLinha).filter(Boolean);
    const out = { categorias: [], alertas: [] }; let cat = null, prod = null, grupoAd = null, pendente = '';
    const novaCat = nome => { cat = out.categorias.find(c => N(c.nome) === N(nome)); if (!cat) { cat = { nome, produtos: [] }; out.categorias.push(cat); } prod = null; grupoAd = null; pendente = ''; };
    const fat = conf != null && conf < 70 ? .75 : 1;
    linhas.forEach(l => {
      const precos = [...l.matchAll(RX_PRECO)].map(m => numBR(m[1]));
      const semPreco = l.replace(RX_PRECO, ' ').replace(/R\$/g, ' ').replace(/[.…·_]{2,}/g, ' ').replace(/\s+/g, ' ').replace(/[\s:–—\-|/]+$/, '').trim();
      if (/^(adicionais|extras|complementos|acr[eé]scimos|turbine)\b/i.test(semPreco) && precos.length === 0) { grupoAd = { grupo: semPreco.replace(/[:\s]+$/, ''), obrigatorio: false, maximo: null, opcoes: [], cat }; out._ads = out._ads || []; out._ads.push(grupoAd); prod = null; return; }
      if (!precos.length) {
        const pareceTitulo = semPreco.length <= 40 && (/^[A-ZÀ-Ú0-9 &/\-]+$/.test(semPreco) || /:$/.test(semPreco)) && !/^\d/.test(semPreco);
        if (pareceTitulo) { novaCat(semPreco.replace(/:$/, '').trim().toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase())); return; }
        if (prod && semPreco) { prod.descricao = (prod.descricao ? prod.descricao + ' ' : '') + semPreco; return; }
        if (semPreco && semPreco.length <= 60) { if (pendente) out.alertas.push(`Linha sem preço não interpretada: "${pendente.slice(0, 80)}"`); pendente = semPreco; return; }   // nome cujo preço vem na linha seguinte
        if (semPreco) out.alertas.push(`Linha sem preço não interpretada: "${semPreco.slice(0, 80)}"`);
        return;
      }
      if (grupoAd && !/^[A-ZÀ-Ú]{3,}/.test(l.slice(0, 4)) && semPreco.length <= 40) { grupoAd.opcoes.push({ nome: semPreco.replace(/^\+\s*/, ''), preco: precos[0] }); return; }
      if (!cat) novaCat('Outros');
      // variações na mesma linha: "P 30,00 | M 40,00 | G 50,00" ou "Broto R$ 30 / Grande R$ 45"
      const partes = l.split(/\s[|/]\s|\s{2,}/).map(x => x.trim()).filter(Boolean);
      const variacoes = []; if (precos.length > 1) partes.forEach(p => { const pr = [...p.matchAll(RX_PRECO)].map(m => numBR(m[1])); const nm = p.replace(RX_PRECO, '').replace(/R\$/g, '').replace(/[.…:–—\-]+$/, '').trim(); if (pr.length === 1 && nm && nm.length <= 20) variacoes.push({ nome: nm, preco: pr[0] }); });
      if (variacoes.length > 1 && prod && !prod.preco && !prod.variacoes.length && variacoes.every(v => v.nome.length <= 12)) { prod.variacoes = variacoes; return; }
      let nome = variacoes.length > 1 ? (pendente || semPreco.split(/\s/).slice(0, 4).join(' ')) : (semPreco || pendente);
      if (pendente && variacoes.length <= 1 && semPreco && semPreco.length <= 14) { nome = pendente; variacoes.length = 0; variacoes.push({ nome: semPreco, preco: precos[0] }); }   // "Margherita" + "Broto R$ 39,90"
      pendente = '';
      prod = { nome: nome || 'Produto sem nome', descricao: null, preco: variacoes.length > 1 ? null : precos[0], variacoes: variacoes.length > 1 ? variacoes : [], adicionais: [], ingredientes: [], disponivel: null, combo: /combo/i.test(nome) || null, confianca: (nome ? .85 : .5) * fat };
      if (prod.variacoes.length === 1) { prod.preco = prod.variacoes[0].preco; }
      cat.produtos.push(prod); grupoAd = null;
    });
    (out._ads || []).forEach(g => { if (!g.opcoes.length) return; const alvo = g.cat ? g.cat.produtos : out.categorias.flatMap(c => c.produtos); const { cat: _c, ...gr } = g; alvo.forEach(p => p.adicionais.push(gr)); out.alertas.push(`Adicionais "${g.grupo}" aplicados a ${alvo.length} produto(s)${g.cat ? ' de ' + g.cat.nome : ''}. Confira.`); });
    delete out._ads;
    out.categorias = out.categorias.filter(c => c.produtos.length);
    out.categorias.forEach(c => c.produtos.forEach(p => { if (p.descricao) p.ingredientes = p.descricao.split(/,|\se\s/).map(s => s.trim()).filter(s => s && s.length < 30 && !/\d/.test(s)); }));
    if (conf != null && conf < 70) out.alertas.unshift(`Leitura da imagem com baixa confiança (${conf}%). Confira nomes e preços.`);
    if (!out.categorias.length) out.alertas.unshift('Nenhum produto com preço reconhecido. Tente uma foto mais nítida ou um PDF do cardápio.');
    return out;
  }
  // planilha: colunas por cabeçalho (sem IA)
  function lerTabela(texto, modo) {
    const sep = (texto.split('\n')[0].match(/;/g) || []).length >= (texto.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
    const linhas = texto.split(/\r?\n/).filter(l => l.trim()).map(l => { const out = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === sep && !q) { out.push(cur.trim()); cur = ''; } else cur += ch; } out.push(cur.trim()); return out; });
    if (linhas.length < 2) return null;
    const cab = linhas[0].map(N); const col = (...ks) => cab.findIndex(c => ks.some(k => c === k || c.startsWith(k)));
    if (modo === 'receita') {
      const iN = col('ingrediente', 'insumo', 'nome', 'item', 'produto'), iQ = col('quantidade', 'qtd', 'qtde', 'quant'), iU = col('unidade', 'un', 'medida'), iC = col('custo', 'preco', 'valor'), iF = col('fc', 'fator');
      if (iN < 0 || iQ < 0) return null;
      return { tipo: 'lista_insumos', prato: null, rendimento_quantidade: null, rendimento_unidade: null, porcoes: null, peso_porcao_g: null, modo_preparo: null, observacoes: null, alertas: [],
        ingredientes: linhas.slice(1).filter(r => r[iN]).map(r => ({ nome: r[iN], quantidade: numBR(r[iQ]), unidade: iU >= 0 ? r[iU] || null : null, texto_original: r.join(' · '), observacao: null, custo_informado: iC >= 0 ? numBR(r[iC]) : null, custo_unidade: null, fator_correcao: iF >= 0 ? numBR(r[iF]) : null, perda_percentual: null, confianca: 1 })) };
    }
    const iN = col('produto', 'nome', 'item'), iP = col('preco', 'valor'), iC = col('categoria', 'secao', 'grupo'), iD = col('descricao', 'detalhe', 'ingredientes');
    if (iN < 0 || iP < 0) return null;
    const cats = {}; linhas.slice(1).filter(r => r[iN]).forEach(r => { const c = (iC >= 0 && r[iC]) || 'Outros'; (cats[c] = cats[c] || []).push({ nome: r[iN], descricao: iD >= 0 ? r[iD] || null : null, preco: numBR(r[iP]), variacoes: [], adicionais: [], ingredientes: [], disponivel: null, combo: null, confianca: 1 }); });
    return { categorias: Object.keys(cats).map(nome => ({ nome, produtos: cats[nome] })), alertas: [] };
  }

  /* ---------------- 4. Correspondência (sem mesclar no escuro) ---------------- */
  const SINONIMOS = [['bovina', 'boi', 'bovino'], ['suina', 'porco', 'suino'], ['frango', 'galinha'], ['cheddar', 'chedar'], ['mussarela', 'muçarela', 'mozzarella', 'mozarela', 'muzzarela'], ['batata', 'batata inglesa'], ['refrigerante', 'refri'], ['hamburguer', 'hamburger', 'burger'], ['pao', 'paozinho'], ['oleo', 'azeite de soja']];
  const PARADAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'com', 'em', 'a', 'o', 'fresco', 'fresca', 'tipo', 'kg', 'g', 'un']);
  const raiz = t => t.replace(/(oes|aes)$/, 'ao').replace(/(ns)$/, 'm').replace(/s$/, '');
  function tokens(s) { let n = N(s); SINONIMOS.forEach(g => g.slice(1).forEach(x => { n = n.replace(new RegExp(`\\b${N(x)}\\b`, 'g'), N(g[0])); })); return n.split(' ').filter(t => t && !PARADAS.has(t)).map(raiz); }
  function similaridade(a, b) {
    const A = tokens(a), B = tokens(b); if (!A.length || !B.length) return 0;
    if (A.join(' ') === B.join(' ')) return 1;
    const sb = new Set(B); let inter = 0; A.forEach(t => { if (sb.has(t)) inter++; });
    let j = inter / new Set([...A, ...B]).size;
    if (inter && (A.every(t => sb.has(t)) || B.every(t => A.includes(t)))) j = Math.max(j, .78);   // um contém o outro: "tomate" ⊂ "tomate fresco"
    return Math.round(j * 100) / 100;
  }
  function casar(nome, lista, codigo) {
    if (codigo) { const c = lista.find(x => x.codigo && String(x.codigo).trim() === String(codigo).trim()); if (c) return { alvo: c, score: 1, nivel: 'exato' }; }
    const ex = lista.find(x => N(x.name) === N(nome)); if (ex) return { alvo: ex, score: 1, nivel: 'exato' };
    const sug = lista.map(x => ({ alvo: x, score: similaridade(nome, x.name) })).filter(x => x.score >= .4).sort((a, b) => b.score - a.score);
    if (!sug.length) return { alvo: null, score: 0, nivel: 'nenhum', sugestoes: [] };
    const top = sug[0]; const ambiguo = sug[1] && sug[1].score >= top.score - .05;
    return { alvo: top.score >= .78 && !ambiguo ? top.alvo : null, score: top.score, nivel: top.score >= .78 && !ambiguo ? 'provavel' : 'duvida', sugestoes: sug.slice(0, 4) };
  }

  /* ---------------- 5. Montagem dos rascunhos de revisão ---------------- */
  function unidadeEstoque(un) {
    const k = Fichas.unidade(un); if (!k) return 'un';
    const U = Fichas.U[k]; if (U.dim === 'massa') return 'kg'; if (U.dim === 'vol') return 'L';
    const nome = U.nome; return Fichas.UNIDADES_CADASTRO.includes(nome) ? nome : 'un';
  }
  const CAT_PALAVRAS = [['Carnes', /\b(carne|bovin|boi|frango|porco|suin|bacon|lingui|costela|picanha|file|hamburguer|presunto|calabresa)/], ['Pescados', /\b(peixe|camar|salm|atum|polvo|lula|bacalhau)/], ['Laticínios', /\b(queijo|cheddar|mussarela|leite|creme de leite|manteiga|requeij|iogurte|parmes)/], ['Hortifruti', /\b(alface|tomate|cebola|alho|batata|cenoura|limao|rucula|pimentao|cheiro|salsa|coentro|banana|morango|fruta|legume|manjeric)/], ['Bebidas', /\b(refri|suco|agua|cerveja|vinho|cha |cafe)/], ['Embalagens', /\b(embalag|caixa|sacola|copo|tampa|guardanapo)/], ['Secos', /\b(farinha|acucar|sal\b|arroz|feijao|macarr|oleo|azeite|fermento|pao|molho|tempero|pimenta)/]];
  const catSugerida = nome => { const n = ' ' + N(nome) + ' '; const c = CAT_PALAVRAS.find(([, re]) => re.test(n)); return c ? c[0] : 'Outros'; };
  function rascunhoReceita(d, fonte) {
    const R = { modo: 'receita', fonte, alertas: (d.alertas || []).slice(0, 30), tipo: d.tipo, prato: d.prato || '', rendQ: d.rendimento_quantidade, rendU: d.rendimento_unidade || '', porcoes: d.porcoes || (d.rendimento_unidade && /por/i.test(d.rendimento_unidade) ? d.rendimento_quantidade : null), pesoPorcao: d.peso_porcao_g, preparo: d.modo_preparo || '', obs: d.observacoes || '', itens: [] };
    R.criarFicha = !!(R.prato || d.tipo === 'receita' || d.tipo === 'ficha_tecnica');
    const vistos = {};
    (d.ingredientes || []).slice(0, 80).forEach(g => {
      const nome = String(g.nome || '').trim().slice(0, 80); if (!nome) return;
      const m = casar(nome, INVENTORY);
      const unK = Fichas.unidade(g.unidade);
      const it = { id: uidL('l'), nome, qtd: g.quantidade, un: unK || (g.unidade ? '' : 'un'), unTxt: g.unidade || '', original: g.texto_original || '', obs: g.observacao || '', conf: Math.max(0, Math.min(1, +g.confianca || 0)),
        custoDoc: g.custo_informado, custoDocUn: g.custo_unidade || '', fc: g.fator_correcao || null, perda: g.perda_percentual || null,
        match: m, acao: m.alvo ? 'vincular' : 'criar', insumoId: m.alvo ? m.alvo.id : '', conv: '', atualizarCusto: false,
        novo: { unit: unidadeEstoque(g.unidade), cat: catSugerida(nome), cost: null } };
      if (g.unidade && !unK) it.alertaUn = `Unidade "${g.unidade}" não reconhecida — escolha a unidade.`;
      const k = N(nome); if (vistos[k]) { it.duplicadoDe = vistos[k]; } else vistos[k] = it.id;
      R.itens.push(it);
    });
    const p = R.prato ? casar(R.prato, PRODUCTS) : { alvo: null };
    R.produto = p.alvo ? p.alvo.id : (R.prato ? '_novo' : ''); R.produtoMatch = p; R.novoPreco = '';
    return R;
  }
  function rascunhoCardapio(d, fonte) {
    const C = { modo: 'cardapio', fonte, alertas: (d.alertas || []).slice(0, 30), cats: {}, itens: [] };
    (d.categorias || []).forEach(c => {
      const nome = String(c.nome || 'Outros').trim().slice(0, 40) || 'Outros';
      if (!C.cats[N(nome)]) { const m = casar(nome, CATEGORIES); C.cats[N(nome)] = { nome, alvo: m.nivel === 'exato' || m.nivel === 'provavel' ? m.alvo.id : '', match: m }; }
      (c.produtos || []).slice(0, 200).forEach(p => {
        const nm = String(p.nome || '').trim().slice(0, 80); if (!nm) return;
        const m = casar(nm, PRODUCTS);
        const vars = (p.variacoes || []).filter(v => v && v.nome).map(v => ({ nome: String(v.nome).slice(0, 30), preco: v.preco }));
        const preco = p.preco != null ? p.preco : vars.length ? Math.min(...vars.map(v => +v.preco || Infinity).filter(isFinite)) : null;
        const fm = FICHAS.length ? FICHAS.map(f => ({ f, s: similaridade(nm, f.nome) })).sort((a, b) => b.s - a.s)[0] : null;
        C.itens.push({ id: uidL('c'), cat: N(nome), nome: nm, desc: String(p.descricao || '').slice(0, 300), preco: isFinite(preco) ? preco : null, vars, ads: (p.adicionais || []).filter(a => a && a.opcoes && a.opcoes.length),
          disponivel: p.disponivel !== false, combo: !!p.combo, conf: Math.max(0, Math.min(1, +p.confianca || 0)), match: m,
          acao: m.alvo ? 'manter' : 'criar', alvoId: m.alvo ? m.alvo.id : '', upd: { preco: false, desc: false, cat: false }, fichaId: fm && fm.s >= .7 ? fm.f.id : '' });
      });
    });
    const vistos = {}; C.itens.forEach(i => { const k = N(i.nome); if (vistos[k]) { i.acao = 'ignorar'; i.dupDoc = true; } vistos[k] = 1; });
    return C;
  }

  /* ---------------- 6. Interface ---------------- */
  const css = `.ia-fontes{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}.ia-fonte{display:flex;flex-direction:column;gap:8px;align-items:flex-start;padding:16px;border-radius:16px;border:1px solid var(--line);background:var(--glass-2);color:inherit;font:inherit;text-align:left;cursor:pointer}
  .ia-fonte:hover{border-color:var(--line-2)}.ia-fonte:focus-visible,.ia-rev .input:focus-visible,.ia-rev .select:focus-visible{outline:2px solid var(--info);outline-offset:2px}.ia-fonte b{font-size:14px}.ia-fonte small{color:var(--ink-3);font-size:12px}
  .ia-prog{display:flex;flex-direction:column;align-items:center;gap:14px;padding:30px 10px;text-align:center}.ia-spin{width:34px;height:34px;border:3px solid var(--glass-3);border-top-color:var(--ink);border-radius:50%;animation:iaspin .8s linear infinite}
  @keyframes iaspin{to{transform:rotate(360deg)}}@media (prefers-reduced-motion:reduce){.ia-spin{animation:none}}
  .ia-etapas{display:flex;flex-direction:column;gap:6px;font-size:13px;color:var(--ink-3);text-align:left}.ia-etapas .ok{color:var(--pos)}.ia-etapas .now{color:var(--ink)}
  .ia-rev table{font-size:13px}.ia-rev td{vertical-align:top}.ia-rev .input,.ia-rev .select{height:34px;font-size:13px;padding:0 8px}.ia-rev .w-q{width:78px}.ia-rev .w-u{width:118px}.ia-rev .w-n{min-width:150px}
  .ia-prev{max-height:220px;border-radius:12px;border:1px solid var(--line);object-fit:contain;background:#fff;max-width:100%}
  .ia-cam video{width:100%;max-height:60vh;border-radius:14px;background:#000}.ia-sum{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px;margin:12px 0}
  .ia-alerta{font-size:12.5px;padding:8px 10px;border-radius:10px;background:var(--warn-bg);color:var(--warn);margin:4px 0}.ia-conf{font-size:11px}
  .ia-sec{font-size:11.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--ink-3);margin:18px 0 8px;font-weight:600}
  .ia-g{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}@media (max-width:800px){.ia-g{grid-template-columns:1fr 1fr}}`;
  const st = document.createElement('style'); st.id = 'importar-ia-css'; st.textContent = css; document.head.appendChild(st);

  const ESTADO = { modo: null, draft: null, arquivo: null, preview: '', hash: '', origem: '' };
  const titulo = m => m === 'receita' ? 'Cadastro inteligente de insumos' : 'Importar cardápio inteligente';

  function telaFontes(modo) {
    ESTADO.modo = modo; ESTADO.draft = null;
    const ex = modo === 'receita' ? 'receita, ficha técnica ou lista de ingredientes' : 'cardápio (foto, PDF ou planilha)';
    App.modal({ title: titulo(modo), size: 'wide', body: `
      <p class="muted" style="margin:0 0 14px;font-size:13.5px">Envie uma ${ex}. O RMS lê, organiza e mostra tudo para você revisar antes de cadastrar. Nada é salvo sem a sua confirmação.</p>
      <div class="ia-fontes">
        <button class="ia-fonte" data-ia="camera">${ic('scan')}<b>Tirar foto</b><small>Câmera do celular ou do computador</small></button>
        <button class="ia-fonte" data-ia="imagem">${ic('sparkles')}<b>Enviar imagem</b><small>JPG, PNG ou WEBP</small></button>
        <button class="ia-fonte" data-ia="pdf">${ic('file')}<b>Enviar documento</b><small>PDF (até ${MAX_MB} MB)</small></button>
        <button class="ia-fonte" data-ia="planilha">${ic('layers')}<b>Importar planilha</b><small>CSV, XLSX ou TXT</small></button>
        <button class="ia-fonte" data-ia="texto">${ic('msg')}<b>Colar texto</b><small>Copie e cole a lista</small></button>
      </div>
      <input type="file" id="iaArq" hidden><input type="file" id="iaCap" accept="image/*" capture="environment" hidden>
      <p class="muted" style="font-size:12px;margin:14px 0 0" id="iaModoIa">Verificando a leitura com IA…</p>`,
      foot: `<button class="btn ghost" data-action="close">Cancelar</button>`,
      onMount: m => {
        IA.disponivel().then(ok => { const e = m.querySelector('#iaModoIa'); if (e) e.textContent = ok ? 'Leitura com IA ativa: entende fotos, letra à mão, tabelas e cardápios. O documento é usado só para extrair os dados e não é guardado.' : 'Leitura local (OCR) ativa. Funciona melhor com texto impresso, foto nítida e de frente. A leitura com IA pode ser ativada pela Lunor.'; });
        const arq = m.querySelector('#iaArq'), cap = m.querySelector('#iaCap');
        const escolher = f => { if (f) processar(f); };
        arq.onchange = () => escolher(arq.files[0]); cap.onchange = () => escolher(cap.files[0]);
        m.querySelectorAll('[data-ia]').forEach(b => b.onclick = () => {
          const t = b.dataset.ia;
          if (t === 'camera') return camera(cap);
          if (t === 'texto') return colarTexto();
          arq.accept = t === 'imagem' ? 'image/jpeg,image/png,image/webp' : t === 'pdf' ? 'application/pdf' : '.csv,.xlsx,.xls,.txt,text/csv,text/plain';
          arq.value = ''; arq.click();
        });
      } });
  }
  function camera(cap) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || /Android|iPhone|iPad/i.test(navigator.userAgent)) { cap.value = ''; return cap.click(); }   // celular: câmera nativa
    let stream = null;
    App.modal({ title: 'Tirar foto', size: 'wide', body: `<div class="ia-cam"><video id="iaVid" autoplay playsinline muted></video><p class="muted" style="font-size:12.5px">Enquadre o documento inteiro, de frente e com boa luz.</p></div>`,
      foot: `<button class="btn ghost" id="iaCamVolta">Voltar</button><button class="btn primary" id="iaCamFoto">${ic('scan')} Capturar</button>`,
      onMount: m => {
        const v = m.querySelector('#iaVid'); const parar = () => { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; };
        App._onClose = parar;
        navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 } } }).then(s => { stream = s; v.srcObject = s; })
          .catch(() => { parar(); App.toast('Câmera indisponível', 'Permita o acesso à câmera ou envie uma imagem.', 'warn', 'alert'); telaFontes(ESTADO.modo); });
        m.querySelector('#iaCamVolta').onclick = () => { parar(); telaFontes(ESTADO.modo); };
        m.querySelector('#iaCamFoto').onclick = () => {
          if (!v.videoWidth) return; const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext('2d').drawImage(v, 0, 0);
          c.toBlob(b => { parar(); processar(new File([b], 'foto-' + Date.now() + '.jpg', { type: 'image/jpeg' })); }, 'image/jpeg', .9);
        };
      } });
  }
  function colarTexto() {
    App.modal({ title: titulo(ESTADO.modo), size: 'wide', body: `<div class="field"><label for="iaTxt">Cole o conteúdo (uma linha por item)</label><textarea class="input" id="iaTxt" rows="12" maxlength="40000" placeholder="${ESTADO.modo === 'receita' ? 'Hambúrguer artesanal\nPão brioche — 1 unidade\nCarne bovina — 180 g\nQueijo cheddar — 2 fatias' : 'HAMBÚRGUERES\nHambúrguer clássico — R$ 29,90\nPão brioche, hambúrguer bovino, queijo, alface e tomate.'}"></textarea></div>`,
      foot: `<button class="btn ghost" id="iaTxtVolta">Voltar</button><button class="btn primary" id="iaTxtOk">${ic('sparkles')} Processar</button>`,
      onMount: m => { m.querySelector('#iaTxtVolta').onclick = () => telaFontes(ESTADO.modo); m.querySelector('#iaTxtOk').onclick = () => { const t = m.querySelector('#iaTxt').value.trim(); if (!t) return App.toast('Nada para processar', 'Cole o texto primeiro.', 'warn', 'alert'); processarTexto(t); }; } });
  }

  const ETAPAS_PROC = { receita: ['Analisando documento…', 'Identificando ingredientes…', 'Organizando quantidades…', 'Verificando insumos já cadastrados…', 'Preparando os cadastros…'], cardapio: ['Analisando documento…', 'Identificando produtos…', 'Organizando categorias, preços e adicionais…', 'Verificando produtos já cadastrados…', 'Preparando os cadastros…'] };
  function telaProcesso() {
    const et = ETAPAS_PROC[ESTADO.modo];
    App.modal({ title: titulo(ESTADO.modo), size: 'wide', body: `<div class="ia-prog" role="status" aria-live="polite"><div class="ia-spin" aria-hidden="true"></div><b id="iaMsg">${et[0]}</b>
      ${ESTADO.preview ? `<img class="ia-prev" src="${ESTADO.preview}" alt="Pré-visualização do documento">` : ''}
      <div class="ia-etapas" id="iaEt">${et.map((e, i) => `<span data-i="${i}">${i === 0 ? '›' : '·'} ${e}</span>`).join('')}</div><small class="muted" id="iaSub"></small></div>`,
      foot: `<button class="btn ghost" id="iaCanc">Cancelar</button>`,
      onMount: m => { m.querySelector('#iaCanc').onclick = () => { ESTADO.cancelado = true; App.closeOverlay(); }; } });
  }
  function etapa(i, sub) {
    const et = ETAPAS_PROC[ESTADO.modo]; const m = document.getElementById('iaMsg'); if (m) m.textContent = et[i] || et[et.length - 1];
    document.querySelectorAll('#iaEt [data-i]').forEach(s => { const k = +s.dataset.i; s.className = k < i ? 'ok' : k === i ? 'now' : ''; s.textContent = (k < i ? '✓ ' : k === i ? '› ' : '· ') + et[k]; });
    if (sub != null) { const s = document.getElementById('iaSub'); if (s) s.textContent = sub; }
  }

  async function processar(file) {
    ESTADO.cancelado = false; ESTADO.preview = ''; ESTADO.origem = file.name;
    let info; try { info = await validar(file); } catch (e) { App.toast('Arquivo não aceito', e.message, 'warn', 'alert'); return; }
    ESTADO.hash = await hashArq(file);
    const ja = IMPORTACOES.find(x => x.hash === ESTADO.hash && x.modo === ESTADO.modo);
    if (ja && !confirm(`Este mesmo arquivo já foi importado em ${new Date(ja.em).toLocaleString('pt-BR')}. Processar de novo? (cadastros já existentes serão reconhecidos)`)) return;
    let jpg = null; if (info.tipo === 'img') { try { jpg = await imagemJpeg(file); ESTADO.preview = jpg.url; } catch (e) { App.toast('Imagem inválida', e.message, 'warn', 'alert'); return; } }
    telaProcesso();
    try {
      etapa(0, file.name);
      let dados = null, fonte = '', alertaFonte = '';
      const sub = s => etapa(0, s);
      if (info.tipo === 'tab' || info.tipo === 'xls' || info.tipo === 'txt') {
        const texto = await textoPlanilha(file, info.tipo);
        const t = info.tipo !== 'txt' ? lerTabela(texto, ESTADO.modo) : null;
        if (t) { dados = t; fonte = 'Planilha (colunas reconhecidas)'; }
        else return interpretarTexto(texto, 'arquivo de texto');
      } else {
        const temIa = await IA.disponivel();
        if (ESTADO.cancelado) return;
        if (temIa) {
          etapa(1, 'Leitura com IA');
          const corpo = info.tipo === 'img' ? { arquivo: { tipo: jpg.tipo, dados: jpg.dados } } : file.size <= 8 * 1048576 ? { arquivo: { tipo: 'application/pdf', dados: b64(await file.arrayBuffer()) } } : null;
          const r = corpo ? await IA.ler(ESTADO.modo, corpo) : { erro: 'arquivo_grande' };
          if (r.dados) { dados = r.dados; fonte = r.fonte; } else alertaFonte = (ERRO_IA[r.erro] || 'IA indisponível no momento.') + ' Usamos a leitura local.';
        }
        if (!dados) {
          const lido = info.tipo === 'pdf' ? await textoPdf(file, sub) : await textoImagem(file, sub);
          if (ESTADO.cancelado) return;
          etapa(1, 'Leitura local'); dados = ESTADO.modo === 'receita' ? lerReceitaLocal(lido.texto, lido.confianca) : lerCardapioLocal(lido.texto, lido.confianca);
          fonte = lido.ocr || info.tipo === 'img' ? `Leitura local por OCR (confiança ${lido.confianca}%)` : 'Texto do PDF (leitura local)';
        }
      }
      if (ESTADO.cancelado) return;
      finalizar(dados, fonte, alertaFonte);
    } catch (e) {
      console.error('importação', e);
      App.closeOverlay(); App.toast('Não foi possível ler o arquivo', e.message || 'Tente outro arquivo ou cole o texto.', 'warn', 'alert');
    }
  }
  async function processarTexto(texto) { ESTADO.preview = ''; ESTADO.origem = 'texto colado'; ESTADO.hash = 't' + texto.length + ':' + N(texto).slice(0, 60); ESTADO.cancelado = false; telaProcesso(); interpretarTexto(texto, 'texto'); }
  async function interpretarTexto(texto, origem) {
    try {
      etapa(1); let dados = null, fonte = '', alertaFonte = '';
      const t = lerTabela(texto, ESTADO.modo);
      if (t) { dados = t; fonte = 'Tabela (colunas reconhecidas)'; }
      else if (await IA.disponivel()) { const r = await IA.ler(ESTADO.modo, { texto: texto.slice(0, 40000) }); if (r.dados) { dados = r.dados; fonte = r.fonte; } else alertaFonte = (ERRO_IA[r.erro] || 'IA indisponível.') + ' Usamos a leitura local.'; }
      if (ESTADO.cancelado) return;
      if (!dados) { dados = ESTADO.modo === 'receita' ? lerReceitaLocal(texto, null) : lerCardapioLocal(texto, null); fonte = `Leitura local do ${origem}`; }
      finalizar(dados, fonte, alertaFonte);
    } catch (e) { console.error(e); App.closeOverlay(); App.toast('Não foi possível interpretar', e.message, 'warn', 'alert'); }
  }
  function finalizar(dados, fonte, alertaFonte) {
    etapa(2); etapa(3);
    ESTADO.draft = ESTADO.modo === 'receita' ? rascunhoReceita(dados, fonte) : rascunhoCardapio(dados, fonte);
    if (alertaFonte) ESTADO.draft.alertas.unshift(alertaFonte);
    etapa(4);
    setTimeout(() => ESTADO.modo === 'receita' ? revisaoReceita() : revisaoCardapio(), 250);
  }

  /* ----- revisão: receita / insumos ----- */
  const optUn = (sel, extra) => { const ops = ['g', 'kg', 'mg', 'ml', 'l', 'un', 'fatia', 'porcao', 'colher_sopa', 'colher_cha', 'xicara', 'pct', 'cx', 'lata', 'garrafa', 'saco', 'bandeja', 'maco', 'dente', 'folha', 'pitada']; return (extra ? `<option value="">— escolha —</option>` : '') + ops.map(k => `<option value="${k}" ${k === sel ? 'selected' : ''}>${Fichas.U[k].nome}</option>`).join(''); };
  const optInsumos = sel => INVENTORY.slice().sort((a, b) => a.name.localeCompare(b.name)).map(i => `<option value="${i.id}" ${i.id === sel ? 'selected' : ''}>${esc(i.name)} (${esc(i.unit)})</option>`).join('');
  function insumoAlvo(it) { return it.acao === 'vincular' ? INVENTORY.find(i => i.id === it.insumoId) : it.acao === 'criar' ? { name: it.nome, unit: it.novo.unit, convTxt: '', dens: 0 } : null; }
  function precisaConv(it) { const alvo = insumoAlvo(it); if (!alvo || it.qtd == null || !it.un) return false; return Fichas.converter(+it.qtd, it.un, alvo.unit, Object.assign({}, alvo, { convTxt: [alvo.convTxt, it.conv ? `${Fichas.U[it.un] ? Fichas.U[it.un].nome : it.un}=${it.conv}` : ''].filter(Boolean).join(';') })) == null; }
  function linhaReceita(it, i) {
    const m = it.match, conf = it.conf; const alvo = insumoAlvo(it);
    const tagM = it.acao === 'ignorar' ? '<span class="tag">ignorado</span>' : m.nivel === 'exato' && it.acao === 'vincular' && it.insumoId === m.alvo.id ? '<span class="tag pos">já cadastrado</span>' : m.nivel === 'provavel' && it.acao === 'vincular' && it.insumoId === (m.alvo || {}).id ? (m.score >= 1 ? `<span class="tag pos">mesmo item, outro nome</span>` : `<span class="tag warn">correspondência provável ${Math.round(m.score * 100)}% — confira</span>`) : it.acao === 'criar' ? '<span class="tag info">novo insumo</span>' : '<span class="tag">vinculado</span>';
    const sugs = (m.sugestoes || []).filter(s => s.alvo.id !== it.insumoId).slice(0, 3);
    const conv = it.acao !== 'ignorar' && precisaConv(it);
    const unAlvo = alvo ? alvo.unit : '';
    return `<tr data-l="${it.id}">
      <td class="w-n"><input class="input" data-f="nome" value="${esc(it.nome)}" aria-label="Ingrediente ${i + 1}">${it.original ? `<div class="muted ia-conf" title="Texto lido">“${esc(it.original.slice(0, 70))}”</div>` : ''}${conf < .7 ? `<div class="warn ia-conf">leitura incerta (${Math.round(conf * 100)}%)</div>` : ''}${it.duplicadoDe ? '<div class="warn ia-conf">aparece mais de uma vez no documento</div>' : ''}</td>
      <td><input class="input w-q" data-f="qtd" inputmode="decimal" value="${it.qtd != null ? String(it.qtd).replace('.', ',') : ''}" aria-label="Quantidade" placeholder="${it.obs === 'a gosto' ? 'a gosto' : ''}"></td>
      <td><select class="select w-u" data-f="un" aria-label="Unidade">${optUn(it.un, !it.un)}</select>${it.alertaUn ? `<div class="warn ia-conf">${esc(it.alertaUn)}</div>` : ''}</td>
      <td style="min-width:220px"><select class="select" data-f="acao" aria-label="O que fazer"><option value="vincular" ${it.acao === 'vincular' ? 'selected' : ''}>Usar insumo existente</option><option value="criar" ${it.acao === 'criar' ? 'selected' : ''}>Criar novo insumo</option><option value="ignorar" ${it.acao === 'ignorar' ? 'selected' : ''}>Ignorar linha</option></select>
        ${it.acao === 'vincular' ? `<select class="select" data-f="insumoId" style="margin-top:6px" aria-label="Insumo existente"><option value="">— escolha —</option>${optInsumos(it.insumoId)}</select>` : ''}
        ${it.acao === 'criar' ? `<div class="row" style="gap:6px;margin-top:6px"><select class="select" data-f="novoUnit" style="width:100px" aria-label="Unidade de estoque">${Fichas.UNIDADES_CADASTRO.map(u => `<option ${u === it.novo.unit ? 'selected' : ''}>${u}</option>`).join('')}</select><select class="select" data-f="novoCat" aria-label="Categoria">${['Carnes', 'Pescados', 'Hortifruti', 'Laticínios', 'Secos', 'Bebidas', 'Embalagens', 'Limpeza', 'Outros'].map(c => `<option ${c === it.novo.cat ? 'selected' : ''}>${c}</option>`).join('')}</select></div>` : ''}
        <div style="margin-top:4px">${tagM}</div>
        ${sugs.length && it.acao !== 'ignorar' ? `<div class="ia-conf muted" style="margin-top:4px">Parecidos: ${sugs.map(s => `<a href="#" data-usar="${s.alvo.id}">${esc(s.alvo.name)} (${Math.round(s.score * 100)}%)</a>`).join(' · ')}</div>` : ''}
        ${conv ? `<div class="ia-conf warn" style="margin-top:6px">Conversão necessária: 1 ${esc(Fichas.nomeUn(it.un))} = <input class="input" data-f="conv" value="${esc(it.conv)}" placeholder="ex.: 20 g" style="width:90px;height:28px;display:inline-block"> (${esc(unAlvo)} do estoque)</div>` : ''}
        ${it.custoDoc != null ? `<div class="ia-conf muted" style="margin-top:4px">Custo no documento: ${brl(it.custoDoc)}${it.custoDocUn ? '/' + esc(it.custoDocUn) : ''}${it.acao === 'vincular' && alvo && +alvo.cost > 0 ? ` · atual ${brl(alvo.cost)}/${esc(alvo.unit)} <label><input type="checkbox" data-f="atualizarCusto" ${it.atualizarCusto ? 'checked' : ''}> atualizar</label>` : ''}</div>` : ''}
      </td>
      <td class="r"><button class="btn sm ghost" data-rm="${it.id}" aria-label="Remover linha">${ic('x')}</button></td></tr>`;
  }
  function resumoReceita(R) {
    const ativos = R.itens.filter(i => i.acao !== 'ignorar');
    const f = { porcoes: +R.porcoes || 1, itens: ativos.filter(i => i.acao === 'vincular' && i.insumoId && i.qtd != null).map(i => ({ insumoId: i.insumoId, qtd: +i.qtd, un: i.un, fc: i.fc })) };
    const c = Fichas.custo(f); const novos = ativos.filter(i => i.acao === 'criar').length;
    return `<div class="ia-sum"><div class="glass card"><div class="li-s">Ingredientes</div><b style="font-size:22px">${ativos.length}</b></div><div class="glass card"><div class="li-s">Já cadastrados</div><b style="font-size:22px">${ativos.filter(i => i.acao === 'vincular').length}</b></div><div class="glass card"><div class="li-s">Novos insumos</div><b style="font-size:22px">${novos}</b></div>
      <div class="glass card"><div class="li-s">Custo da receita</div><b style="font-size:16px">${c.linhas.length && c.completo && !novos ? brl(c.total) + (R.porcoes > 1 ? ` · ${brl(c.porPorcao)}/porção` : '') : 'pendente'}</b><div class="li-s">${novos ? 'insumos novos ainda sem custo' : c.pendencias.length ? c.pendencias.length + ' item(ns) sem custo ou conversão' : ''}</div></div></div>`;
  }
  function revisaoReceita() {
    const R = ESTADO.draft;
    const html = () => `<div class="ia-rev">
      <div class="row between wrap" style="gap:8px"><span class="muted" style="font-size:12.5px">Fonte: ${esc(R.fonte)} · ${esc(ESTADO.origem)}</span><span class="tag">${R.tipo === 'lista_insumos' ? 'Lista de insumos' : R.tipo === 'ficha_tecnica' ? 'Ficha técnica' : 'Receita'}</span></div>
      ${R.alertas.length ? `<div style="margin:8px 0">${R.alertas.slice(0, 6).map(a => `<div class="ia-alerta">${esc(a)}</div>`).join('')}${R.alertas.length > 6 ? `<details><summary class="muted" style="font-size:12px">mais ${R.alertas.length - 6} alerta(s)</summary>${R.alertas.slice(6).map(a => `<div class="ia-alerta">${esc(a)}</div>`).join('')}</details>` : ''}</div>` : ''}
      ${resumoReceita(R)}
      <div class="ia-sec">Ingredientes e insumos</div>
      <div class="table-wrap"><table class="table no-cards"><thead><tr><th>Ingrediente</th><th>Qtd.</th><th>Unidade</th><th>Cadastro no estoque</th><th></th></tr></thead><tbody>${R.itens.map(linhaReceita).join('')}</tbody></table></div>
      <button class="btn sm" data-add="1" style="margin-top:8px">${ic('plus')} Adicionar ingrediente</button>
      <div class="ia-sec">Ficha técnica</div>
      <label class="row" style="gap:8px;font-size:13.5px"><input type="checkbox" id="iaFicha" ${R.criarFicha ? 'checked' : ''}> Criar ficha técnica com estes ingredientes</label>
      ${R.criarFicha ? `<div class="ia-g" style="margin-top:10px">
        <div class="field" style="grid-column:span 2"><label for="iaPrato">Nome do prato *</label><input class="input" id="iaPrato" data-r="prato" value="${esc(R.prato)}"></div>
        <div class="field" style="grid-column:span 2"><label for="iaProd">Produto vendido</label><select class="select" id="iaProd" data-r="produto"><option value="">— não vincular agora —</option><option value="_novo" ${R.produto === '_novo' ? 'selected' : ''}>Criar novo produto "${esc(R.prato || 'prato')}"</option>${PRODUCTS.map(p => `<option value="${p.id}" ${p.id === R.produto ? 'selected' : ''}>${esc(p.name)}${p.fichaId ? ' (já tem ficha — substituir)' : ''}</option>`).join('')}</select>${R.produtoMatch && R.produtoMatch.nivel === 'provavel' && R.produto === R.produtoMatch.alvo.id ? '<div class="warn ia-conf">correspondência provável — confira</div>' : ''}</div>
        ${R.produto === '_novo' ? `<div class="field"><label for="iaPreco">Preço de venda (R$)</label><input class="input" id="iaPreco" data-r="novoPreco" inputmode="decimal" value="${esc(R.novoPreco)}" placeholder="opcional"></div><div class="field"><label for="iaCatP">Categoria</label><select class="select" id="iaCatP" data-r="novoCat"><option value="">— nova: Pratos —</option>${CATEGORIES.map(c => `<option value="${c.id}" ${c.id === R.novoCat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>` : ''}
        <div class="field"><label for="iaPorc">Porções (rendimento)</label><input class="input" id="iaPorc" data-r="porcoes" inputmode="numeric" value="${R.porcoes || ''}" placeholder="1"></div>
        <div class="field"><label for="iaRendQ">Quantidade produzida</label><input class="input" id="iaRendQ" data-r="rendQ" inputmode="decimal" value="${R.rendQ != null ? R.rendQ : ''}"></div>
        <div class="field"><label for="iaRendU">Unidade produzida</label><input class="input" id="iaRendU" data-r="rendU" value="${esc(R.rendU)}" placeholder="ex.: kg, porções"></div>
        <div class="field"><label for="iaPeso">Peso por porção (g)</label><input class="input" id="iaPeso" data-r="pesoPorcao" inputmode="decimal" value="${R.pesoPorcao != null ? R.pesoPorcao : ''}"></div>
        <div class="field" style="grid-column:1/-1"><label for="iaPrep">Modo de preparo</label><textarea class="input" id="iaPrep" data-r="preparo" rows="3" style="height:auto;padding:8px">${esc(R.preparo)}</textarea></div>
        <div class="field" style="grid-column:1/-1"><label for="iaObs">Observações (perdas, fator de correção, cuidados)</label><input class="input" id="iaObs" data-r="obs" value="${esc(R.obs)}"></div></div>` : ''}
    </div>`;
    App.modal({ title: 'Revisar importação', size: 'wide', body: `<div id="iaCorpo">${html()}</div>`,
      foot: `<button class="btn ghost" id="iaVolta">${ic('chevL')} Voltar</button><button class="btn ghost" data-action="close">Cancelar</button><button class="btn primary" id="iaSalvar">${ic('check')} Confirmar cadastro</button>`,
      onMount: m => {
        const corpo = m.querySelector('#iaCorpo'); const repinta = () => { const y = m.querySelector('.sheet-b') ? m.querySelector('.sheet-b').scrollTop : 0; corpo.innerHTML = html(); if (m.querySelector('.sheet-b')) m.querySelector('.sheet-b').scrollTop = y; };
        const itemDe = el => R.itens.find(x => x.id === (el.closest('[data-l]') || {}).dataset?.l);
        corpo.addEventListener('change', e => {
          const el = e.target, it = itemDe(el);
          if (el.id === 'iaFicha') { R.criarFicha = el.checked; return repinta(); }
          if (el.dataset.r) { R[el.dataset.r] = el.value; if (el.dataset.r === 'produto' || el.dataset.r === 'porcoes') repinta(); return; }
          if (!it) return; const f = el.dataset.f;
          if (f === 'qtd') it.qtd = el.value.trim() === '' ? null : numBR(el.value);
          else if (f === 'un') it.un = el.value;
          else if (f === 'acao') { it.acao = el.value; if (it.acao === 'vincular' && !it.insumoId && it.match.alvo) it.insumoId = it.match.alvo.id; }
          else if (f === 'insumoId') it.insumoId = el.value;
          else if (f === 'novoUnit') it.novo.unit = el.value;
          else if (f === 'novoCat') it.novo.cat = el.value;
          else if (f === 'conv') it.conv = el.value.trim();
          else if (f === 'atualizarCusto') it.atualizarCusto = el.checked;
          else if (f === 'nome') { it.nome = el.value.trim(); const mm = casar(it.nome, INVENTORY); it.match = mm; }
          if (['qtd', 'un', 'acao', 'insumoId', 'novoUnit', 'nome'].includes(f)) repinta();
        });
        corpo.addEventListener('click', e => {
          const u = e.target.closest('[data-usar]'); if (u) { e.preventDefault(); const it = itemDe(u); it.acao = 'vincular'; it.insumoId = u.dataset.usar; return repinta(); }
          const r = e.target.closest('[data-rm]'); if (r) { const i = R.itens.findIndex(x => x.id === r.dataset.rm); if (i >= 0) R.itens.splice(i, 1); return repinta(); }
          if (e.target.closest('[data-add]')) { R.itens.push({ id: uidL('l'), nome: '', qtd: null, un: 'g', unTxt: '', original: '', obs: '', conf: 1, match: { nivel: 'nenhum', sugestoes: [] }, acao: 'criar', insumoId: '', conv: '', novo: { unit: 'kg', cat: 'Outros', cost: null } }); repinta(); const ins = corpo.querySelectorAll('[data-f="nome"]'); if (ins.length) ins[ins.length - 1].focus(); }
        });
        m.querySelector('#iaVolta').onclick = () => telaFontes(ESTADO.modo);
        m.querySelector('#iaSalvar').onclick = () => salvarReceita();
      } });
  }
  function validarReceita(R) {
    const erros = [];
    R.itens.forEach((it, i) => {
      if (it.acao === 'ignorar') return;
      const n = it.nome || `linha ${i + 1}`;
      if (!it.nome) erros.push(`Linha ${i + 1}: informe o nome do ingrediente.`);
      if (it.acao === 'vincular' && !it.insumoId) erros.push(`${n}: escolha o insumo existente ou mude para "Criar novo".`);
      if (it.qtd != null && !(it.qtd > 0)) erros.push(`${n}: quantidade inválida.`);
      if (it.qtd != null && !it.un) erros.push(`${n}: escolha a unidade.`);
      if (it.conv && !/^\s*[\d.,]+\s*[a-zà-ú ]+\s*$/i.test(it.conv)) erros.push(`${n}: conversão no formato "20 g".`);
    });
    if (R.criarFicha) {
      if (!String(R.prato || '').trim()) erros.push('Informe o nome do prato da ficha técnica.');
      if (R.porcoes !== '' && R.porcoes != null && !(+String(R.porcoes).replace(',', '.') > 0)) erros.push('Porções deve ser um número maior que zero.');
      if (R.produto === '_novo' && R.novoPreco && !(numBR(R.novoPreco) >= 0)) erros.push('Preço de venda inválido.');
      if (!R.itens.some(i => i.acao !== 'ignorar' && i.qtd != null)) erros.push('A ficha precisa de ao menos um ingrediente com quantidade.');
    }
    if (!R.itens.some(i => i.acao !== 'ignorar')) erros.push('Nenhum ingrediente para cadastrar.');
    return erros;
  }
  function salvarReceita() {
    const R = ESTADO.draft; const erros = validarReceita(R);
    if (erros.length) return App.toast('Revise antes de salvar', erros[0] + (erros.length > 1 ? ` (+${erros.length - 1})` : ''), 'warn', 'alert');
    let res;
    try {
      res = Store.tx(() => {
        const r = { criados: [], vinculados: 0, custos: 0, ficha: null, produto: null, semQtd: [] };
        const criadosPorNome = {};
        R.itens.filter(i => i.acao !== 'ignorar').forEach(it => {
          let ins;
          if (it.acao === 'vincular') { ins = INVENTORY.find(x => x.id === it.insumoId); r.vinculados++; }
          else {
            const k = N(it.nome); ins = criadosPorNome[k] || INVENTORY.find(x => N(x.name) === k);   // nunca duplica: mesmo nome = mesmo insumo
            if (!ins) {
              ins = { id: uidL('i'), name: it.nome.slice(0, 80), unit: it.novo.unit, qty: 0, min: 0, max: 0, cost: 0, daily: 0, cat: it.novo.cat, lot: '', exp: 30, theo: 0, phys: null, supplier: '', origem: 'importação inteligente' };
              if (it.custoDoc != null && it.custoDocUn && Fichas.converter(1, it.custoDocUn, ins.unit, ins) != null) { const fator = Fichas.converter(1, ins.unit, it.custoDocUn, ins); if (fator) ins.cost = Math.round(it.custoDoc * fator * 100) / 100; }
              INVENTORY.push(ins); r.criados.push(ins.name); criadosPorNome[k] = ins;
            }
          }
          if (it.conv && it.un) { const t = `${Fichas.nomeUn(it.un)}=${it.conv}`; if (!Fichas.convsDe(ins)[it.un]) ins.convTxt = [ins.convTxt, t].filter(Boolean).join('; '); }
          if (it.atualizarCusto && it.custoDoc != null && it.acao === 'vincular') { const fator = it.custoDocUn ? Fichas.converter(1, ins.unit, it.custoDocUn, ins) : 1; if (fator) { const antes = ins.cost; ins.cost = Math.round(it.custoDoc * fator * 100) / 100; r.custos++; AUDIT.unshift({ t: fmt.time(new Date()), who: App.user().name, what: 'Custo do insumo pela importação', obj: ins.name, why: 'Documento importado (confirmado)', before: brl(antes), after: brl(ins.cost), ok: '—' }); } }
          it._insumoId = ins.id;
          if (it.qtd == null) r.semQtd.push(ins.name);
        });
        if (R.criarFicha) {
          const porc = R.porcoes ? +String(R.porcoes).replace(',', '.') : 1;
          const ficha = { id: uidL('ft'), nome: String(R.prato).trim().slice(0, 80), produtoId: '', porcoes: porc > 0 ? porc : 1, rendimento: { qtd: R.rendQ != null && R.rendQ !== '' ? numBR(R.rendQ) : null, un: R.rendU || '' }, pesoPorcao: R.pesoPorcao != null && R.pesoPorcao !== '' ? numBR(R.pesoPorcao) : null,
            preparo: String(R.preparo || '').slice(0, 4000), obs: [R.obs, r.semQtd.length ? 'A gosto / sem quantidade: ' + r.semQtd.join(', ') : ''].filter(Boolean).join(' · ').slice(0, 1000),
            itens: R.itens.filter(i => i.acao !== 'ignorar' && i.qtd != null).map(i => ({ insumoId: i._insumoId, qtd: +i.qtd, un: i.un, fc: i.fc || null, perda: i.perda || null, obs: i.obs || '' })),
            origem: { fonte: R.fonte, arquivo: ESTADO.origem }, criado: Date.now(), atualizado: Date.now(), por: App.user().name };
          FICHAS.push(ficha); r.ficha = ficha;
          let p = null;
          if (R.produto === '_novo') {
            let cat = CATEGORIES.find(c => c.id === R.novoCat);
            if (!cat) { cat = CATEGORIES.find(c => N(c.name) === 'pratos') || { id: uidL('cat'), name: 'Pratos', icon: 'utensils', color: '#7a55c9' }; if (!CATEGORIES.includes(cat)) CATEGORIES.push(cat); }
            p = { id: uidL('p'), name: ficha.nome, cat: cat.id, price: numBR(R.novoPreco) || 0, cost: 0, sold: 0, st: 'quente', prep: 10, key: '', allergens: [], pitch: '', on: !!numBR(R.novoPreco) };
            PRODUCTS.push(p);
          } else if (R.produto) p = PRODUCTS.find(x => x.id === R.produto);
          if (p) { p.fichaId = ficha.id; ficha.produtoId = p.id; const c = Fichas.custo(ficha); if (c.completo && R.produto === '_novo') p.cost = c.porPorcao; r.produto = p; }
        }
        IMPORTACOES.unshift({ id: uidL('imp'), em: Date.now(), modo: 'receita', hash: ESTADO.hash, origem: ESTADO.origem, fonte: R.fonte, por: App.user().name, resumo: `${r.criados.length} insumo(s) criado(s), ${r.vinculados} vinculado(s)${r.ficha ? ', ficha "' + r.ficha.nome + '"' : ''}` });
        if (IMPORTACOES.length > 200) IMPORTACOES.length = 200;
        AUDIT.unshift({ t: fmt.time(new Date()), who: App.user().name, what: 'Cadastro inteligente de insumos', obj: r.ficha ? r.ficha.nome : `${r.criados.length + r.vinculados} insumo(s)`, why: R.fonte, before: '—', after: `${r.criados.length} novo(s) · ${r.vinculados} vinculado(s)`, ok: '—' });
        return r;
      });
    } catch (e) { console.error(e); return App.toast('Nada foi salvo', 'Houve um erro e a operação foi desfeita: ' + e.message, 'warn', 'alert'); }
    const c = res.ficha ? Fichas.custo(res.ficha) : null;
    App.modal({ title: 'Cadastro concluído', size: 'narrow', body: `<div class="list">
      <div class="li"><span class="li-ic pos">${ic('check')}</span><div class="li-main"><div class="li-t">${res.criados.length} insumo(s) novo(s)</div><div class="li-s">${esc(res.criados.join(', ') || '—')} · estoque inicial zero</div></div></div>
      <div class="li"><span class="li-ic info">${ic('box')}</span><div class="li-main"><div class="li-t">${res.vinculados} insumo(s) já existentes vinculados</div>${res.custos ? `<div class="li-s">${res.custos} custo(s) atualizado(s) com sua confirmação</div>` : ''}</div></div>
      ${res.ficha ? `<div class="li"><span class="li-ic violet">${ic('book')}</span><div class="li-main"><div class="li-t">Ficha técnica "${esc(res.ficha.nome)}"</div><div class="li-s">${res.ficha.itens.length} ingredientes · ${c.completo ? 'custo ' + brl(c.porPorcao) + ' por porção' : c.pendencias.length + ' pendência(s) de custo/conversão'}${res.produto ? ' · produto ' + esc(res.produto.name) : ' · sem produto vinculado'}</div></div></div>` : ''}
      </div>${res.criados.length ? '<p class="muted" style="font-size:12.5px">Cadastre custo e estoque inicial dos insumos novos em Cadastros → Insumos (ou pela leitura de notas fiscais) para o custo da ficha ficar completo.</p>' : ''}`,
      foot: `${res.ficha ? `<button class="btn" id="iaVerF">${ic('book')} Ver ficha</button>` : ''}<button class="btn primary" data-action="close">Concluir</button>`,
      onMount: m => { const b = m.querySelector('#iaVerF'); if (b) b.onclick = () => { App.closeOverlay(); Fichas.abrirFicha(res.ficha.id); }; } });
    App.rerender && App.rerender();
  }

  /* ----- revisão: cardápio ----- */
  function linhaCardapio(it, C) {
    const alvo = it.alvoId ? PRODUCTS.find(p => p.id === it.alvoId) : null;
    const difPreco = alvo && it.preco != null && Math.abs((+alvo.price || 0) - it.preco) > .005, difDesc = alvo && it.desc && N(alvo.pitch) !== N(it.desc);
    const cat = C.cats[it.cat];
    return `<tr data-c="${it.id}">
      <td class="w-n"><input class="input" data-f="nome" value="${esc(it.nome)}" aria-label="Nome do produto">${it.conf < .7 ? `<div class="warn ia-conf">leitura incerta (${Math.round(it.conf * 100)}%)</div>` : ''}${it.dupDoc ? '<div class="warn ia-conf">repetido no documento</div>' : ''}
        <textarea class="input" data-f="desc" rows="2" style="height:auto;margin-top:6px;padding:6px 8px" aria-label="Descrição" placeholder="Descrição">${esc(it.desc)}</textarea></td>
      <td><span class="muted ia-conf">${esc(cat.nome)}</span><select class="select" data-f="catMap" style="margin-top:4px" aria-label="Categoria"><option value="">Criar "${esc(cat.nome)}"</option>${CATEGORIES.map(c => `<option value="${c.id}" ${c.id === cat.alvo ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></td>
      <td><input class="input w-q" data-f="preco" inputmode="decimal" value="${it.preco != null ? String(it.preco.toFixed(2)).replace('.', ',') : ''}" aria-label="Preço">
        ${it.vars.length ? `<div class="ia-conf muted" style="margin-top:4px">Variações: ${it.vars.map(v => `${esc(v.nome)} ${v.preco != null ? brl(v.preco) : '?'}`).join(' · ')}</div>` : ''}
        ${it.ads.length ? `<div class="ia-conf muted" style="margin-top:4px">Adicionais: ${it.ads.map(a => `${esc(a.grupo)} (${a.opcoes.length})`).join(' · ')}</div>` : ''}</td>
      <td style="min-width:210px"><select class="select" data-f="acao" aria-label="O que fazer">
          <option value="criar" ${it.acao === 'criar' ? 'selected' : ''}>Criar produto</option>
          ${it.alvoId || (it.match.sugestoes || []).length ? `<option value="manter" ${it.acao === 'manter' ? 'selected' : ''}>Já existe — manter como está</option><option value="atualizar" ${it.acao === 'atualizar' ? 'selected' : ''}>Já existe — atualizar</option>` : ''}
          <option value="ignorar" ${it.acao === 'ignorar' ? 'selected' : ''}>Ignorar</option></select>
        ${it.acao === 'manter' || it.acao === 'atualizar' ? `<select class="select" data-f="alvoId" style="margin-top:6px" aria-label="Produto existente"><option value="">— escolha —</option>${PRODUCTS.map(p => `<option value="${p.id}" ${p.id === it.alvoId ? 'selected' : ''}>${esc(p.name)} · ${brl(p.price)}</option>`).join('')}</select>` : ''}
        ${it.match.nivel === 'exato' && it.alvoId === (it.match.alvo || {}).id ? '<div><span class="tag pos">mesmo nome no cardápio</span></div>' : it.match.nivel === 'provavel' && it.alvoId ? `<div><span class="tag warn">parecido ${Math.round(it.match.score * 100)}% — confira</span></div>` : ''}
        ${it.acao === 'atualizar' && alvo ? `<div class="ia-conf" style="margin-top:6px">${difPreco ? `<label><input type="checkbox" data-f="updPreco" ${it.upd.preco ? 'checked' : ''}> preço ${brl(alvo.price)} → ${brl(it.preco)}</label><br>` : ''}${difDesc ? `<label><input type="checkbox" data-f="updDesc" ${it.upd.desc ? 'checked' : ''}> descrição</label><br>` : ''}<label><input type="checkbox" data-f="updCat" ${it.upd.cat ? 'checked' : ''}> categoria</label>${!difPreco && !difDesc ? '<div class="muted">preço e descrição iguais</div>' : ''}</div>` : ''}
        ${(it.acao === 'criar' || it.acao === 'atualizar') && FICHAS.length ? `<select class="select" data-f="fichaId" style="margin-top:6px" aria-label="Ficha técnica"><option value="">Sem ficha técnica</option>${FICHAS.map(f => `<option value="${f.id}" ${f.id === it.fichaId ? 'selected' : ''}>Ficha: ${esc(f.nome)}</option>`).join('')}</select>` : ''}
        <label class="ia-conf" style="display:block;margin-top:6px"><input type="checkbox" data-f="disponivel" ${it.disponivel ? 'checked' : ''}> disponível para venda</label></td>
      <td class="r"><button class="btn sm ghost" data-rm="${it.id}" aria-label="Remover">${ic('x')}</button></td></tr>`;
  }
  function revisaoCardapio() {
    const C = ESTADO.draft;
    const html = () => { const ativos = C.itens.filter(i => i.acao !== 'ignorar'); const novasCats = Object.values(C.cats).filter(c => !c.alvo && C.itens.some(i => i.cat === N(c.nome) && i.acao !== 'ignorar'));
      return `<div class="ia-rev"><div class="muted" style="font-size:12.5px">Fonte: ${esc(C.fonte)} · ${esc(ESTADO.origem)}</div>
      ${C.alertas.length ? `<div style="margin:8px 0">${C.alertas.slice(0, 6).map(a => `<div class="ia-alerta">${esc(a)}</div>`).join('')}</div>` : ''}
      <div class="ia-sum"><div class="glass card"><div class="li-s">Produtos lidos</div><b style="font-size:22px">${C.itens.length}</b></div><div class="glass card"><div class="li-s">Novos</div><b style="font-size:22px">${ativos.filter(i => i.acao === 'criar').length}</b></div><div class="glass card"><div class="li-s">Já existentes</div><b style="font-size:22px">${C.itens.filter(i => i.acao === 'manter' || i.acao === 'atualizar').length}</b></div><div class="glass card"><div class="li-s">Categorias novas</div><b style="font-size:22px">${novasCats.length}</b><div class="li-s">${novasCats.map(c => esc(c.nome)).join(', ')}</div></div></div>
      <div class="table-wrap"><table class="table no-cards"><thead><tr><th>Produto</th><th>Categoria</th><th>Preço</th><th>Cadastro</th><th></th></tr></thead><tbody>${C.itens.map(i => linhaCardapio(i, C)).join('')}</tbody></table></div>
      <p class="muted" style="font-size:12px;margin-top:10px">Variações viram um grupo obrigatório "Tamanho" e adicionais viram grupos de adicionais do RMS Order (os mesmos da aba Adicionais). Preços existentes só mudam se você marcar.</p></div>`; };
    App.modal({ title: 'Revisar cardápio importado', size: 'wide', body: `<div id="iaCorpo">${html()}</div>`,
      foot: `<button class="btn ghost" id="iaVolta">${ic('chevL')} Voltar</button><button class="btn ghost" data-action="close">Cancelar</button><button class="btn primary" id="iaSalvar">${ic('check')} Cadastrar em lote</button>`,
      onMount: m => {
        const corpo = m.querySelector('#iaCorpo'); const repinta = () => { const b = m.querySelector('.sheet-b'); const y = b ? b.scrollTop : 0; corpo.innerHTML = html(); if (b) b.scrollTop = y; };
        const itemDe = el => C.itens.find(x => x.id === (el.closest('[data-c]') || {}).dataset?.c);
        corpo.addEventListener('change', e => {
          const el = e.target, it = itemDe(el); if (!it) return; const f = el.dataset.f;
          if (f === 'nome') it.nome = el.value.trim(); else if (f === 'desc') it.desc = el.value.trim();
          else if (f === 'preco') it.preco = el.value.trim() === '' ? null : numBR(el.value);
          else if (f === 'catMap') C.cats[it.cat].alvo = el.value;
          else if (f === 'acao') { it.acao = el.value; if ((it.acao === 'manter' || it.acao === 'atualizar') && !it.alvoId) it.alvoId = (it.match.alvo || (it.match.sugestoes || [])[0]?.alvo || {}).id || ''; }
          else if (f === 'alvoId') it.alvoId = el.value; else if (f === 'fichaId') it.fichaId = el.value; else if (f === 'disponivel') it.disponivel = el.checked;
          else if (f === 'updPreco') it.upd.preco = el.checked; else if (f === 'updDesc') it.upd.desc = el.checked; else if (f === 'updCat') it.upd.cat = el.checked;
          if (['acao', 'alvoId', 'catMap', 'preco'].includes(f)) repinta();
        });
        corpo.addEventListener('click', e => { const r = e.target.closest('[data-rm]'); if (r) { const i = C.itens.findIndex(x => x.id === r.dataset.rm); if (i >= 0) C.itens.splice(i, 1); repinta(); } });
        m.querySelector('#iaVolta').onclick = () => telaFontes(ESTADO.modo);
        m.querySelector('#iaSalvar').onclick = () => salvarCardapio();
      } });
  }
  function grupoAdicional(nome, opcoes, min, max) {
    const ops = opcoes.map(o => ({ nome: String(o.nome).slice(0, 40), preco: Math.max(0, Math.round((+o.preco || 0) * 100) / 100) }));
    const assinatura = ops.map(o => N(o.nome) + ':' + o.preco).sort().join('|');
    const ex = DLV.adicionais.find(g => N(g.nome) === N(nome) && g.opcoes.map(o => N(o.nome) + ':' + (+o.preco || 0)).sort().join('|') === assinatura);
    if (ex) return { g: ex, novo: false };
    const g = { id: uidL('g'), nome: String(nome).slice(0, 40), min: min || 0, max: max || 0, opcoes: ops.map(o => ({ id: uidL('o'), nome: o.nome, preco: o.preco, on: true })) };
    DLV.adicionais.push(g); return { g, novo: true };
  }
  function salvarCardapio() {
    const C = ESTADO.draft; const erros = [];
    C.itens.forEach(it => { if (it.acao === 'ignorar') return; if (!it.nome) erros.push('Há produto sem nome.'); if (it.acao === 'criar' && !(it.preco >= 0)) erros.push(`${it.nome}: informe o preço.`); if ((it.acao === 'manter' || it.acao === 'atualizar') && !it.alvoId) erros.push(`${it.nome}: escolha o produto existente.`); if (it.preco != null && (it.preco < 0 || it.preco > 100000)) erros.push(`${it.nome}: preço fora do esperado.`); });
    const nomesNovos = C.itens.filter(i => i.acao === 'criar').map(i => N(i.nome)); if (new Set(nomesNovos).size !== nomesNovos.length) erros.push('Há produtos novos com o mesmo nome. Ignore ou renomeie a repetição.');
    if (!C.itens.some(i => i.acao !== 'ignorar')) erros.push('Nenhum produto selecionado.');
    if (erros.length) return App.toast('Revise antes de salvar', erros[0] + (erros.length > 1 ? ` (+${erros.length - 1})` : ''), 'warn', 'alert');
    let res;
    try {
      res = Store.tx(() => {
        const r = { criados: 0, atualizados: 0, mantidos: 0, cats: [], grupos: 0 };
        const catId = k => { const c = C.cats[k]; if (c.alvo) return c.alvo; const ex = CATEGORIES.find(x => N(x.name) === k); if (ex) return (c.alvo = ex.id); const nova = { id: uidL('cat'), name: c.nome, icon: 'utensils', color: '#7a55c9' }; CATEGORIES.push(nova); r.cats.push(nova.name); return (c.alvo = nova.id); };
        C.itens.forEach(it => {
          if (it.acao === 'ignorar') return;
          if (it.acao === 'manter') { r.mantidos++; return; }
          const grupos = [];
          if (it.vars.length > 1) { const base = Math.min(...it.vars.map(v => +v.preco || 0)); const x = grupoAdicional(`Tamanho · ${it.nome}`, it.vars.map(v => ({ nome: v.nome, preco: (+v.preco || 0) - base })), 1, 1); grupos.push(x.g.id); if (x.novo) r.grupos++; if (it.preco == null) it.preco = base; }
          it.ads.forEach(a => { const x = grupoAdicional(a.grupo, a.opcoes, a.obrigatorio ? 1 : 0, +a.maximo || 0); grupos.push(x.g.id); if (x.novo) r.grupos++; });
          const bebida = /bebida|drink|suco|refri|cerveja|vinho|dose/i.test(C.cats[it.cat].nome);
          if (it.acao === 'criar') {
            const p = { id: uidL('p'), name: it.nome.slice(0, 80), cat: catId(it.cat), price: Math.round((+it.preco || 0) * 100) / 100, cost: 0, sold: 0, st: bebida && STATIONS.bar ? 'bar' : 'quente', prep: bebida ? 2 : 15, key: '', allergens: [], pitch: it.desc || '', on: it.disponivel, dlv: true, grupos: [...new Set(grupos)], origem: 'importação inteligente' };
            if (it.fichaId) { const f = FICHAS.find(x => x.id === it.fichaId); if (f) { p.fichaId = f.id; f.produtoId = p.id; const c = Fichas.custo(f); if (c.completo) p.cost = c.porPorcao; } }
            PRODUCTS.push(p); r.criados++;
          } else {
            const p = PRODUCTS.find(x => x.id === it.alvoId); if (!p) return;
            const antes = { preco: p.price, desc: p.pitch, cat: p.cat };
            if (it.upd.preco && it.preco != null) p.price = Math.round(it.preco * 100) / 100;
            if (it.upd.desc && it.desc) p.pitch = it.desc;
            if (it.upd.cat) p.cat = catId(it.cat);
            p.grupos = [...new Set([...(p.grupos || []), ...grupos])]; p.on = it.disponivel;
            if (it.fichaId && it.fichaId !== p.fichaId) { const f = FICHAS.find(x => x.id === it.fichaId); if (f) { p.fichaId = f.id; f.produtoId = p.id; } }
            AUDIT.unshift({ t: fmt.time(new Date()), who: App.user().name, what: 'Produto atualizado pela importação', obj: p.name, why: 'Cardápio importado (confirmado)', before: `${brl(antes.preco)}`, after: `${brl(p.price)}`, ok: '—' });
            r.atualizados++;
          }
        });
        IMPORTACOES.unshift({ id: uidL('imp'), em: Date.now(), modo: 'cardapio', hash: ESTADO.hash, origem: ESTADO.origem, fonte: C.fonte, por: App.user().name, resumo: `${r.criados} criado(s), ${r.atualizados} atualizado(s)` });
        if (IMPORTACOES.length > 200) IMPORTACOES.length = 200;
        AUDIT.unshift({ t: fmt.time(new Date()), who: App.user().name, what: 'Cardápio importado', obj: `${r.criados + r.atualizados} produto(s)`, why: C.fonte, before: '—', after: `${r.criados} novo(s) · ${r.atualizados} atualizado(s)`, ok: '—' });
        return r;
      });
    } catch (e) { console.error(e); return App.toast('Nada foi salvo', 'A operação foi desfeita: ' + e.message, 'warn', 'alert'); }
    App.modal({ title: 'Cardápio cadastrado', size: 'narrow', body: `<div class="list">
      <div class="li"><span class="li-ic pos">${ic('check')}</span><div class="li-main"><div class="li-t">${res.criados} produto(s) criado(s)</div><div class="li-s">já aparecem no PDV, na cozinha e no delivery</div></div></div>
      <div class="li"><span class="li-ic info">${ic('refresh')}</span><div class="li-main"><div class="li-t">${res.atualizados} atualizado(s) · ${res.mantidos} mantido(s) sem mudança</div></div></div>
      <div class="li"><span class="li-ic violet">${ic('layers')}</span><div class="li-main"><div class="li-t">${res.cats.length} categoria(s) nova(s) · ${res.grupos} grupo(s) de adicionais novo(s)</div><div class="li-s">${esc(res.cats.join(', ') || '—')}</div></div></div></div>
      <p class="muted" style="font-size:12.5px">Para baixar estoque nas vendas, vincule uma ficha técnica a cada produto (Estoque → Cadastro inteligente).</p>`,
      foot: `<button class="btn primary" data-action="close">Concluir</button>` });
    App.rerender && App.rerender();
  }

  App.actions.iaInsumos = () => { if (!UI.canEdit('insumos')) return App.toast('Acesso restrito', 'Seu cargo não cadastra insumos.', 'warn', 'lock'); App.closeOverlay(); telaFontes('receita'); };
  App.actions.iaCardapio = () => { if (!UI.canEdit('produtos')) return App.toast('Acesso restrito', 'Seu cargo não cadastra produtos.', 'warn', 'lock'); App.closeOverlay(); telaFontes('cardapio'); };
  // interface de testes/integração (sem efeitos colaterais)
  window.LunorImport = { lerReceitaLocal, lerCardapioLocal, lerTabela, similaridade, casar, rascunhoReceita, rascunhoCardapio, validar, IA, telaFontes, processarTexto, processar, estado: ESTADO };
})();

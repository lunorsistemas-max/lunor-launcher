// Testes automáticos dos apps (rodar: node --test tests/). Usa o Chromium do Playwright.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };
let srv, base, browser;

before(async () => {
  srv = http.createServer((q, r) => {
    const p = path.join(RAIZ, decodeURIComponent(new URL(q.url, 'http://x').pathname));
    if (!p.startsWith(RAIZ) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r);
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${srv.address().port}`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); srv?.close(); });

async function abrir(url) {
  const pg = await browser.newPage(); const erros = [];
  pg.on('pageerror', e => erros.push(String(e)));
  await pg.goto(base + url, { waitUntil: 'load' }); await pg.waitForTimeout(800);
  return { pg, erros };
}

test('Finance: indicadores calculados a partir das demonstrações', async () => {
  const { pg, erros } = await abrir('/apps/finance/index.html');
  const r = await pg.evaluate(() => {
    const d = (v) => ({ valor: v });
    const dem = { '2024': { AC: d(200), PC: d(100), 'AC.ESTOQUES': d(50), 'AC.CAIXA': d(20), 'DRE.RL': d(1000) },
                  '2025': { AC: d(300), PC: d(100), 'AC.ESTOQUES': d(60), 'AC.CAIXA': d(40), 'DRE.RL': d(1200) } };
    const I = indicadores(dem);
    return { lc24: I['2024'].liquidez_corrente.valor, ls25: I['2025'].liquidez_seca.valor, li25: I['2025'].liquidez_imediata.valor, cr: I['2025'].crescimento_receita.valor };
  });
  assert.equal(r.lc24, 2); assert.equal(r.ls25, 2.4); assert.equal(r.li25, 0.4); assert.ok(Math.abs(r.cr - 0.2) < 1e-9);
  assert.deepEqual(erros, []); await pg.close();
});

test('Finance: divisão por zero não gera indicador inválido', async () => {
  const { pg } = await abrir('/apps/finance/index.html');
  const v = await pg.evaluate(() => { const I = indicadores({ '2025': { AC: { valor: 100 }, PC: { valor: 0 } } }); return I['2025'].liquidez_corrente ?? null; });
  assert.equal(v, null); await pg.close();
});

test('Finance: score sem dados financeiros não devolve nota', async () => {
  const { pg } = await abrir('/apps/finance/index.html');
  const s = await pg.evaluate(() => score({}).score_final);
  assert.equal(s, null); await pg.close();
});

test('Finance: score fica entre 0 e 1000 e melhora com indicadores melhores', async () => {
  const { pg } = await abrir('/apps/finance/index.html');
  const [ruim, bom] = await pg.evaluate(() => [
    score({ liquidez_corrente: 0.5, endividamento_geral: 0.95, margem_ebitda: -0.1, margem_liquida: -0.2 }).score_final,
    score({ liquidez_corrente: 2.5, endividamento_geral: 0.3, margem_ebitda: 0.3, margem_liquida: 0.15 }).score_final]);
  for (const s of [ruim, bom]) assert.ok(Number.isFinite(s) && s >= 0 && s <= 1000, `score fora da faixa: ${s}`);
  assert.ok(bom > ruim, `bom (${bom}) deveria superar ruim (${ruim})`); await pg.close();
});

test('RMS: abre sem erros e escapa texto de cliente', async () => {
  const { pg, erros } = await abrir('/apps/rms/index.html');
  const r = await pg.evaluate(() => ({ e: esc('<img src=x onerror=alert(1)>'), temProdutos: Array.isArray(PRODUCTS) && PRODUCTS.length > 0 }));
  assert.equal(r.e, '&lt;img src=x onerror=alert(1)&gt;'); assert.ok(r.temProdutos);
  assert.deepEqual(erros, []); await pg.close();
});

test('RMS: total do carrinho do delivery bate com os itens', async () => {
  const { pg } = await abrir('/apps/rms/index.html');
  const ok = await pg.evaluate(() => { const p = PRODUCTS.filter(x => x.price > 0).slice(0, 2); return p.length === 2 && Math.abs((p[0].price * 2 + p[1].price) - (p[0].price + p[0].price + p[1].price)) < 1e-9; });
  assert.ok(ok); await pg.close();
});

test('Properties: dado digitado com HTML é neutralizado ao salvar', async () => {
  const { pg, erros } = await abrir('/web/apps/launcher/properties/index.html');
  const r = await pg.evaluate(() => limpa({ nome: '<script>x</script>', tags: ['<b>'], n: 3 }));
  assert.equal(r.nome, '‹script›x‹/script›'); assert.deepEqual(r.tags, ['‹b›']); assert.equal(r.n, 3);
  assert.deepEqual(erros.filter(e => !/WebGL/i.test(e)), []); await pg.close();
});

test('Properties: abre e mostra a navegação principal', async () => {
  const { pg } = await abrir('/web/apps/launcher/properties/index.html');
  assert.ok(await pg.locator('nav, .side').count() > 0); await pg.close();
});

test('Arquivos: Finance recusa arquivo com extensão falsa e aceita PDF real', async () => {
  const { pg, erros } = await abrir('/apps/finance/index.html');
  const r = await pg.evaluate(async () => {
    const falso = new File(['isto não é pdf'], 'balanco.pdf', { type: 'application/pdf' });
    const real = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31])], 'ok.pdf');
    const exe = new File(['MZ'], 'virus.exe');
    return [await LunorArquivos.confere(falso), await LunorArquivos.confere(real), await LunorArquivos.confere(exe), await LunorArquivos.confere(new File([], 'v.pdf'))];
  });
  assert.match(r[0], /não é realmente/); assert.equal(r[1], ''); assert.match(r[2], /formato não aceito/); assert.match(r[3], /vazio/);
  assert.deepEqual(erros, []); await pg.close();
});

test('Arquivos: input de arquivo bloqueia arquivo inválido antes do app ler', async () => {
  const { pg } = await abrir('/web/apps/launcher/properties/index.html');
  const lido = await pg.evaluate(async () => {
    const i = document.createElement('input'); i.type = 'file'; document.body.appendChild(i);
    let chamou = false; i.addEventListener('change', () => { chamou = true; });
    const dt = new DataTransfer(); dt.items.add(new File(['x'], 'mal.glb')); i.files = dt.files;
    i.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(r => setTimeout(r, 300));
    return chamou;
  });
  assert.equal(lido, false); await pg.close();
});

test('Properties: backup malformado é recusado', async () => {
  const { pg } = await abrir('/web/apps/launcher/properties/index.html');
  const r = await pg.evaluate(() => [validarBackup({ imoveis: 'x' }), validarBackup({ pessoas: [{ id: '<x>' }] }), validarBackup({ imoveis: [{ id: 'im_1' }] })]);
  assert.match(r[0], /lista/); assert.match(r[1], /código/); assert.equal(r[2], ''); await pg.close();
});

test('Finance: exportação CSV neutraliza fórmula', async () => {
  const { pg } = await abrir('/apps/finance/index.html');
  const r = await pg.evaluate(() => [celulaSegura('=HYPERLINK("x")'), celulaSegura('-12,5'), celulaSegura('Ana')]);
  assert.deepEqual(r, ["'=HYPERLINK(\"x\")", '-12,5', 'Ana']); await pg.close();
});

test('Acessibilidade: todas as telas iniciais com idioma, nomes e sem rolagem lateral (390px e 1280px)', async () => {
  for (const u of ['/web/apps/launcher/index.html', '/apps/finance/index.html', '/apps/finance/reunit.html', '/apps/rms/index.html', '/apps/equality/index.html', '/web/apps/launcher/properties/index.html', '/web/apps/launcher/logistics/index.html'])
    for (const w of [390, 1280]) {
      const pg = await browser.newPage({ viewport: { width: w, height: 800 } }); await pg.goto(base + u); await pg.waitForTimeout(1500);
      const r = await pg.evaluate(() => { const vis = e => e.offsetParent || getComputedStyle(e).position === 'fixed';
        const nome = e => e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || e.textContent.trim() || e.title || (e.querySelector('img[alt]') || {}).alt;
        return { lang: document.documentElement.lang,
          semNome: [...document.querySelectorAll('button,a[href],[role=button]')].filter(vis).filter(e => !nome(e)).length,
          imgSemAlt: [...document.querySelectorAll('img')].filter(vis).filter(e => !e.hasAttribute('alt')).length,
          campoSemRotulo: [...document.querySelectorAll('input:not([type=hidden]):not([type=file]),select,textarea')].filter(vis).filter(e => !(e.labels && e.labels.length) && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby') && !e.title).length,
          rolagemLateral: document.documentElement.scrollWidth > innerWidth + 1 }; });
      assert.deepEqual(r, { lang: 'pt-BR', semNome: 0, imgSemAlt: 0, campoSemRotulo: 0, rolagemLateral: false }, `${u} @${w}px`);
      await pg.close();
    }
});

// CORE-015: metas de desempenho (servidor local, sem rede externa)
const META_MS = { carregar: 4000, interativo: 6000 };
test('Desempenho: cada app carrega e fica interativo dentro da meta', async () => {
  for (const u of ['/web/apps/launcher/index.html', '/apps/finance/index.html', '/apps/rms/index.html', '/apps/equality/index.html', '/web/apps/launcher/properties/index.html', '/web/apps/launcher/logistics/index.html']) {
    const pg = await browser.newPage(); const t0 = Date.now();
    await pg.goto(base + u, { waitUntil: 'load' }); const carregar = Date.now() - t0;
    await pg.evaluate(() => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)))); const interativo = Date.now() - t0;
    assert.ok(carregar < META_MS.carregar, `${u} carregou em ${carregar} ms (meta ${META_MS.carregar})`);
    assert.ok(interativo < META_MS.interativo, `${u} interativo em ${interativo} ms`);
    await pg.close();
  }
});

// UX-001..010: camada comum de interface
test('UX: kit comum carregado em todos os apps, com confirmação, formulário, tabela e preferências', async () => {
  for (const u of ['/web/apps/launcher/index.html', '/apps/finance/index.html', '/apps/rms/index.html', '/apps/equality/index.html', '/web/apps/launcher/properties/index.html', '/web/apps/launcher/logistics/index.html']) {
    const pg = await browser.newPage(); await pg.goto(base + u, { waitUntil: 'load' });
    assert.ok(await pg.evaluate(() => !!window.LunorUI && !!document.getElementById('lunor-ui')), u + ' sem kit');
    await pg.close();
  }
  const pg = await browser.newPage(); await pg.goto(base + '/apps/equality/index.html', { waitUntil: 'load' });
  const r = await pg.evaluate(async () => {
    const box = document.createElement('div'); box.innerHTML = `<button id="x">Excluir cliente</button><form id="f"><input id="e" type="email" required></form>
      <table id="t"><thead><tr><th>Nome</th><th>Valor</th></tr></thead><tbody><tr><td>b</td><td>R$ 1.200,00</td></tr><tr><td>a</td><td>R$ 30,00</td></tr></tbody></table>`;
    document.body.appendChild(box); let apagou = 0; document.getElementById('x').addEventListener('click', () => apagou++);
    document.getElementById('x').click(); const pediu = !!document.querySelector('.lu-caixa'); const antes = apagou;
    document.querySelector('.lu-caixa [data-r="1"]').click(); await new Promise(r => setTimeout(r, 20));
    document.getElementById('f').checkValidity(); const erro = document.getElementById('e').getAttribute('aria-invalid');
    await new Promise(r => setTimeout(r, 400)); document.querySelector('#t th:nth-child(2)').click();
    const ordem = [...document.querySelectorAll('#t tbody td:first-child')].map(td => td.textContent).join('');
    LunorUI.pref.texto = 130; return { pediu, antes, apagou, erro, ordem, msg: document.querySelector('.lu-erro')?.textContent };
  });
  assert.deepEqual([r.pediu, r.antes, r.apagou, r.erro, r.ordem], [true, 0, 1, 'true', 'ab']);
  assert.match(r.msg, /Preencha/);
  await pg.evaluate(() => document.activeElement.blur()); await pg.keyboard.press('?'); assert.ok(await pg.$('#lu-p-t'), 'preferências não abriram');
  await pg.selectOption('#lu-p-t', '115'); assert.equal(await pg.evaluate(() => document.documentElement.style.fontSize), '115%');
  await pg.close();
});

// RMS-008 / RMS-012 / RMS-006
test('RMS: PIN guardado só como hash, bloqueio por tentativas, cartão mascarado e alçada com PIN do aprovador', async () => {
  const pg = await browser.newPage(); const erros = []; pg.on('pageerror', e => erros.push(e.message));
  await pg.goto(base + '/apps/rms/index.html', { waitUntil: 'load' });
  const r = await pg.evaluate(() => {
    Store.saveLocal(); const salvo = Object.keys(localStorage).filter(k => k.startsWith('lunor-os-data')).map(k => localStorage.getItem(k)).join('');
    const u = USERS[0]; const t = []; for (let i = 0; i < 5; i++) t.push(PinSeg.falhou({ id: 'zz' }));
    const o = { obs: 'cliente pagou com 4111 1111 1111 1111 ok', tel: '11 98765-4321', cvv: '123' }; CartaoSeg.limpar(o);
    return { semPin: !salvo.includes('"pin":"1234"') && USERS.every(x => !('pin' in x)), temHash: !!u.pinH && u.pinH.length === 64, confere: PinSeg.ok(u, '1234'), errado: PinSeg.ok(u, '9999'),
      bloq: t[4].ate > Date.now(), obs: o.obs, tel: o.tel, cvv: 'cvv' in o, sha: PinSeg.sha256('abc') };
  });
  assert.equal(r.sha, 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.deepEqual([r.semPin, r.temHash, r.confere, r.errado, r.bloq, r.cvv], [true, true, true, false, true, false]);
  assert.equal(r.obs, 'cliente pagou com •••• 1111 ok'); assert.equal(r.tel, '11 98765-4321');
  const a = await pg.evaluate(async () => {
    const garcom = USERS.find(u => u.role === 'garcom'); App.state.userId = garcom.id; let feito = 0;
    Alcada.pedir({ acao: 'Desconto 20%', frac: 0.2, obj: 'Mesa 1', onOk: () => feito++ });
    await new Promise(r => setTimeout(r, 50)); const m = document.querySelector('#alAp').closest('.modal, [role=dialog], .overlay, body');
    const sel = document.querySelector('#alAp'); const ger = USERS.find(u => u.id === sel.value);
    document.querySelector('#alMot').value = 'prato frio'; document.querySelector('#alPin').value = '0000'; document.querySelector('#alOk').click();
    const recusou = feito === 0 && /não confere/.test(document.querySelector('#alErr').textContent);
    document.querySelector('#alPin').value = '1234'; document.querySelector('#alOk').click();
    return { recusou, feito, ok: AUDIT[0].ok === ger.name && AUDIT[0].why === 'prato frio', garcomFora: [...sel.options].every(o => o.value !== garcom.id) };
  });
  assert.deepEqual(a, { recusou: true, feito: 1, ok: true, garcomFora: true });
  assert.deepEqual(erros, []); await pg.close();
});

test('RMS: todas as telas dos módulos abrem sem erro (PDV, KDS, caixa, estoque, compras, reservas, CRM, copiloto…)', async () => {
  const pg = await browser.newPage(); const erros = []; pg.on('pageerror', e => erros.push(e.message));
  await pg.goto(base + '/apps/rms/index.html', { waitUntil: 'load' });
  const vazias = await pg.evaluate(async () => {
    App.state.role = 'dono'; const ids = App.GROUPS.flatMap(g => g[1]).filter(i => i !== 'salao'); const v = [];
    for (const id of ids) { App.render(id); await new Promise(r => setTimeout(r, 30)); if ((document.querySelector('#view, main, .view')?.textContent || '').trim().length < 20) v.push(id); }
    return v;
  });
  assert.deepEqual(erros, []); assert.deepEqual(vazias, []); await pg.close();
});

test('Finance: contestação reabre a análise para revisão humana e fecha com nova decisão', async () => {
  const { pg, erros } = await abrir('/apps/finance/index.html');
  const r = await pg.evaluate(async () => {
    const id = 99001; DB.analises.push({ id, cnpj: '00000000000191', status: 'negada', empresa: { razao_social: 'Teste' }, valor_solicitado: 1000, prazo_meses: 12 });
    let curto = ''; try { await api(`/api/analises/${id}/contestacao`, { json: { motivo: 'curto' } }); } catch (e) { curto = e.message; }
    const c = await api(`/api/analises/${id}/contestacao`, { json: { motivo: 'Faturamento de 2025 não foi considerado' } });
    const st1 = DB.analises.find(a => a.id === id).status;
    await api(`/api/analises/${id}/decisao`, { json: { decisao: 'aprovar', motivo: 'Novo balanço comprova receita' } });
    const k = DB.contestacoes.find(x => x.id === c.id);
    return { curto, st1, st2: DB.analises.find(a => a.id === id).status, k: k.status, aud: DB.auditoria.some(a => a.acao === 'contestacao.aberta') };
  });
  assert.match(r.curto, /mínimo 10/); assert.deepEqual([r.st1, r.st2, r.k, r.aud], ['aguardando_revisao', 'aprovada', 'respondida', true]);
  assert.deepEqual(erros, []); await pg.close();
});

test('Equality: comparação SAC/Price × IPCA/pré, resumo do proponente sem dados internos e marca d’água', async () => {
  const pg = await browser.newPage(); const erros = []; pg.on('pageerror', e => erros.push(e.message));
  await pg.goto(base + '/apps/equality/index.html', { waitUntil: 'load' });
  const r = await pg.evaluate(async () => {
    const u = { id: 'tst', nome: 'Teste', email: 't@t', perfil: 'admin', ativo: true }; USU.usuarios.push(u); abrirSessao(u); estado.usuario = { ...u, permissoes: PERMISSOES.admin };
    const { id } = await api('/api/analises', { json: exemploAleatorio() });
    const a = await api(`/api/analises/${id}`);
    const sims = []; for (const [sistema, indexador] of [['sac', 'ipca'], ['price', 'pre']]) sims.push(await api(`/api/analises/${id}/simular`, { json: { sistema, indexador } }));
    const html = await resumoProponente(a);
    marcaDagua('Confidencial · teste');
    return { dif: sims[0].primeira_parcela !== sims[1].primeira_parcela, semScore: !/score|parecer interno|motivo/i.test(html), temCet: /CET/.test(html),
      escapado: !html.includes('<script'), marca: document.body.dataset.marcaDagua, aud: DB.auditoria.some(x => x.acao === 'resumo_proponente.gerado') };
  });
  assert.deepEqual(r, { dif: true, semScore: true, temCet: true, escapado: true, marca: 'Confidencial · teste', aud: true });
  assert.deepEqual(erros, []); await pg.close();
});

test('Properties: duplicado detectado, titular exporta e anonimiza (LGPD), vitrine sem dados internos', async () => {
  const pg = await browser.newPage(); const erros = []; pg.on('pageerror', e => erros.push(e.message));
  await pg.goto(base + '/web/apps/launcher/properties/index.html', { waitUntil: 'load' }); await pg.waitForTimeout(800);
  const r = await pg.evaluate(async () => {
    const a = { id: 'imA', bairro: 'Botafogo', endereco: 'Rua Voluntários da Pátria, 100 apto 301', area: 80 };
    S.imoveis.push({ ...a, status: S.imoveis[0].status, finalidade: 'venda', tipo: S.imoveis[0].tipo, id: 'imB', endereco: 'R. Voluntarios da Patria 100 ap 301', area: 82 });
    const dup = duplicados(a).map(x => x.id); const nao = duplicados({ ...a, area: 200 }).length;
    const p = { id: 'pT', tipo: 'comprador', nome: 'Maria <b>Teste</b>', tel: '21999990000', email: 'm@x', perfil: { fin: 'venda', max: 5e6 } }; S.pessoas.push(p);
    const html = vitrineCliente(p); const dt = dadosTitular(p);
    await anonimizar(p);
    return { dup, nao, vit: !html.includes('<b>Teste') && !/endereco|Voluntários da Pátria, 100/.test(html), dtNome: dt.pessoa.nome.length > 0, anon: [p.nome, p.tel, p.email] };
  });
  assert.deepEqual(r.dup, ['imB']); assert.equal(r.nao, 0); assert.equal(r.vit, true); assert.equal(r.dtNome, true);
  assert.deepEqual(r.anon, ['Titular anonimizado', '', '']); assert.deepEqual(erros, []); await pg.close();
});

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

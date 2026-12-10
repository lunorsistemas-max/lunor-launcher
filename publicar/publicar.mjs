// Publica apps/<id> como <id>.lcx no Supabase (bucket "apps") e atualiza apps.versao.
// Formato .lcx: nonce(12) | ciphertext | tag(16), AES-256-GCM sobre um ZIP (igual a internal/lcx).
// A chave de cada app vem da tabela "chaves". Único segredo: SUPABASE_SERVICE_ROLE_KEY.
//
// Uso:
//   node publicar/publicar.mjs verificar <id>   compara apps/<id> com o .lcx que está no ar (não muda nada)
//   node publicar/publicar.mjs extrair   <id>   grava em apps/<id> o conteúdo exato do .lcx que está no ar
//   node publicar/publicar.mjs publicar  <id>   faz backup do .lcx atual e publica a versão de apps/<id>/lunor.json
import { readFileSync, writeFileSync, mkdtempSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";

const URL_SB = process.env.SUPABASE_URL || "https://cucwzueinzfgaybzsccr.supabase.co";
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const [modo, id] = process.argv.slice(2);
// Apps que não saem como pacote .lcx (Market na Vercel; Properties/Logistics embutidos no Launcher) ficam de fora.
{ const fs0 = await import("node:fs"); const m = `apps/${id}/lunor.json`;
  const canal = fs0.existsSync(m) ? (JSON.parse(fs0.readFileSync(m, "utf8")).canal || "lcx") : "lcx";
  if (canal !== "lcx") { console.log(`${id}: canal "${canal}", não é pacote .lcx; nada a ${modo}.`); process.exit(0); } }
if (!KEY) throw new Error("Falta o segredo SUPABASE_SERVICE_ROLE_KEY.");
if (!["verificar", "publicar", "extrair"].includes(modo) || !/^[a-z0-9-]+$/.test(id || "")) throw new Error("Uso: publicar.mjs verificar|publicar <id>");

// Chave antiga (JWT "eyJ...") vai também no Authorization; a nova (sb_secret_...) só no apikey.
const H = KEY.startsWith("eyJ") ? { apikey: KEY, Authorization: `Bearer ${KEY}` } : { apikey: KEY };
async function sb(path, opt = {}) {
  const r = await fetch(`${URL_SB}${path}`, { ...opt, headers: { ...H, ...(opt.headers || {}) } });
  if (!r.ok) throw new Error(`${opt.method || "GET"} ${path.split("?")[0]} → ${r.status}`);
  return r;
}
function chaveBytes(c) {
  for (const enc of ["base64", "hex"]) { const b = Buffer.from(c, enc); if (b.length === 32) return b; }
  if (Buffer.byteLength(c) === 32) return Buffer.from(c);
  throw new Error("chave do app com tamanho inválido");
}
const decifrar = (lcx, k) => { const n = lcx.subarray(0, 12), t = lcx.subarray(lcx.length - 16), c = lcx.subarray(12, lcx.length - 16);
  const d = crypto.createDecipheriv("aes-256-gcm", k, n); d.setAuthTag(t); return Buffer.concat([d.update(c), d.final()]); };
const cifrar = (zip, k) => { const n = crypto.randomBytes(12), e = crypto.createCipheriv("aes-256-gcm", k, n);
  const c = Buffer.concat([e.update(zip), e.final()]); return Buffer.concat([n, c, e.getAuthTag()]); };
function arquivos(dir) { const out = []; (function w(d) { for (const f of readdirSync(d)) { const p = join(d, f);
  if (statSync(p).isDirectory()) w(p); else if (f !== "lunor.json") out.push(relative(dir, p)); } })(dir); return out.sort(); }
const hash = (b) => crypto.createHash("sha256").update(b).digest("hex").slice(0, 16);

const dir = join("apps", id);
let meta = { versao: "" };
try { meta = JSON.parse(readFileSync(join(dir, "lunor.json"), "utf8")); } catch { if (modo !== "extrair") throw new Error(`falta ${dir}/lunor.json`); }
const [{ chave }] = await (await sb(`/rest/v1/chaves?app=eq.${id}&select=chave`)).json().then((x) => { if (!x.length) throw new Error(`sem chave para ${id}`); return x; });
const k = chaveBytes(chave);
const atual = Buffer.from(await (await sb(`/storage/v1/object/apps/${id}.lcx`)).arrayBuffer());

// Abre o pacote no ar e compara arquivo por arquivo com apps/<id>.
const tmp = mkdtempSync(join(tmpdir(), "lcx-"));
writeFileSync(join(tmp, "a.zip"), decifrar(atual, k));
execFileSync("unzip", ["-q", "-o", join(tmp, "a.zip"), "-d", join(tmp, "no-ar")]);
const noAr = new Map(arquivos(join(tmp, "no-ar")).map((f) => [f, hash(readFileSync(join(tmp, "no-ar", f)))]));
if (modo === "extrair") {
  execFileSync("rm", ["-rf", dir]); execFileSync("mkdir", ["-p", dir]);
  execFileSync("cp", ["-a", join(tmp, "no-ar") + "/.", dir]);
  writeFileSync(join(dir, "lunor.json"), JSON.stringify({ id, versao: "3.0.0" }, null, 2) + "\n");
  console.log(`${id}: ${noAr.size} arquivo(s) extraídos do pacote no ar para ${dir}`);
  process.exit(0);
}
const repo = new Map(arquivos(dir).map((f) => [f, hash(readFileSync(join(dir, f)))]));
const dif = [...new Set([...noAr.keys(), ...repo.keys()])].filter((f) => noAr.get(f) !== repo.get(f))
  .map((f) => `${!noAr.has(f) ? "novo     " : !repo.has(f) ? "removido " : "alterado "} ${f}`);
console.log(`${id}: ${dif.length ? dif.length + " diferença(s) entre o repositório e o pacote no ar" : "idêntico ao pacote no ar"}`);
dif.forEach((l) => console.log("  " + l));
if (modo === "verificar") process.exit(0);

// Publica: backup do atual, sobe o novo, atualiza a versão.
execFileSync("zip", ["-q", "-r", "-X", join(tmp, "novo.zip"), "."], { cwd: dir });
execFileSync("zip", ["-q", "-d", join(tmp, "novo.zip"), "lunor.json"]);
const novo = cifrar(readFileSync(join(tmp, "novo.zip")), k);
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
await sb(`/storage/v1/object/apps/backups/${id}-${stamp}.lcx`, { method: "POST", headers: { "content-type": "application/octet-stream" }, body: atual });
await sb(`/storage/v1/object/apps/${id}.lcx`, { method: "PUT", headers: { "content-type": "application/octet-stream", "x-upsert": "true" }, body: novo });
await sb(`/rest/v1/apps?id=eq.${id}`, { method: "PATCH", headers: { "content-type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify({ versao: meta.versao }) });
console.log(`${id} ${meta.versao} publicado (backup: apps/backups/${id}-${stamp}.lcx).`);

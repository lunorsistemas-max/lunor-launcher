/* CORE-023 / FIN-002 — guarda de arquivos: barra arquivo grande demais, vazio,
   com extensão fora da lista ou cujo conteúdo não bate com a extensão (assinatura
   "mágica"), antes de qualquer código do app ler o arquivo.
   Configuração: <script src="arquivos-seguros.js" data-max-mb="50" data-ext="pdf,xlsx,..."></script> */
(function () {
  const me = document.currentScript;
  const MAX = (+(me && me.dataset.maxMb) || 50) * 1024 * 1024;
  const EXT = ((me && me.dataset.ext) || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
  const MAGIC = {
    pdf: [[0x25, 0x50, 0x44, 0x46]], png: [[0x89, 0x50, 0x4e, 0x47]], jpg: [[0xff, 0xd8, 0xff]], jpeg: [[0xff, 0xd8, 0xff]],
    gif: [[0x47, 0x49, 0x46]], webp: [[0x52, 0x49, 0x46, 0x46]], xlsx: [[0x50, 0x4b]], docx: [[0x50, 0x4b]], zip: [[0x50, 0x4b]],
    glb: [[0x67, 0x6c, 0x54, 0x46]], xls: [[0xd0, 0xcf, 0x11, 0xe0]]
  };
  const ext = n => (String(n).toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || "";
  async function confere(f) {
    if (!f.size) return "está vazio";
    if (f.size > MAX) return `passa do limite de ${Math.round(MAX / 1048576)} MB`;
    const e = ext(f.name);
    if (EXT.length && !EXT.includes(e)) return `tem um formato não aceito (.${e || "sem extensão"})`;
    const m = MAGIC[e];
    if (m) {
      const b = new Uint8Array(await f.slice(0, 8).arrayBuffer());
      if (!m.some(sig => sig.every((x, i) => b[i] === x))) return "não é realmente um ." + e + " (conteúdo diferente da extensão)";
    }
    return "";
  }
  function avisar(msg) {
    let el = document.getElementById("lunor-arq-aviso");
    if (!el) { el = document.createElement("div"); el.id = "lunor-arq-aviso"; el.setAttribute("role", "alert");
      el.style.cssText = "position:fixed;left:50%;top:18px;transform:translateX(-50%);z-index:2147483647;max-width:90vw;padding:12px 16px;border-radius:12px;background:#1b1b1f;color:#fff;border:1px solid #555;font:500 14px/1.4 system-ui,sans-serif";
      document.body.appendChild(el); }
    el.textContent = msg; el.hidden = false; clearTimeout(el._t); el._t = setTimeout(() => { el.hidden = true; }, 6000);
  }
  async function filtra(files) { for (const f of files) { const p = await confere(f); if (p) return `O arquivo "${f.name}" ${p}.`; } return ""; }
  // input[type=file]: confere na fase de captura e, se ok, deixa o evento seguir
  document.addEventListener("change", async (ev) => {
    const t = ev.target; if (!(t instanceof HTMLInputElement) || t.type !== "file" || t._lunorOk) { if (t) t._lunorOk = false; return; }
    ev.stopImmediatePropagation();
    const erro = await filtra([...(t.files || [])]);
    if (erro) { avisar(erro); t.value = ""; return; }
    t._lunorOk = true; t.dispatchEvent(new Event("change", { bubbles: true }));
  }, true);
  document.addEventListener("drop", async (ev) => {
    const fs = [...((ev.dataTransfer && ev.dataTransfer.files) || [])]; if (!fs.length || ev._lunorOk) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    const erro = await filtra(fs); if (erro) { avisar(erro); return; }
    const dt = new DataTransfer(); fs.forEach(f => dt.items.add(f));
    const novo = new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt }); novo._lunorOk = true;
    ev.target.dispatchEvent(novo);
  }, true);
  window.LunorArquivos = { confere };
})();

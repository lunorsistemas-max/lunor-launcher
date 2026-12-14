/* LUNOR UI — camada comum de interface para todos os apps (UX-001 a UX-010).
   Não muda a identidade de cada app: só padroniza comportamento e acessibilidade.
   - tokens globais (espaço, raio, foco, sombras) em variáveis --lu-*         (UX-001)
   - atalhos iguais em todos os apps: "?" ajuda de teclado, Alt+L volta ao Launcher (UX-002)
   - foco visível e "pular para o conteúdo"                                    (UX-003)
   - faixa de offline/online e estado de carregando para fetch longos          (UX-004)
   - confirmação para ações perigosas: [data-confirmar] e botões "Excluir/Apagar" sem confirmação própria (UX-005)
   - formulários: mensagens em pt-BR, campo inválido marcado, foco no 1º erro  (UX-006)
   - tabelas: cabeçalho fixo, ordenar clicando no título, filtro rápido        (UX-007)
   - painéis: números com tendência acessível [data-kpi]                       (UX-008)
   - movimento: respeita "reduzir movimento" do sistema e preferência própria  (UX-009)
   - preferências por pessoa: tamanho do texto, alto contraste, menos movimento (UX-010) */
(function () {
  if (window.LunorUI) return;
  const APP = (document.currentScript && document.currentScript.dataset.app) || location.pathname.split("/").filter(Boolean)[0] || "app";
  const PK = "lunor_ui_pref_" + APP;
  const pref = Object.assign({ texto: 100, contraste: false, movimento: "auto" }, JSON.parse(localStorage.getItem(PK) || "{}"));
  const css = `
:root{--lu-esp-1:4px;--lu-esp-2:8px;--lu-esp-3:12px;--lu-esp-4:16px;--lu-esp-6:24px;--lu-raio:12px;--lu-raio-p:8px;
 --lu-foco:#9d97ff;--lu-perigo:#e5484d;--lu-ok:#30a46c;--lu-aviso:#f5a524;--lu-sombra:0 8px 30px rgba(0,0,0,.35);
 --lu-fundo-modal:rgba(10,10,14,.72);--lu-superficie:#17171c;--lu-texto:#f4f4f6;--lu-texto-2:#a9a9b3;--lu-borda:rgba(255,255,255,.14)}
:focus-visible{outline:2px solid var(--lu-foco)!important;outline-offset:2px}
.lu-pular{position:fixed;left:8px;top:-60px;z-index:2147483646;background:var(--lu-superficie);color:var(--lu-texto);padding:10px 14px;border-radius:var(--lu-raio-p);border:1px solid var(--lu-borda)}
.lu-pular:focus{top:8px}
.lu-faixa{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147483645;background:var(--lu-superficie);color:var(--lu-texto);border:1px solid var(--lu-borda);border-radius:var(--lu-raio);padding:10px 16px;font:500 13px/1.4 system-ui,sans-serif;box-shadow:var(--lu-sombra);max-width:92vw}
.lu-veu{position:fixed;inset:0;z-index:2147483646;background:var(--lu-fundo-modal);display:grid;place-items:center;padding:16px}
.lu-caixa{background:var(--lu-superficie);color:var(--lu-texto);border:1px solid var(--lu-borda);border-radius:var(--lu-raio);padding:20px;max-width:440px;width:100%;box-shadow:var(--lu-sombra);font:400 14px/1.5 system-ui,sans-serif}
.lu-caixa h2{font-size:17px;margin:0 0 8px}.lu-caixa p{color:var(--lu-texto-2);margin:0 0 16px}
.lu-acoes{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}
.lu-btn{border:1px solid var(--lu-borda);background:transparent;color:var(--lu-texto);border-radius:var(--lu-raio-p);padding:9px 14px;font:600 13px system-ui,sans-serif;cursor:pointer}
.lu-btn.perigo{background:var(--lu-perigo);border-color:var(--lu-perigo);color:#fff}
.lu-btn.pri{background:var(--lu-texto);color:#111}
[aria-invalid="true"]{border-color:var(--lu-perigo)!important;box-shadow:0 0 0 1px var(--lu-perigo)!important}
.lu-erro{color:var(--lu-perigo);font:500 12px/1.3 system-ui,sans-serif;margin-top:4px;display:block}
table.lu-tab thead th{position:sticky;top:0;z-index:1}
table.lu-tab thead th[aria-sort]{cursor:pointer;user-select:none}
table.lu-tab thead th[aria-sort]::after{content:" ↕";opacity:.35;font-size:.85em}
table.lu-tab thead th[aria-sort=ascending]::after{content:" ↑";opacity:.9}
table.lu-tab thead th[aria-sort=descending]::after{content:" ↓";opacity:.9}
.lu-filtro{margin:0 0 8px;padding:7px 10px;border-radius:var(--lu-raio-p);border:1px solid var(--lu-borda);background:transparent;color:inherit;font:inherit;min-width:200px}
.lu-alto-contraste{filter:contrast(1.25)}
.lu-sem-movimento *,.lu-sem-movimento *::before,.lu-sem-movimento *::after{animation-duration:.001ms!important;animation-iteration-count:1!important;transition-duration:.001ms!important;scroll-behavior:auto!important}
@media (prefers-reduced-motion: reduce){*,*::before,*::after{animation-duration:.001ms!important;animation-iteration-count:1!important;transition-duration:.001ms!important}}
[data-kpi-tendencia=sobe]::after{content:" ▲";color:var(--lu-ok)}[data-kpi-tendencia=desce]::after{content:" ▼";color:var(--lu-perigo)}`;
  const st = document.createElement("style"); st.id = "lunor-ui"; st.textContent = css; (document.head || document.documentElement).appendChild(st);

  function aplicarPref() {
    document.documentElement.style.fontSize = pref.texto === 100 ? "" : pref.texto + "%";
    document.documentElement.classList.toggle("lu-alto-contraste", !!pref.contraste);
    document.documentElement.classList.toggle("lu-sem-movimento", pref.movimento === "reduzir");
  }
  aplicarPref();
  const salvar = () => { localStorage.setItem(PK, JSON.stringify(pref)); aplicarPref(); };

  // ---- caixa de diálogo acessível (substitui confirm) ----
  function caixa({ titulo, texto, ok = "Confirmar", perigo = false, cancelar = "Cancelar", html = "" }) {
    return new Promise((res) => {
      const ant = document.activeElement; const v = document.createElement("div"); v.className = "lu-veu";
      v.innerHTML = `<div class="lu-caixa" role="alertdialog" aria-modal="true" aria-labelledby="lu-t" aria-describedby="lu-d"><h2 id="lu-t"></h2><p id="lu-d"></p>${html}<div class="lu-acoes">${cancelar ? `<button class="lu-btn" data-r="0">${cancelar}</button>` : ""}<button class="lu-btn ${perigo ? "perigo" : "pri"}" data-r="1"></button></div></div>`;
      v.querySelector("#lu-t").textContent = titulo; v.querySelector("#lu-d").textContent = texto || ""; v.querySelector('[data-r="1"]').textContent = ok;
      const fim = (r) => { v.remove(); document.removeEventListener("keydown", tecla, true); ant && ant.focus && ant.focus(); res(r); };
      const tecla = (e) => { if (e.key === "Escape") { e.stopPropagation(); fim(false); } if (e.key === "Tab") { const f = [...v.querySelectorAll("button,input,select")]; const i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); } } };
      v.addEventListener("click", (e) => { const b = e.target.closest("[data-r]"); if (b) fim(b.dataset.r === "1"); else if (e.target === v) fim(false); });
      document.addEventListener("keydown", tecla, true); document.body.appendChild(v); v.querySelector(perigo ? '[data-r="0"]' : '[data-r="1"]').focus();
    });
  }

  // ---- UX-005: ações perigosas ----
  const PERIGO = /^\s*(excluir|apagar|remover|deletar|zerar|limpar tudo|cancelar pedido|estornar|descartar)\b/i;
  document.addEventListener("click", async (e) => {
    const el = e.target.closest("button,[role=button],a"); if (!el || el.dataset.luOk === "1") return;
    const marcado = el.hasAttribute("data-confirmar");
    const txt = (el.getAttribute("aria-label") || el.textContent || "").trim();
    if (!marcado && !(PERIGO.test(txt) && !el.closest(".lu-caixa,[role=dialog],[role=alertdialog],dialog,.modal,.veu,.ovl,#overlay") && !el.hasAttribute("data-sem-confirmar"))) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const ok = await caixa({ titulo: el.dataset.confirmar || (txt.replace(/\s+/g, " ").slice(0, 60) + "?"), texto: el.dataset.confirmarTexto || "Esta ação pode não ter volta.", ok: txt.slice(0, 30) || "Confirmar", perigo: true });
    if (ok) { el.dataset.luOk = "1"; el.click(); setTimeout(() => { delete el.dataset.luOk; }, 0); }
  }, true);

  // ---- UX-006: formulários ----
  const MSG = (c) => { const v = c.validity; if (v.valueMissing) return "Preencha este campo."; if (v.typeMismatch) return c.type === "email" ? "Digite um e-mail válido." : "Formato inválido."; if (v.rangeUnderflow) return "Use um valor a partir de " + c.min + "."; if (v.rangeOverflow) return "Use um valor até " + c.max + "."; if (v.tooShort) return "Use pelo menos " + c.minLength + " caracteres."; if (v.patternMismatch) return c.title || "Formato inválido."; if (v.stepMismatch) return "Valor fora do passo permitido."; return c.validationMessage; };
  document.addEventListener("invalid", (e) => {
    const c = e.target; if (!(c instanceof HTMLElement)) return; e.preventDefault();
    c.setAttribute("aria-invalid", "true"); let s = c.nextElementSibling && c.nextElementSibling.classList && c.nextElementSibling.classList.contains("lu-erro") ? c.nextElementSibling : null;
    if (!s) { s = document.createElement("span"); s.className = "lu-erro"; s.id = "lu-erro-" + Math.random().toString(36).slice(2); c.insertAdjacentElement("afterend", s); c.setAttribute("aria-describedby", ((c.getAttribute("aria-describedby") || "") + " " + s.id).trim()); }
    s.textContent = MSG(c); s.setAttribute("role", "alert");
    const form = c.form; if (form && !form._luFoco) { form._luFoco = true; c.focus(); setTimeout(() => { form._luFoco = false; }, 50); }
  }, true);
  document.addEventListener("input", (e) => { const c = e.target; if (c.getAttribute && c.getAttribute("aria-invalid") === "true" && c.checkValidity && c.checkValidity()) { c.removeAttribute("aria-invalid"); const s = c.nextElementSibling; if (s && s.classList.contains("lu-erro")) s.textContent = ""; } }, true);

  // ---- UX-007: tabelas ----
  const valor = (t) => { const s = t.trim(); const n = s.replace(/[R$\s%]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."); const d = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/); if (d) return +new Date(d[3], d[2] - 1, d[1]); return s !== "" && !isNaN(n) ? +n : s.toLowerCase(); };
  function tabela(t) {
    if (t._lu || !t.tHead || !t.tBodies[0]) return; t._lu = true; t.classList.add("lu-tab");
    [...t.tHead.rows[0].cells].forEach((th, i) => {
      if (!th.textContent.trim()) return; th.setAttribute("aria-sort", "none"); th.tabIndex = 0;
      const ord = () => { const dir = th.getAttribute("aria-sort") === "ascending" ? "descending" : "ascending"; [...t.tHead.rows[0].cells].forEach((x) => x.hasAttribute("aria-sort") && x.setAttribute("aria-sort", "none")); th.setAttribute("aria-sort", dir);
        const b = t.tBodies[0]; const linhas = [...b.rows]; linhas.sort((a, z) => { const x = valor(a.cells[i] ? a.cells[i].textContent : ""), y = valor(z.cells[i] ? z.cells[i].textContent : ""); return (x > y ? 1 : x < y ? -1 : 0) * (dir === "ascending" ? 1 : -1); }); linhas.forEach((l) => b.appendChild(l)); };
      th.addEventListener("click", ord); th.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ord(); } });
    });
    if (t.tBodies[0].rows.length >= 15 && !t.previousElementSibling?.classList?.contains("lu-filtro")) {
      const f = document.createElement("input"); f.className = "lu-filtro"; f.type = "search"; f.placeholder = "Filtrar esta tabela…"; f.setAttribute("aria-label", "Filtrar tabela");
      f.addEventListener("input", () => { const q = f.value.toLowerCase(); [...t.tBodies[0].rows].forEach((r) => { r.hidden = q && !r.textContent.toLowerCase().includes(q); }); });
      t.insertAdjacentElement("beforebegin", f);
    }
  }
  // ---- UX-008: KPIs com tendência textual acessível ----
  function kpi(el) { if (el._lu) return; el._lu = true; const t = el.dataset.kpiTendencia; if (t && !el.getAttribute("aria-label")) el.setAttribute("aria-label", el.textContent.trim() + (t === "sobe" ? ", em alta" : t === "desce" ? ", em queda" : "")); }
  let agendado = false;
  const varrer = () => { agendado = false; document.querySelectorAll("table").forEach(tabela); document.querySelectorAll("[data-kpi-tendencia]").forEach(kpi); };
  new MutationObserver(() => { if (!agendado) { agendado = true; setTimeout(varrer, 250); } }).observe(document.documentElement, { childList: true, subtree: true });

  // ---- UX-004: offline / online ----
  let faixa;
  const rede = () => { if (!faixa) { faixa = document.createElement("div"); faixa.className = "lu-faixa"; faixa.setAttribute("role", "status"); faixa.hidden = true; document.body.appendChild(faixa); }
    if (navigator.onLine) { if (!faixa.hidden) { faixa.textContent = "Conexão restabelecida."; setTimeout(() => { faixa.hidden = true; }, 2500); } }
    else { faixa.hidden = false; faixa.textContent = "Sem internet. O que fica neste computador continua funcionando; o que depende da nuvem volta quando a conexão voltar."; } };
  addEventListener("online", rede); addEventListener("offline", rede);

  // ---- UX-002 / UX-010: atalhos e preferências iguais em todos os apps ----
  async function preferencias() {
    const html = `<div style="display:grid;gap:10px;margin-bottom:16px">
      <label>Tamanho do texto <select id="lu-p-t">${[90, 100, 115, 130].map((n) => `<option value="${n}" ${pref.texto === n ? "selected" : ""}>${n}%</option>`).join("")}</select></label>
      <label><input type="checkbox" id="lu-p-c" ${pref.contraste ? "checked" : ""}> Alto contraste</label>
      <label><input type="checkbox" id="lu-p-m" ${pref.movimento === "reduzir" ? "checked" : ""}> Reduzir animações</label>
      <p style="margin:0">Atalhos em todos os sistemas LUNOR: <b>?</b> esta janela · <b>Alt+L</b> voltar ao Launcher · <b>Esc</b> fechar janelas.</p></div>`;
    const p = caixa({ titulo: "Preferências e atalhos", texto: "Valem só para você, neste sistema.", ok: "Fechar", cancelar: "", html });
    setTimeout(() => { const t = document.getElementById("lu-p-t"), c = document.getElementById("lu-p-c"), m = document.getElementById("lu-p-m"); if (!t) return;
      t.onchange = () => { pref.texto = +t.value; salvar(); }; c.onchange = () => { pref.contraste = c.checked; salvar(); }; m.onchange = () => { pref.movimento = m.checked ? "reduzir" : "auto"; salvar(); }; }, 0);
    return p;
  }
  document.addEventListener("keydown", (e) => {
    const alvo = e.target; const digitando = alvo && (alvo.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName));
    if (e.key === "?" && !digitando && !e.ctrlKey && !e.metaKey) { e.preventDefault(); preferencias(); }
    if (e.altKey && (e.key === "l" || e.key === "L")) { e.preventDefault(); try { location.href = "http://127.0.0.1:47830/"; } catch (x) {} }
  });

  // ---- UX-003: pular para o conteúdo ----
  function pular() { const alvo = document.querySelector("main,[role=main],#app,#root,.main,.conteudo"); if (!alvo || document.querySelector(".lu-pular")) return;
    if (!alvo.id) alvo.id = "lu-conteudo"; alvo.tabIndex = alvo.tabIndex >= 0 ? alvo.tabIndex : -1;
    const a = document.createElement("a"); a.className = "lu-pular"; a.href = "#" + alvo.id; a.textContent = "Pular para o conteúdo"; document.body.prepend(a); }

  const iniciar = () => { varrer(); rede(); pular(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
  window.LunorUI = { caixa, preferencias, pref, valor };
})();

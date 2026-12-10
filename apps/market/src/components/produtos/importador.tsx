"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, Loader2, RotateCcw } from "lucide-react";
import { importarProdutosAcao, validarImportacaoAcao } from "@/server/acoes-produtos";
import {
  CAMPOS_IMPORTACAO, MAX_LINHAS, sugerirMapeamento,
  type LinhaEntrada, type PoliticaImportacao, type Relatorio, type Validacao,
} from "@/domain/importacao";
import { botao, cn, Selo } from "@/components/ui/basicos";

type Planilha = { nomeArquivo: string; cabecalhos: string[]; linhas: string[][] };

// ------------------------------------------------------------ leitura

/** CSV com separador detectado (; , ou tab) e aspas. */
function lerCsv(texto: string): string[][] {
  const t = texto.replace(/^﻿/, "");
  const primeira = t.split(/\r?\n/, 1)[0] ?? "";
  const sep = [";", ",", "\t"].sort((a, b) => primeira.split(b).length - primeira.split(a).length)[0];
  const linhas: string[][] = [];
  let campo = "", linha: string[] = [], aspas = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (aspas) {
      if (ch === '"' && t[i + 1] === '"') { campo += '"'; i++; }
      else if (ch === '"') aspas = false;
      else campo += ch;
    } else if (ch === '"') aspas = true;
    else if (ch === sep) { linha.push(campo); campo = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && t[i + 1] === "\n") i++;
      linha.push(campo); linhas.push(linha); linha = []; campo = "";
    } else campo += ch;
  }
  if (campo !== "" || linha.length) { linha.push(campo); linhas.push(linha); }
  return linhas.filter((l) => l.some((c) => c.trim() !== ""));
}

async function lerArquivo(f: File): Promise<Planilha> {
  const nome = f.name.toLowerCase();
  let linhas: string[][];
  if (nome.endsWith(".xlsx")) {
    // Lê a primeira aba (biblioteca carregada só quando necessário).
    const { readSheet } = await import("read-excel-file/browser");
    const matriz = (await readSheet(f)) as unknown[][];
    linhas = matriz.map((r) => r.map((c) => (c === null || c === undefined ? "" : c instanceof Date ? c.toISOString().slice(0, 10) : String(c))));
    linhas = linhas.filter((l) => l.some((c) => c.trim() !== ""));
  } else if (nome.endsWith(".csv") || nome.endsWith(".txt")) {
    const buf = await f.arrayBuffer();
    let texto = new TextDecoder("utf-8").decode(buf);
    // CSV salvo pelo Excel em português costuma vir em Windows-1252.
    if (texto.includes("�")) texto = new TextDecoder("windows-1252").decode(buf);
    linhas = lerCsv(texto);
  } else {
    throw new Error("Use um arquivo .xlsx ou .csv. Arquivos .xls antigos: abra no Excel e salve como .xlsx.");
  }
  if (linhas.length < 2) throw new Error("A planilha precisa ter o cabeçalho na primeira linha e ao menos um produto.");
  if (linhas.length - 1 > MAX_LINHAS) throw new Error(`A planilha tem ${linhas.length - 1} linhas. O máximo por importação é ${MAX_LINHAS}.`);
  const [cab, ...resto] = linhas;
  return { nomeArquivo: f.name, cabecalhos: cab.map((c, i) => c.trim() || `Coluna ${i + 1}`), linhas: resto };
}

// ------------------------------------------------------------ componente

type Etapa = "arquivo" | "mapear" | "previa" | "relatorio";
const ETAPAS: [Etapa, string][] = [["arquivo", "Arquivo"], ["mapear", "Colunas"], ["previa", "Prévia e erros"], ["relatorio", "Relatório"]];
const campoCss = "h-9 w-full rounded-lg border border-border-strong bg-[var(--campo-input)] px-2.5 text-sm text-text focus:border-accent focus:outline-none";

export function Importador() {
  const [etapa, setEtapa] = useState<Etapa>("arquivo");
  const [planilha, setPlanilha] = useState<Planilha | null>(null);
  const [mapa, setMapa] = useState<Record<number, string>>({});
  const [validacao, setValidacao] = useState<Validacao | null>(null);
  const [politica, setPolitica] = useState<PoliticaImportacao>({ lote: "validos", existentes: "ignorar" });
  const [relatorio, setRelatorio] = useState<Relatorio | null>(null);
  const [bloqueio, setBloqueio] = useState<Relatorio["falhas"] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<"todos" | "erro" | "novo" | "existente">("todos");
  const [pendente, iniciar] = useTransition();

  const linhasMapeadas = useMemo<LinhaEntrada[]>(() => {
    if (!planilha) return [];
    return planilha.linhas.map((l) => {
      const o: LinhaEntrada = {};
      Object.entries(mapa).forEach(([i, chave]) => { if (chave) o[chave] = l[Number(i)] ?? ""; });
      return o;
    });
  }, [planilha, mapa]);

  const nomeMapeado = Object.values(mapa).includes("nome");
  const reiniciar = () => { setEtapa("arquivo"); setPlanilha(null); setValidacao(null); setRelatorio(null); setBloqueio(null); setErro(null); };

  const escolher = async (f: File | undefined) => {
    if (!f) return;
    setErro(null);
    try {
      const p = await lerArquivo(f);
      setPlanilha(p);
      setMapa(sugerirMapeamento(p.cabecalhos));
      setEtapa("mapear");
    } catch (e) {
      setErro((e as Error).message);
    }
  };

  const validar = () => iniciar(async () => {
    setErro(null);
    const r = await validarImportacaoAcao(linhasMapeadas);
    if (r.erro || !r.validacao) return setErro(r.erro ?? "Falha ao validar.");
    setValidacao(r.validacao);
    setFiltro(r.validacao.resumo.erros ? "erro" : "todos");
    setEtapa("previa");
  });

  const importar = () => iniciar(async () => {
    setErro(null);
    setBloqueio(null);
    const r = await importarProdutosAcao(linhasMapeadas, politica);
    if (r.bloqueio) { setBloqueio(r.bloqueio); return setErro(r.erro ?? null); }
    if (r.erro || !r.relatorio) return setErro(r.erro ?? "Falha na importação.");
    setRelatorio(r.relatorio);
    setEtapa("relatorio");
  });

  const baixarRelatorio = () => {
    if (!relatorio) return;
    const cel = (v: string) => `"${v.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;
    const linhas = [
      ["Linha", "Produto", "Erros"].map(cel).join(";"),
      ...relatorio.falhas.map((f) => [String(f.linha), cel(f.nome), cel(f.erros.join(" | "))].join(";")),
    ];
    const url = URL.createObjectURL(new Blob(["﻿" + linhas.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "relatorio-importacao.csv" });
    a.click();
    URL.revokeObjectURL(url);
  };

  const visiveis = validacao?.linhas.filter((l) => filtro === "todos" || l.status === filtro) ?? [];
  const aImportar = validacao
    ? validacao.resumo.novos + (politica.existentes === "atualizar" ? validacao.resumo.existentes : 0)
    : 0;

  return (
    <div className="space-y-5">
      <ol className="flex flex-wrap gap-2 text-sm" aria-label="Etapas da importação">
        {ETAPAS.map(([id, nome], i) => {
          const atual = ETAPAS.findIndex(([e]) => e === etapa);
          return (
            <li key={id} aria-current={id === etapa ? "step" : undefined}
              className={cn("flex items-center gap-2 rounded-full px-3 py-1.5", i === atual ? "bg-surface-3 text-text" : i < atual ? "text-accent" : "text-subtle")}>
              <span className="grid size-5 place-items-center rounded-full bg-surface-2 text-xs tabular-nums">{i + 1}</span>{nome}
            </li>
          );
        })}
      </ol>

      {erro && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-danger/40 bg-danger/10 px-3 py-2.5 text-sm text-text">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" /> {erro}
        </div>
      )}

      {etapa === "arquivo" && (
        <div className="vidro brilho rounded-[18px] p-6">
          <label className="flex cursor-pointer flex-col items-center gap-3 rounded-2xl border border-dashed border-border-strong px-6 py-12 text-center hover:border-accent">
            <FileSpreadsheet className="size-8 text-accent" />
            <span className="font-medium text-text">Selecione a planilha de produtos</span>
            <span className="text-sm text-muted">Excel (.xlsx) ou CSV, com os nomes das colunas na primeira linha. Até {MAX_LINHAS.toLocaleString("pt-BR")} produtos.</span>
            <input type="file" accept=".xlsx,.csv,.txt" className="sr-only" onChange={(e) => escolher(e.target.files?.[0])} />
          </label>
          <p className="mt-4 text-center text-sm text-muted">
            Não tem uma planilha pronta?{" "}
            <a href="/produtos/importar/modelo" download className="text-accent hover:underline">Baixe o modelo</a>.
          </p>
        </div>
      )}

      {etapa === "mapear" && planilha && (
        <div className="vidro brilho rounded-[18px] p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-semibold text-text">Mapear colunas</h2>
              <p className="text-sm text-muted">{planilha.nomeArquivo} · {planilha.linhas.length} linha(s). Diga a que campo cada coluna corresponde; colunas sem campo são ignoradas.</p>
            </div>
            <button type="button" onClick={reiniciar} className={botao("fantasma")}><RotateCcw className="size-4" /> Outro arquivo</button>
          </div>
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="text-left text-xs text-muted">
                <tr><th className="py-2 font-medium">Coluna na planilha</th><th className="font-medium">Exemplo (1ª linha)</th><th className="w-64 font-medium">Campo no cadastro</th></tr>
              </thead>
              <tbody>
                {planilha.cabecalhos.map((h, i) => (
                  <tr key={i} className="border-t border-border">
                    <td className="py-2 pr-3 font-medium text-text">{h}</td>
                    <td className="max-w-[16rem] truncate pr-3 text-muted">{planilha.linhas[0]?.[i] || "—"}</td>
                    <td className="py-1.5">
                      <label className="sr-only" htmlFor={`map-${i}`}>Campo para {h}</label>
                      <select id={`map-${i}`} value={mapa[i] ?? ""} className={campoCss}
                        onChange={(e) => setMapa((m) => {
                          const novo = { ...m };
                          // Um campo só pode vir de uma coluna.
                          Object.keys(novo).forEach((k) => { if (novo[Number(k)] === e.target.value) delete novo[Number(k)]; });
                          if (e.target.value) novo[i] = e.target.value; else delete novo[i];
                          return novo;
                        })}>
                        <option value="">Ignorar coluna</option>
                        {CAMPOS_IMPORTACAO.map((c) => <option key={c.chave} value={c.chave}>{c.rotulo}{c.obrigatorio ? " *" : ""}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!nomeMapeado && <p className="mt-3 text-sm text-warning">Associe uma coluna ao campo obrigatório “Nome”.</p>}
          <div className="mt-4 flex justify-end">
            <button type="button" disabled={!nomeMapeado || pendente} onClick={validar} className={botao("primario")}>
              {pendente && <Loader2 className="size-4 animate-spin" />} Validar planilha
            </button>
          </div>
        </div>
      )}

      {etapa === "previa" && validacao && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {([["todos", "Linhas", validacao.resumo.total, "neutro"], ["novo", "Produtos novos", validacao.resumo.novos, "bom"],
              ["existente", "Já cadastrados", validacao.resumo.existentes, "info"], ["erro", "Com erro", validacao.resumo.erros, "critico"]] as const).map(([id, nome, n, tom]) => (
              <button key={id} type="button" onClick={() => setFiltro(id)} aria-pressed={filtro === id}
                className={cn("vidro rounded-[18px] p-4 text-left transition-colors", filtro === id && "ring-2 ring-accent")}>
                <span className="text-sm text-muted">{nome}</span>
                <span className={cn("mt-1 block text-2xl font-semibold tabular-nums", tom === "critico" && n ? "text-danger" : tom === "bom" ? "text-success" : "text-text")}>{n}</span>
              </button>
            ))}
          </div>

          <div className="vidro brilho rounded-[18px] p-5">
            <h2 className="mb-3 text-[15px] font-semibold text-text">Como importar</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <fieldset>
                <legend className="mb-2 text-sm font-medium text-text">Linhas com erro</legend>
                <label className="mb-1.5 flex items-start gap-2 text-sm text-text">
                  <input type="radio" name="lote" checked={politica.lote === "validos"} onChange={() => setPolitica((p) => ({ ...p, lote: "validos" }))} className="mt-0.5 accent-[var(--accent-strong)]" />
                  <span>Importar só as linhas válidas <span className="block text-xs text-muted">As com erro ficam no relatório para corrigir depois</span></span>
                </label>
                <label className="flex items-start gap-2 text-sm text-text">
                  <input type="radio" name="lote" checked={politica.lote === "tudo"} onChange={() => setPolitica((p) => ({ ...p, lote: "tudo" }))} className="mt-0.5 accent-[var(--accent-strong)]" />
                  <span>Tudo ou nada <span className="block text-xs text-muted">Se qualquer linha tiver erro, nada é gravado</span></span>
                </label>
              </fieldset>
              <fieldset>
                <legend className="mb-2 text-sm font-medium text-text">Produtos já cadastrados</legend>
                <label className="mb-1.5 flex items-start gap-2 text-sm text-text">
                  <input type="radio" name="existentes" checked={politica.existentes === "ignorar"} onChange={() => setPolitica((p) => ({ ...p, existentes: "ignorar" }))} className="mt-0.5 accent-[var(--accent-strong)]" />
                  <span>Manter como estão <span className="block text-xs text-muted">Reconhecidos pelo código de barras ou código interno</span></span>
                </label>
                <label className="flex items-start gap-2 text-sm text-text">
                  <input type="radio" name="existentes" checked={politica.existentes === "atualizar"} onChange={() => setPolitica((p) => ({ ...p, existentes: "atualizar" }))} className="mt-0.5 accent-[var(--accent-strong)]" />
                  <span>Atualizar com os dados da planilha <span className="block text-xs text-muted">Só as colunas preenchidas; o resto do cadastro é mantido</span></span>
                </label>
              </fieldset>
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <button type="button" onClick={() => setEtapa("mapear")} className={botao("fantasma")}>Voltar ao mapeamento</button>
              <button type="button" onClick={importar} disabled={pendente || aImportar === 0 || (politica.lote === "tudo" && validacao.resumo.erros > 0)} className={botao("primario")}>
                {pendente && <Loader2 className="size-4 animate-spin" />}
                {politica.lote === "tudo" && validacao.resumo.erros > 0 ? "Corrija os erros para importar tudo" : `Importar ${aImportar} produto(s)`}
              </button>
            </div>
          </div>

          <div className="vidro relative overflow-x-auto rounded-[18px]">
            <table className="w-full min-w-[640px] text-sm">
              <caption className="sr-only">Prévia da importação</caption>
              <thead className="text-left text-xs text-muted">
                <tr><th className="px-3 py-2.5 font-medium">Linha</th><th className="font-medium">Produto</th><th className="font-medium">Situação</th><th className="font-medium">Detalhes</th></tr>
              </thead>
              <tbody>
                {visiveis.slice(0, 300).map((l) => (
                  <tr key={l.linha} className="border-t border-border align-top">
                    <td className="px-3 py-2 tabular-nums text-muted">{l.linha}</td>
                    <td className="py-2 pr-3 text-text">{l.nome}</td>
                    <td className="py-2 pr-3">
                      <Selo tom={l.status === "erro" ? "critico" : l.status === "novo" ? "bom" : "info"}>
                        {l.status === "erro" ? "Erro" : l.status === "novo" ? "Novo" : "Já cadastrado"}
                      </Selo>
                    </td>
                    <td className="py-2 pr-3 text-xs">
                      {l.erros.map((e) => <span key={e} className="block text-danger">{e}</span>)}
                      {l.avisos.map((a) => <span key={a} className="block text-muted">{a}</span>)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {visiveis.length > 300 && <p className="px-3 py-2 text-xs text-muted">Mostrando 300 de {visiveis.length}. O relatório final lista todas.</p>}
            {visiveis.length === 0 && <p className="px-3 py-6 text-center text-sm text-muted">Nenhuma linha nesta situação.</p>}
          </div>

          {bloqueio && <p className="text-sm text-muted">{bloqueio.length} linha(s) com erro impediram a importação “tudo ou nada”.</p>}
        </>
      )}

      {etapa === "relatorio" && relatorio && (
        <div className="vidro brilho rounded-[18px] p-6">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-success" />
            <div>
              <h2 className="text-lg font-semibold text-text">Importação concluída</h2>
              <p className="text-sm text-muted">{relatorio.total} linha(s) processada(s).</p>
            </div>
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[["Criados", relatorio.criados], ["Atualizados", relatorio.atualizados], ["Mantidos", relatorio.ignorados],
              ["Com erro", relatorio.falhas.length], ["Categorias criadas", relatorio.categoriasCriadas]].map(([n, v]) => (
              <div key={n as string} className="rounded-xl bg-surface-2 p-3">
                <dt className="text-xs text-muted">{n}</dt>
                <dd className="text-xl font-semibold tabular-nums text-text">{v}</dd>
              </div>
            ))}
          </dl>
          {relatorio.falhas.length > 0 && (
            <div className="mt-5">
              <h3 className="mb-2 text-sm font-medium text-text">Linhas não importadas</h3>
              <ul className="max-h-64 space-y-1 overflow-y-auto text-sm">
                {relatorio.falhas.map((f) => (
                  <li key={f.linha} className="rounded-lg bg-surface-2 px-3 py-2">
                    <span className="tabular-nums text-muted">Linha {f.linha}</span> · <span className="text-text">{f.nome}</span>
                    <span className="block text-xs text-danger">{f.erros.join(" · ")}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="mt-6 flex flex-wrap gap-2">
            <Link href="/produtos" className={botao("primario")}>Ver produtos</Link>
            {relatorio.falhas.length > 0 && <button type="button" onClick={baixarRelatorio} className={botao("secundario")}><Download className="size-4" /> Baixar erros (CSV)</button>}
            <button type="button" onClick={reiniciar} className={botao("fantasma")}><RotateCcw className="size-4" /> Importar outra planilha</button>
          </div>
        </div>
      )}
    </div>
  );
}

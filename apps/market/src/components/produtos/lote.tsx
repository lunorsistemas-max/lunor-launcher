"use client";

import { useEffect, useState, useTransition } from "react";
import { Layers, X } from "lucide-react";
import { alterarEmLoteAcao } from "@/server/acoes-produtos";
import { DEPARTAMENTOS, type AlteracaoLote, type Categoria } from "@/domain/produtos";
import { useToast } from "@/components/ui/toast";
import { botao } from "@/components/ui/basicos";

const FORM = "lote-produtos";
const caixas = () => [...document.querySelectorAll<HTMLInputElement>(`input[type=checkbox][form=${FORM}][name=ids]`)];

/** Caixa de seleção de uma linha (associada ao formulário do lote). */
export function MarcarProduto({ id, nome }: { id: string; nome: string }) {
  return <input type="checkbox" name="ids" value={id} form={FORM} aria-label={`Selecionar ${nome}`} className="size-4 accent-[var(--accent-strong)]" />;
}

export function MarcarTodos() {
  return (
    <input
      type="checkbox"
      aria-label="Selecionar todos desta página"
      className="size-4 accent-[var(--accent-strong)]"
      onChange={(e) => {
        caixas().forEach((c) => (c.checked = e.currentTarget.checked));
        document.dispatchEvent(new Event("lote:mudou"));
      }}
    />
  );
}

type Campo = AlteracaoLote["campo"];
const CAMPOS: { valor: Campo; nome: string }[] = [
  { valor: "ativo", nome: "Status (ativar/inativar)" },
  { valor: "categoria", nome: "Categoria e subcategoria" },
  { valor: "departamento", nome: "Departamento" },
  { valor: "fornecedorPrincipal", nome: "Fornecedor principal" },
  { valor: "marca", nome: "Marca" },
  { valor: "reajustePreco", nome: "Reajuste de preço (%)" },
  { valor: "estoqueMinimo", nome: "Estoque mínimo" },
  { valor: "estoqueMaximo", nome: "Estoque máximo" },
  { valor: "controlaValidade", nome: "Controle de validade" },
  { valor: "controlaLote", nome: "Controle de lote" },
];

const campoCss = "h-9 rounded-lg border border-border-strong bg-[var(--campo-input)] px-2.5 text-sm text-text focus:border-accent focus:outline-none";

/**
 * Barra de operações em lote. Aparece quando há produtos marcados e aplica
 * uma alteração permitida a todos eles (validada de novo no servidor).
 */
export function BarraLote({ categorias, fornecedores }: { categorias: Categoria[]; fornecedores: { id: string; nome: string }[] }) {
  const [qtd, setQtd] = useState(0);
  const [campo, setCampo] = useState<Campo>("ativo");
  const [valor, setValor] = useState("");
  const [sub, setSub] = useState("");
  const [pendente, iniciar] = useTransition();
  const avisar = useToast();

  useEffect(() => {
    const contar = () => setQtd(caixas().filter((c) => c.checked).length);
    const aoMudar = (e: Event) => {
      const t = e.target as HTMLInputElement;
      if (t?.getAttribute?.("form") === FORM) contar();
    };
    document.addEventListener("change", aoMudar);
    document.addEventListener("lote:mudou", contar);
    return () => {
      document.removeEventListener("change", aoMudar);
      document.removeEventListener("lote:mudou", contar);
    };
  }, []);

  const limpar = () => {
    caixas().forEach((c) => (c.checked = false));
    document.querySelectorAll<HTMLInputElement>("input[aria-label='Selecionar todos desta página']").forEach((c) => (c.checked = false));
    setQtd(0);
  };

  const montar = (): AlteracaoLote | string => {
    const n = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")));
    switch (campo) {
      case "ativo": case "controlaValidade": case "controlaLote":
        return valor === "" ? "Escolha sim ou não" : { campo, valor: valor === "sim" };
      case "departamento":
        return valor ? { campo, valor: valor as keyof typeof DEPARTAMENTOS } : "Escolha o departamento";
      case "categoria":
        return { campo, categoriaId: valor || null, subcategoriaId: valor && sub ? sub : null };
      case "fornecedorPrincipal":
        return { campo, valor: valor || null };
      case "marca":
        return { campo, valor: valor.trim() || null };
      case "reajustePreco": {
        const p = n(valor);
        return p === null || Number.isNaN(p) ? "Informe o percentual (ex.: 5 ou -3)" : { campo, percentual: p };
      }
      default: {
        const q = n(valor);
        return q !== null && Number.isNaN(q) ? "Informe um número" : { campo, valor: q };
      }
    }
  };

  const aplicar = () => {
    const alteracao = montar();
    if (typeof alteracao === "string") return avisar("erro", alteracao);
    const ids = caixas().filter((c) => c.checked).map((c) => c.value);
    if (campo === "reajustePreco" && !window.confirm(`Reajustar o preço de ${ids.length} produto(s) em ${valor}%? Cada mudança fica no histórico de preços.`)) return;
    iniciar(async () => {
      const r = await alterarEmLoteAcao(ids, alteracao);
      avisar(r.ok ? "ok" : "erro", r.mensagem ?? r.erro ?? "");
      if (r.ok) limpar();
    });
  };

  const raiz = categorias.filter((c) => !c.paiId);
  const subs = categorias.filter((c) => c.paiId === valor);

  return (
    <>
      <form id={FORM} onSubmit={(e) => e.preventDefault()} />
      {qtd > 0 && (
        <div role="region" aria-label="Alteração em lote" className="vidro-denso sticky top-[7.5rem] z-30 mb-3 flex flex-wrap items-center gap-2 rounded-2xl px-3 py-2.5">
          <Layers aria-hidden className="size-4 text-accent" />
          <span className="text-sm font-medium text-text">{qtd} selecionado(s)</span>
          <label className="sr-only" htmlFor="lote-campo">Campo</label>
          <select id="lote-campo" value={campo} onChange={(e) => { setCampo(e.target.value as Campo); setValor(""); setSub(""); }} className={campoCss}>
            {CAMPOS.map((c) => <option key={c.valor} value={c.valor}>{c.nome}</option>)}
          </select>
          <label className="sr-only" htmlFor="lote-valor">Novo valor</label>
          {(campo === "ativo" || campo === "controlaValidade" || campo === "controlaLote") && (
            <select id="lote-valor" value={valor} onChange={(e) => setValor(e.target.value)} className={campoCss}>
              <option value="">Escolha…</option>
              <option value="sim">{campo === "ativo" ? "Ativar" : "Sim"}</option>
              <option value="nao">{campo === "ativo" ? "Inativar" : "Não"}</option>
            </select>
          )}
          {campo === "departamento" && (
            <select id="lote-valor" value={valor} onChange={(e) => setValor(e.target.value)} className={campoCss}>
              <option value="">Escolha…</option>
              {Object.entries(DEPARTAMENTOS).map(([k, n]) => <option key={k} value={k}>{n}</option>)}
            </select>
          )}
          {campo === "categoria" && (
            <>
              <select id="lote-valor" value={valor} onChange={(e) => { setValor(e.target.value); setSub(""); }} className={campoCss}>
                <option value="">Sem categoria</option>
                {raiz.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
              {subs.length > 0 && (
                <select aria-label="Subcategoria" value={sub} onChange={(e) => setSub(e.target.value)} className={campoCss}>
                  <option value="">Sem subcategoria</option>
                  {subs.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
              )}
            </>
          )}
          {campo === "fornecedorPrincipal" && (
            <select id="lote-valor" value={valor} onChange={(e) => setValor(e.target.value)} className={campoCss}>
              <option value="">Nenhum</option>
              {fornecedores.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
            </select>
          )}
          {(campo === "marca" || campo === "reajustePreco" || campo === "estoqueMinimo" || campo === "estoqueMaximo") && (
            <input id="lote-valor" value={valor} onChange={(e) => setValor(e.target.value)} inputMode={campo === "marca" ? "text" : "decimal"}
              placeholder={campo === "reajustePreco" ? "ex.: 5 ou -3" : campo === "marca" ? "Nova marca" : "Quantidade"} className={`${campoCss} w-36`} />
          )}
          <button type="button" onClick={aplicar} disabled={pendente} className={botao("primario", "!h-9")}>Aplicar</button>
          <button type="button" onClick={limpar} aria-label="Limpar seleção" className="rounded-full p-2 text-subtle hover:bg-surface-2 hover:text-text">
            <X className="size-4" />
          </button>
        </div>
      )}
    </>
  );
}

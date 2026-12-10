"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Loader2, Package, Plus, Receipt, Search, Truck } from "lucide-react";
import { MODULOS } from "@/lib/modulos";
import { buscarGlobal } from "@/server/busca";
import type { ResultadoBusca } from "@/server/consultas";
import { cn } from "@/components/ui/basicos";

type Item = { id: string; titulo: string; detalhe?: string; href: string; icone: typeof Package; grupo: string };

const ACOES: Item[] = [
  { id: "a-produto", titulo: "Cadastrar produto", href: "/produtos/novo", icone: Plus, grupo: "Ações" },
  { id: "a-importar-produtos", titulo: "Importar produtos de planilha", href: "/produtos/importar", icone: Plus, grupo: "Ações" },
  { id: "a-nfe", titulo: "Importar NF-e de compra", href: "/compras?aba=importar", icone: Receipt, grupo: "Ações" },
  { id: "a-entrada", titulo: "Lançar entrada de estoque", href: "/estoque?entrada=1", icone: Plus, grupo: "Ações" },
  { id: "a-perda", titulo: "Registrar perda", href: "/estoque?perda=1", icone: Plus, grupo: "Ações" },
  { id: "a-inventario", titulo: "Inventário (contagem)", href: "/estoque/inventarios", icone: Plus, grupo: "Ações" },
  { id: "a-transferir", titulo: "Transferir entre locais", href: "/estoque?mov=transferencia", icone: Plus, grupo: "Ações" },
  { id: "a-validade", titulo: "Ver lotes vencendo", href: "/estoque?aba=validade", icone: ArrowRight, grupo: "Ações" },
];

const ICONE: Record<ResultadoBusca["tipo"], typeof Package> = { produto: Package, fornecedor: Truck, compra: Receipt };
const GRUPO: Record<ResultadoBusca["tipo"], string> = { produto: "Produtos", fornecedor: "Fornecedores", compra: "Notas" };

/** Busca global e paleta de comandos (Ctrl/⌘+K ou "/"). */
export function Paleta({ aberta, aoFechar }: { aberta: boolean; aoFechar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [termo, setTermo] = useState("");
  const [resultados, setResultados] = useState<ResultadoBusca[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [indice, setIndice] = useState(0);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberta && !d.open) d.showModal();
    if (!aberta && d.open) d.close();
  }, [aberta]);

  useEffect(() => {
    const t = termo.trim();
    if (t.length < 2) return;
    let vivo = true;
    const h = setTimeout(async () => {
      setCarregando(true);
      try {
        const r = await buscarGlobal(t);
        if (vivo) setResultados(r);
      } finally {
        if (vivo) setCarregando(false);
      }
    }, 180);
    return () => {
      vivo = false;
      clearTimeout(h);
    };
  }, [termo]);

  const itens = useMemo(() => {
    const t = termo.trim().toLowerCase();
    const casa = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").includes(t.normalize("NFD").replace(/\p{M}/gu, ""));
    const modulos: Item[] = MODULOS.filter((m) => !t || casa(m.nome) || casa(m.descricao)).map((m) => ({
      id: m.id, titulo: m.nome, detalhe: m.descricao, href: m.href, icone: m.icone, grupo: "Ir para",
    }));
    const acoes = ACOES.filter((a) => !t || casa(a.titulo));
    const dados: Item[] = (termo.trim().length < 2 ? [] : resultados).map((r) => ({
      id: `${r.tipo}-${r.id}`, titulo: r.titulo, detalhe: r.detalhe, href: r.href, icone: ICONE[r.tipo], grupo: GRUPO[r.tipo],
    }));
    return [...dados, ...acoes, ...modulos.slice(0, t ? 8 : 20)];
  }, [termo, resultados]);

  const ir = (href: string) => {
    aoFechar();
    setTermo("");
    router.push(href);
  };

  const ativo = Math.min(indice, Math.max(0, itens.length - 1));
  let grupoAnterior = "";

  return (
    <dialog
      ref={ref}
      onClose={() => { aoFechar(); setTermo(""); }}
      aria-label="Busca global"
      className="mx-auto mt-[12vh] w-[calc(100%-2rem)] max-w-xl vidro-denso rounded-[24px] p-0 text-text"
    >
      <div className="flex items-center gap-2 border-b border-border px-4">
        <Search aria-hidden className="size-4 text-subtle" />
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls="paleta-lista"
          aria-activedescendant={itens[ativo] ? `paleta-${itens[ativo].id}` : undefined}
          value={termo}
          onChange={(e) => { setTermo(e.target.value); setIndice(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setIndice((i) => Math.min(i + 1, itens.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setIndice((i) => Math.max(i - 1, 0)); }
            if (e.key === "Enter" && itens[ativo]) { e.preventDefault(); ir(itens[ativo].href); }
          }}
          placeholder="Buscar produto, código de barras, fornecedor, nota ou módulo…"
          className="h-12 flex-1 bg-transparent text-sm placeholder:text-subtle focus:outline-none"
        />
        {carregando && <Loader2 aria-label="Buscando" className="size-4 animate-spin text-subtle" />}
        <kbd className="rounded border border-border px-1.5 text-[11px] text-subtle">Esc</kbd>
      </div>
      <ul id="paleta-lista" role="listbox" className="max-h-[55vh] overflow-y-auto p-2">
        {itens.length === 0 && <li className="px-3 py-8 text-center text-sm text-muted">Nada encontrado para “{termo}”.</li>}
        {itens.map((it, i) => {
          const cabecalho = it.grupo !== grupoAnterior ? it.grupo : null;
          grupoAnterior = it.grupo;
          const Icone = it.icone;
          return (
            <li key={it.id} role="presentation">
              {cabecalho && <p className="px-3 pb-1 pt-3 text-xs text-subtle first:pt-1">{cabecalho}</p>}
              <div
                id={`paleta-${it.id}`}
                role="option"
                aria-selected={i === ativo}
                onMouseEnter={() => setIndice(i)}
                onClick={() => ir(it.href)}
                className={cn("flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2", i === ativo && "bg-surface-3")}
              >
                <Icone aria-hidden className="size-4 shrink-0 text-subtle" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{it.titulo}</span>
                  {it.detalhe && <span className="block truncate text-xs text-muted">{it.detalhe}</span>}
                </span>
                {i === ativo && <ArrowRight aria-hidden className="size-4 text-subtle" />}
              </div>
            </li>
          );
        })}
      </ul>
    </dialog>
  );
}

const ATALHOS: [string, string][] = [
  ["Ctrl/⌘ + K  ou  /", "Busca global e comandos"],
  ["?", "Mostrar esta ajuda"],
  ["[", "Recolher ou expandir o menu"],
  ...MODULOS.filter((m) => m.atalho).map((m): [string, string] => [`g  ${m.atalho}`, `Ir para ${m.nome}`]),
  ["Esc", "Fechar janela ou menu"],
];

export function AjudaAtalhos({ aberta, aoFechar }: { aberta: boolean; aoFechar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberta && !d.open) d.showModal();
    if (!aberta && d.open) d.close();
  }, [aberta]);
  return (
    <dialog ref={ref} onClose={aoFechar} aria-labelledby="atalhos-titulo" className="m-auto w-[calc(100%-2rem)] max-w-md vidro-denso rounded-[24px] p-5 text-text">
      <h2 id="atalhos-titulo" className="mb-3 font-semibold">Atalhos de teclado</h2>
      <dl className="divide-y divide-border text-sm">
        {ATALHOS.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-4 py-2">
            <dt className="text-muted">{v}</dt>
            <dd><kbd className="whitespace-nowrap rounded border border-border-strong bg-surface-2 px-1.5 py-0.5 font-mono text-xs">{k}</kbd></dd>
          </div>
        ))}
      </dl>
      <button onClick={() => ref.current?.close()} className="mt-4 w-full rounded-lg bg-surface-2 py-2 text-sm hover:bg-surface-3">Fechar</button>
    </dialog>
  );
}

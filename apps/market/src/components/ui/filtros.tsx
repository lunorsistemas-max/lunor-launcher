"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Loader2, Search, X } from "lucide-react";
import { SeletorData } from "./calendario";

export type Filtro =
  | { tipo: "busca"; nome: string; rotulo: string }
  | { tipo: "selecao"; nome: string; rotulo: string; opcoes: { valor: string; nome: string }[] }
  | { tipo: "data"; nome: string; rotulo: string };

/**
 * Barra de filtros que grava na URL (?q=...&departamento=...). A página, no
 * servidor, lê os parâmetros e consulta o banco — o filtro é sempre real.
 */
export function BarraFiltros({ filtros }: { filtros: Filtro[] }) {
  const router = useRouter();
  const caminho = usePathname();
  const params = useSearchParams();
  const [pendente, iniciar] = useTransition();
  const busca = filtros.find((f) => f.tipo === "busca");
  const [termo, setTermo] = useState(busca ? params.get(busca.nome) ?? "" : "");
  const primeiro = useRef(true);

  const aplicar = (nome: string, valor: string) => {
    const q = new URLSearchParams(params.toString());
    if (valor) q.set(nome, valor);
    else q.delete(nome);
    q.delete("pagina");
    iniciar(() => router.replace(`${caminho}${q.size ? `?${q}` : ""}`, { scroll: false }));
  };

  useEffect(() => {
    if (!busca) return;
    if (primeiro.current) {
      primeiro.current = false;
      return;
    }
    const t = setTimeout(() => aplicar(busca.nome, termo.trim()), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reage só à digitação
  }, [termo]);

  const ativos = filtros.filter((f) => params.get(f.nome)).length;

  return (
    <div role="search" className="mb-4 flex flex-wrap items-end gap-2">
      {filtros.map((f) => {
        if (f.tipo === "busca") {
          return (
            <div key={f.nome} className="relative min-w-[200px] flex-1">
              <label htmlFor={`f-${f.nome}`} className="sr-only">{f.rotulo}</label>
              <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
              <input
                id={`f-${f.nome}`}
                value={termo}
                onChange={(e) => setTermo(e.target.value)}
                placeholder={f.rotulo}
                className="h-10 w-full rounded-xl border border-border-strong bg-[var(--campo-input)] pl-9 pr-3 text-sm text-text placeholder:text-subtle focus:border-accent focus:outline-none"
              />
            </div>
          );
        }
        if (f.tipo === "selecao") {
          return (
            <div key={f.nome}>
              <label htmlFor={`f-${f.nome}`} className="sr-only">{f.rotulo}</label>
              <select
                id={`f-${f.nome}`}
                value={params.get(f.nome) ?? ""}
                onChange={(e) => aplicar(f.nome, e.target.value)}
                className="h-10 rounded-xl border border-border-strong bg-[var(--campo-input)] px-3 text-sm text-text focus:border-accent focus:outline-none"
              >
                <option value="">{f.rotulo}</option>
                {f.opcoes.map((o) => <option key={o.valor} value={o.valor}>{o.nome}</option>)}
              </select>
            </div>
          );
        }
        return (
          <div key={f.nome} className="w-44">
            <SeletorData compacto name={`f-${f.nome}`} rotulo={f.rotulo} valor={params.get(f.nome) ?? ""} aoMudar={(v) => aplicar(f.nome, v)} />
          </div>
        );
      })}
      {ativos > 0 && (
        <button
          type="button"
          onClick={() => {
            setTermo("");
            const q = new URLSearchParams(params.toString());
            filtros.forEach((f) => q.delete(f.nome));
            q.delete("pagina");
            iniciar(() => router.replace(`${caminho}${q.size ? `?${q}` : ""}`, { scroll: false }));
          }}
          className="inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm text-muted hover:bg-surface-2 hover:text-text"
        >
          <X className="size-4" /> Limpar filtros
        </button>
      )}
      {pendente && <Loader2 aria-label="Atualizando" className="mb-3 size-4 animate-spin text-subtle" />}
    </div>
  );
}

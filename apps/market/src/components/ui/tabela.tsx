import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "./basicos";

export type Coluna<T> = {
  id: string;
  titulo: string;
  celula: (linha: T) => ReactNode;
  /** Valor para ordenar; sem ele a coluna não é ordenável. */
  valor?: (linha: T) => string | number | null;
  alinhar?: "esquerda" | "direita";
  /** Esconde em telas pequenas. */
  secundaria?: boolean;
  /** Conteúdo próprio do cabeçalho (ex.: "selecionar todos"). */
  cabecalho?: ReactNode;
};

type Params = Record<string, string | string[] | undefined>;

/**
 * Tabela de dados renderizada no servidor. Ordenação e paginação ficam na URL
 * (?ordem=col&dir=asc&pagina=2), então o estado é compartilhável e funciona sem JS.
 */
export function Tabela<T>({
  linhas, colunas, chave, params, caminho, vazio, porPagina = 25, legenda, prefixo = "",
}: {
  linhas: T[];
  colunas: Coluna<T>[];
  chave: (l: T) => string;
  params: Params;
  caminho: string;
  vazio: ReactNode;
  porPagina?: number;
  legenda: string;
  prefixo?: string; // permite duas tabelas na mesma página
}) {
  const p = (k: string) => {
    const v = params[prefixo + k];
    return Array.isArray(v) ? v[0] : v;
  };
  const ordem = p("ordem");
  const dir = p("dir") === "desc" ? "desc" : "asc";
  const col = colunas.find((c) => c.id === ordem && c.valor);

  let dados = linhas;
  if (col?.valor) {
    const v = col.valor;
    dados = [...linhas].sort((a, b) => {
      const x = v(a);
      const y = v(b);
      if (x === y) return 0;
      if (x === null) return 1;
      if (y === null) return -1;
      const r = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "pt-BR");
      return dir === "asc" ? r : -r;
    });
  }

  const total = dados.length;
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const pagina = Math.min(paginas, Math.max(1, Number(p("pagina")) || 1));
  const visiveis = dados.slice((pagina - 1) * porPagina, pagina * porPagina);

  const link = (mudancas: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      const val = Array.isArray(v) ? v[0] : v;
      if (val !== undefined) q.set(k, val);
    }
    for (const [k, v] of Object.entries(mudancas)) {
      if (v === undefined) q.delete(prefixo + k);
      else q.set(prefixo + k, v);
    }
    const s = q.toString();
    return s ? `${caminho}?${s}` : caminho;
  };

  if (!total) return <>{vazio}</>;

  return (
    <div>
      <div className="vidro relative overflow-x-auto rounded-[18px]">
        <table className="w-full min-w-[560px] border-collapse text-sm">
          <caption className="sr-only">{legenda}</caption>
          <thead className="text-left text-xs text-muted">
            <tr>
              {colunas.map((c) => {
                const ativa = col?.id === c.id;
                const proxima = ativa && dir === "asc" ? "desc" : "asc";
                return (
                  <th
                    key={c.id}
                    scope="col"
                    aria-sort={ativa ? (dir === "asc" ? "ascending" : "descending") : undefined}
                    className={cn("px-3 py-2.5 font-medium", c.alinhar === "direita" && "text-right", c.secundaria && "hidden md:table-cell")}
                  >
                    {c.cabecalho ? c.cabecalho : c.valor ? (
                      <Link href={link({ ordem: c.id, dir: proxima, pagina: undefined })} className="inline-flex items-center gap-1 hover:text-text">
                        {c.titulo}
                        {ativa && (dir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
                      </Link>
                    ) : c.titulo}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {visiveis.map((l) => (
              <tr key={chave(l)} className="border-t border-border transition-colors hover:bg-surface-2">
                {colunas.map((c) => (
                  <td
                    key={c.id}
                    className={cn("px-3 text-text", c.alinhar === "direita" && "text-right tabular-nums", c.secundaria && "hidden md:table-cell")}
                    style={{ paddingBlock: "var(--row-y)" }}
                  >
                    {c.celula(l)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex items-center justify-between text-xs text-muted">
        <span className="tabular-nums">
          {(pagina - 1) * porPagina + 1}–{Math.min(pagina * porPagina, total)} de {total}
        </span>
        {paginas > 1 && (
          <div className="flex items-center gap-1">
            <Link
              aria-label="Página anterior"
              aria-disabled={pagina === 1}
              href={link({ pagina: String(pagina - 1) })}
              className={cn("rounded-md p-1.5 hover:bg-surface-2", pagina === 1 && "pointer-events-none opacity-40")}
            >
              <ChevronLeft className="size-4" />
            </Link>
            <span className="tabular-nums">{pagina}/{paginas}</span>
            <Link
              aria-label="Próxima página"
              aria-disabled={pagina === paginas}
              href={link({ pagina: String(pagina + 1) })}
              className={cn("rounded-md p-1.5 hover:bg-surface-2", pagina === paginas && "pointer-events-none opacity-40")}
            >
              <ChevronRight className="size-4" />
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

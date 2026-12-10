"use client";

import { useTransition } from "react";
import { FolderTree, Pencil, Trash2 } from "lucide-react";
import { criarCategoriaAcao, removerCategoriaAcao, renomearCategoriaAcao } from "@/server/acoes-produtos";
import type { Categoria } from "@/domain/produtos";
import { Entrada, Enviar, FormAcao } from "@/components/ui/form";
import { EstadoVazio } from "@/components/ui/basicos";
import { useToast } from "@/components/ui/toast";

function Acoes({ c }: { c: Categoria }) {
  const [pendente, iniciar] = useTransition();
  const avisar = useToast();
  return (
    <span className="flex shrink-0 items-center gap-1">
      <button type="button" disabled={pendente} aria-label={`Renomear ${c.nome}`} className="rounded-md p-1.5 text-subtle hover:bg-surface-2 hover:text-text"
        onClick={() => {
          const nome = window.prompt("Novo nome", c.nome);
          if (!nome || nome === c.nome) return;
          iniciar(async () => { const r = await renomearCategoriaAcao(c.id, nome); avisar(r.ok ? "ok" : "erro", r.mensagem ?? r.erro ?? ""); });
        }}>
        <Pencil className="size-3.5" />
      </button>
      <button type="button" disabled={pendente} aria-label={`Excluir ${c.nome}`} className="rounded-md p-1.5 text-subtle hover:bg-surface-2 hover:text-danger"
        onClick={() => {
          if (!window.confirm(`Excluir "${c.nome}"?`)) return;
          iniciar(async () => { const r = await removerCategoriaAcao(c.id); avisar(r.ok ? "ok" : "erro", r.mensagem ?? r.erro ?? ""); });
        }}>
        <Trash2 className="size-3.5" />
      </button>
    </span>
  );
}

export function EditorCategorias({ categorias, podeEditar }: { categorias: Categoria[]; podeEditar: boolean }) {
  const raiz = categorias.filter((c) => !c.paiId);
  return (
    <div className="space-y-5">
      {podeEditar && (
        <div className="vidro brilho rounded-[18px] p-5">
          <FormAcao acao={criarCategoriaAcao} manterAberto className="!space-y-0">
            {(e) => (
              <div className="flex flex-wrap items-end gap-3">
                <Entrada rotulo="Nova categoria" name="nome" required maxLength={80} erro={e.campos?.nome} className="min-w-[220px] flex-1" placeholder="Ex.: Grãos" />
                <Enviar>Criar categoria</Enviar>
              </div>
            )}
          </FormAcao>
        </div>
      )}
      {raiz.length === 0 ? (
        <EstadoVazio icone={FolderTree} titulo="Nenhuma categoria ainda" descricao="Crie a primeira acima, ou importe uma planilha com a coluna Categoria: elas são criadas automaticamente." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {raiz.map((c) => {
            const subs = categorias.filter((s) => s.paiId === c.id);
            return (
              <section key={c.id} className="vidro brilho rounded-[18px] p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate font-medium text-text">{c.nome}</h2>
                    <p className="text-xs text-muted">{c.produtos} produto(s) · {subs.length} subcategoria(s)</p>
                  </div>
                  {podeEditar && <Acoes c={c} />}
                </div>
                {subs.length > 0 && (
                  <ul className="mt-3 space-y-1 border-l border-border-strong pl-3">
                    {subs.map((s) => (
                      <li key={s.id} className="flex items-center justify-between gap-2 text-sm">
                        <span className="min-w-0 truncate text-text">{s.nome} <span className="text-xs text-subtle">· {s.produtos}</span></span>
                        {podeEditar && <Acoes c={s} />}
                      </li>
                    ))}
                  </ul>
                )}
                {podeEditar && (
                  <FormAcao acao={criarCategoriaAcao} manterAberto className="mt-3 !space-y-0">
                    {() => (
                      <div className="flex gap-2">
                        <input type="hidden" name="paiId" value={c.id} />
                        <label className="sr-only" htmlFor={`sub-${c.id}`}>Nova subcategoria de {c.nome}</label>
                        <input id={`sub-${c.id}`} name="nome" required maxLength={80} placeholder="Nova subcategoria"
                          className="h-9 min-w-0 flex-1 rounded-lg border border-border-strong bg-[var(--campo-input)] px-2.5 text-sm text-text focus:border-accent focus:outline-none" />
                        <Enviar variante="secundario" className="!h-9">Adicionar</Enviar>
                      </div>
                    )}
                  </FormAcao>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

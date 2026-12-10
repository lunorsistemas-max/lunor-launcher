"use client";

import { useRef, useState, useTransition } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import {
  aprovarInventarioAcao, avancarInventarioAcao, cancelarInventarioAcao, marcarAjusteAcao,
} from "@/server/acoes-estoque";
import type { Estado } from "@/server/acoes";
import type { LinhaComparacao } from "@/domain/inventario";
import { botao, cn, Selo } from "@/components/ui/basicos";
import { useToast } from "@/components/ui/toast";
import { moeda, numero } from "@/lib/formato";

function useAcao() {
  const [pendente, iniciar] = useTransition();
  const avisar = useToast();
  const rodar = (fn: () => Promise<Estado>) =>
    iniciar(async () => {
      const r = await fn();
      if (r.ok) avisar("ok", r.mensagem ?? "Feito.");
      else if (r.erro) avisar("erro", r.erro);
    });
  return { pendente, rodar };
}

/** Botões do fluxo: encerrar rodada / cancelar. */
export function AcoesInventario({ id, status, segunda }: { id: string; status: string; segunda: boolean }) {
  const { pendente, rodar } = useAcao();
  const cancelar = useRef<HTMLDialogElement>(null);
  return (
    <div className="flex flex-wrap gap-2">
      {(status === "contagem" || status === "segunda_contagem") && (
        <button type="button" disabled={pendente} className={botao("primario")} onClick={() => rodar(() => avancarInventarioAcao(id))}>
          {pendente && <Loader2 className="size-4 animate-spin" />}
          {status === "contagem" && segunda ? "Encerrar 1ª contagem" : "Encerrar contagem"}
        </button>
      )}
      {["contagem", "segunda_contagem", "revisao"].includes(status) && (
        <>
          <button type="button" disabled={pendente} className={botao("fantasma")} onClick={() => cancelar.current?.showModal()}>Cancelar inventário</button>
          <dialog ref={cancelar} role="alertdialog" aria-labelledby="cancelar-inv" className="m-auto w-[calc(100%-2rem)] max-w-md vidro-denso rounded-[24px] p-5 text-text">
            <h2 id="cancelar-inv" className="font-semibold">Cancelar este inventário?</h2>
            <p className="mt-1 text-sm text-muted">As contagens ficam guardadas para consulta, mas nenhum ajuste será feito no estoque.</p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className={botao("secundario")} onClick={() => cancelar.current?.close()}>Voltar</button>
              <button type="button" className={botao("perigo")} onClick={() => { cancelar.current?.close(); rodar(() => cancelarInventarioAcao(id)); }}>Sim, cancelar</button>
            </div>
          </dialog>
        </>
      )}
    </div>
  );
}

/** Comparação contagem × sistema e aprovação dos ajustes (dono/gerente). */
export function Comparacao({ id, linhas, status }: { id: string; linhas: LinhaComparacao[]; status: string }) {
  const { pendente, rodar } = useAcao();
  const [zerar, setZerar] = useState(false);
  const confirmar = useRef<HTMLDialogElement>(null);
  const emRevisao = status === "revisao";
  const divergentes = linhas.filter((l) => l.diferenca !== null && l.diferenca !== 0);
  const naoContados = linhas.filter((l) => l.final === null);
  const aAjustar = divergentes.filter((l) => l.ajustar);
  const impacto = aAjustar.reduce((s, l) => s + (l.diferenca ?? 0) * (l.custo ?? 0), 0)
    + (zerar ? naoContados.reduce((s, l) => s - l.saldoSistema * (l.custo ?? 0), 0) : 0);

  return (
    <section className="vidro rounded-[18px] p-4" aria-label="Comparação">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-semibold text-text">Contagem × sistema</h2>
          <p className="text-sm text-muted">
            {divergentes.length} divergência(s) · {naoContados.length} não contado(s) · saldo do sistema congelado na abertura
          </p>
        </div>
        {emRevisao && (
          <div className="text-right">
            <p className="text-xs text-muted">Impacto dos ajustes marcados (custo)</p>
            <p className={cn("text-lg font-semibold tabular-nums", impacto < 0 ? "text-danger" : impacto > 0 ? "text-success" : "text-text")}>{moeda(impacto)}</p>
          </div>
        )}
      </div>

      <div className="relative -mx-4 overflow-x-auto px-4">
        <table className="w-full min-w-[560px] text-sm">
          <caption className="sr-only">Comparação do inventário</caption>
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted">
              {emRevisao && <th className="py-2 pr-2 font-medium">Ajustar</th>}
              <th className="py-2 pr-2 font-medium">Produto</th>
              <th className="py-2 pr-2 text-right font-medium">Sistema</th>
              <th className="py-2 pr-2 text-right font-medium">1ª</th>
              <th className="py-2 pr-2 text-right font-medium">2ª</th>
              <th className="py-2 pr-2 text-right font-medium">Diferença</th>
              <th className="py-2 text-right font-medium">Valor</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((l) => {
              const dif = l.diferenca;
              return (
                <tr key={l.produtoId} className="border-b border-border/60">
                  {emRevisao && (
                    <td className="py-2 pr-2">
                      {dif !== null && dif !== 0 && (
                        <input type="checkbox" checked={l.ajustar} disabled={pendente} aria-label={`Ajustar ${l.nome}`}
                          onChange={(e) => rodar(() => marcarAjusteAcao(id, l.produtoId, e.target.checked))}
                          className="size-4 accent-[var(--accent-strong)]" />
                      )}
                    </td>
                  )}
                  <td className="py-2 pr-2 text-text">{l.nome}</td>
                  <td className="py-2 pr-2 text-right tabular-nums text-muted">{numero(l.saldoSistema)}</td>
                  <td className="py-2 pr-2 text-right tabular-nums">{numero(l.contagem1)}</td>
                  <td className="py-2 pr-2 text-right tabular-nums">{numero(l.contagem2)}</td>
                  <td className="py-2 pr-2 text-right">
                    {dif === null ? <Selo>não contado</Selo> : dif === 0 ? <Selo tom="bom">ok</Selo>
                      : <Selo tom={dif < 0 ? "critico" : "atencao"}>{dif > 0 ? "+" : ""}{numero(dif)} {l.unidade}</Selo>}
                  </td>
                  <td className="py-2 text-right tabular-nums text-muted">
                    {l.ajustado !== null ? <span title="ajustado no estoque">{numero(l.ajustado)} ✓</span> : dif ? moeda(dif * (l.custo ?? 0)) : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {emRevisao && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <label className="flex items-center gap-2 text-sm text-text">
            <input type="checkbox" checked={zerar} onChange={(e) => setZerar(e.target.checked)} className="size-4 accent-[var(--accent-strong)]" />
            Zerar o saldo dos {naoContados.length} item(ns) não contado(s)
          </label>
          <button type="button" disabled={pendente} className={botao("primario")} onClick={() => confirmar.current?.showModal()}>
            {pendente && <Loader2 className="size-4 animate-spin" />}Aprovar ajustes
          </button>
          <dialog ref={confirmar} role="alertdialog" aria-labelledby="aprovar-inv" className="m-auto w-[calc(100%-2rem)] max-w-md vidro-denso rounded-[24px] p-5 text-text">
            <div className="flex gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-warning/15"><AlertTriangle className="size-5 text-warning" /></span>
              <div>
                <h2 id="aprovar-inv" className="font-semibold">Aprovar e ajustar o estoque?</h2>
                <p className="mt-1 text-sm text-muted">
                  {aAjustar.length + (zerar ? naoContados.length : 0)} produto(s) terão o saldo corrigido agora, com impacto de {moeda(impacto)} a custo.
                  Cada ajuste vira uma movimentação “Inventário” no livro, com seu nome.
                </p>
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className={botao("secundario")} onClick={() => confirmar.current?.close()}>Voltar</button>
              <button type="button" className={botao("primario")} onClick={() => { confirmar.current?.close(); rodar(() => aprovarInventarioAcao(id, zerar)); }}>Sim, aprovar</button>
            </div>
          </dialog>
        </div>
      )}
    </section>
  );
}

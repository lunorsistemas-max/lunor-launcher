"use client";

import { useState, useTransition } from "react";
import { cancelarConvitePessoa, convidarPessoa, removerPessoa, type Estado } from "@/server/acoes";
import { Entrada, Enviar, FormAcao, Selecao } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { botao } from "@/components/ui/basicos";

export function FormConvite({ filiais }: { filiais: { id: string; nome: string }[] }) {
  const [papel, setPapel] = useState("operador");
  return (
    <FormAcao acao={convidarPessoa} manterAberto>
      {(e) => (
        <>
          <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
            <Entrada rotulo="E-mail da pessoa" name="email" type="email" required erro={e.campos?.email} ajuda="Ela entra com este e-mail no Market" />
            <Selecao rotulo="Papel" name="papel" value={papel} onChange={(ev) => setPapel(ev.target.value)}
              opcoes={[{ valor: "operador", nome: "Operador" }, { valor: "gerente", nome: "Gerente" }, { valor: "dono", nome: "Dono" }]} />
          </div>
          {papel === "operador" && (
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-text">Filiais liberadas</legend>
              <div className="flex flex-wrap gap-3">
                {filiais.map((f) => (
                  <label key={f.id} className="flex items-center gap-2 text-sm text-text">
                    <input type="checkbox" name="filiais" value={f.id} className="size-4 accent-[var(--accent-strong)]" /> {f.nome}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <div className="flex justify-end"><Enviar>Convidar</Enviar></div>
        </>
      )}
    </FormAcao>
  );
}

/** Botão de ação com confirmação nativa e aviso do resultado. */
export function AcaoEquipe({ tipo, id, rotulo, pergunta }: { tipo: "remover" | "cancelar"; id: string; rotulo: string; pergunta: string }) {
  const [pendente, iniciar] = useTransition();
  const avisar = useToast();
  return (
    <button
      type="button"
      disabled={pendente}
      className={botao("fantasma", "!h-8 !px-3 text-xs text-danger hover:!text-danger")}
      onClick={() => {
        if (!window.confirm(pergunta)) return;
        iniciar(async () => {
          const r: Estado = tipo === "remover" ? await removerPessoa(id) : await cancelarConvitePessoa(id);
          avisar(r.ok ? "ok" : "erro", r.mensagem ?? r.erro ?? "");
        });
      }}
    >
      {rotulo}
    </button>
  );
}

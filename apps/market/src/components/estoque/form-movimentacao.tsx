"use client";

import { useState } from "react";
import { registrarMovimentacao } from "@/server/acoes-estoque";
import { Entrada, Enviar, FormAcao, Selecao } from "@/components/ui/form";
import { SeletorData } from "@/components/ui/calendario";
import { ConfirmarEnvio } from "@/components/ui/confirmar";
import type { OpcaoProduto } from "@/components/formularios";

export type OpcaoLocal = { id: string; nome: string };
export type OpcaoDestino = { valor: string; nome: string };
export type OpcaoLote = { id: string; produtoId: string; nome: string };
export type OpcaoFornecedor = { id: string; nome: string };

const TIPOS: { valor: string; nome: string; ajuda: string; sinal: "+" | "-" | "=" | "↔" }[] = [
  { valor: "entrada", nome: "Entrada", ajuda: "Mercadoria que chegou sem NF-e importada (compra avulsa, bonificação).", sinal: "+" },
  { valor: "saida", nome: "Saída", ajuda: "Retirada que não passou pelo PDV (venda manual, doação).", sinal: "-" },
  { valor: "transferencia", nome: "Transferência", ajuda: "Entre locais desta loja (depósito → área de venda) ou para outra filial.", sinal: "↔" },
  { valor: "perda", nome: "Perda", ajuda: "Vencimento, furto, quebra. Exige motivo.", sinal: "-" },
  { valor: "avaria", nome: "Avaria", ajuda: "Produto danificado que não pode ser vendido. Exige motivo.", sinal: "-" },
  { valor: "consumo", nome: "Consumo interno", ajuda: "Uso da própria loja (limpeza, copa, produção).", sinal: "-" },
  { valor: "devolucao_cliente", nome: "Devolução de cliente", ajuda: "Volta ao estoque. Exige motivo.", sinal: "+" },
  { valor: "devolucao_fornecedor", nome: "Devolução ao fornecedor", ajuda: "Sai do estoque. Exige motivo.", sinal: "-" },
  { valor: "reserva", nome: "Reserva", ajuda: "Separa quantidade para um pedido; deixa de estar disponível, sem sair do estoque.", sinal: "=" },
  { valor: "liberacao", nome: "Liberação de reserva", ajuda: "Devolve a quantidade reservada ao disponível.", sinal: "=" },
  { valor: "ajuste", nome: "Ajuste", ajuda: "Correção manual de saldo. Só dono ou gerente; exige motivo e fica registrado.", sinal: "=" },
];

const MOTIVOS: Record<string, string[]> = {
  perda: ["vencido", "furto", "quebra", "deterioração", "erro de recebimento"],
  avaria: ["embalagem danificada", "amassado", "violado", "refrigeração", "transporte"],
  devolucao_cliente: ["defeito", "troca", "arrependimento", "produto errado"],
  devolucao_fornecedor: ["vencido", "avariado", "fora do pedido", "qualidade"],
  ajuste: ["erro de lançamento", "conferência física", "conversão de unidade"],
};

export function FormMovimentacao({
  produtos, locais, destinos, lotes, fornecedores, tipoInicial = "entrada",
}: {
  produtos: OpcaoProduto[]; locais: OpcaoLocal[]; destinos: OpcaoDestino[]; lotes: OpcaoLote[];
  fornecedores: OpcaoFornecedor[]; tipoInicial?: string;
}) {
  const [tipo, setTipo] = useState(tipoInicial);
  const [produtoId, setProdutoId] = useState("");
  const def = TIPOS.find((t) => t.valor === tipo) ?? TIPOS[0];
  const entra = tipo === "entrada" || tipo === "devolucao_cliente";
  const critico = ["perda", "avaria", "saida", "devolucao_fornecedor", "ajuste"].includes(tipo);
  const lista = entra || tipo === "ajuste" ? produtos : produtos.filter((p) => p.saldo > 0);
  const lotesProduto = lotes.filter((l) => l.produtoId === produtoId);
  const motivos = MOTIVOS[tipo];

  return (
    <FormAcao acao={registrarMovimentacao} manterAberto aoConcluir={() => setProdutoId("")}>
      {(e) => (
        <>
          <Selecao rotulo="Tipo de movimentação" name="tipo" value={tipo} onChange={(ev) => setTipo(ev.target.value)}
            ajuda={def.ajuda} opcoes={TIPOS.map((t) => ({ valor: t.valor, nome: `${t.sinal}  ${t.nome}` }))} />
          <Selecao rotulo="Produto" name="produtoId" required value={produtoId} onChange={(ev) => setProdutoId(ev.target.value)} erro={e.campos?.produtoId}
            opcoes={[{ valor: "", nome: lista.length ? "Selecione…" : "Nenhum produto disponível" },
              ...lista.map((p) => ({ valor: p.id, nome: `${p.nome} — saldo ${p.saldo.toLocaleString("pt-BR")} ${p.unidade}` }))]} />

          <div className="grid gap-4 sm:grid-cols-2">
            {tipo === "ajuste" && (
              <Selecao rotulo="Sentido" name="sentido" opcoes={[{ valor: "sobra", nome: "Sobra (aumenta o saldo)" }, { valor: "falta", nome: "Falta (reduz o saldo)" }]} />
            )}
            <Entrada rotulo="Quantidade" name="quantidade" inputMode="decimal" required erro={e.campos?.quantidade} ajuda="Até 3 casas decimais (kg, L)" />
            {tipo !== "reserva" && tipo !== "liberacao" && (
              <Selecao rotulo={tipo === "transferencia" ? "Local de origem" : entra ? "Local de destino" : "Local"} name="localId"
                opcoes={[{ valor: "", nome: entra ? "Padrão da loja" : "Qualquer local (vence antes sai antes)" }, ...locais.map((l) => ({ valor: l.id, nome: l.nome }))]} />
            )}
            {tipo === "transferencia" && (
              <Selecao rotulo="Destino" name="destino" required opcoes={[{ valor: "", nome: "Selecione…" }, ...destinos]} />
            )}
            {!entra && ["saida", "perda", "avaria", "consumo", "devolucao_fornecedor"].includes(tipo) && lotesProduto.length > 0 && (
              <Selecao rotulo="Lote específico" name="loteId" ajuda="Em branco, sai o lote que vence primeiro (FEFO)"
                opcoes={[{ valor: "", nome: "Automático (FEFO)" }, ...lotesProduto.map((l) => ({ valor: l.id, nome: l.nome }))]} />
            )}
          </div>

          {entra && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Entrada rotulo="Lote" name="lote" maxLength={60} />
              <Entrada rotulo="Custo unitário (R$)" name="custoUnitario" inputMode="decimal" erro={e.campos?.custoUnitario} />
              <SeletorData name="fabricacao" rotulo="Fabricação" />
              <SeletorData name="validade" rotulo="Validade" />
              {tipo === "entrada" && (
                <Selecao rotulo="Fornecedor" name="fornecedorId" opcoes={[{ valor: "", nome: "Não informado" }, ...fornecedores.map((f) => ({ valor: f.id, nome: f.nome }))]} />
              )}
              <Entrada rotulo="Endereço no local" name="endereco" maxLength={40} placeholder="Ex.: corredor 3, prateleira B" />
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            {motivos ? (
              <Selecao rotulo="Motivo" name="motivo" required erro={e.campos?.motivo}
                opcoes={[{ valor: "", nome: "Selecione…" }, ...motivos.map((m) => ({ valor: m, nome: m[0].toUpperCase() + m.slice(1) }))]} />
            ) : (
              <Entrada rotulo="Motivo / observação" name="motivo" maxLength={200} />
            )}
            <Entrada rotulo="Documento" name="documento" maxLength={60} placeholder="Nº da nota, pedido ou protocolo" />
          </div>

          <p className="text-xs text-muted">
            Cada movimentação vira uma linha no livro de estoque com data, responsável, origem e destino. O livro não pode ser editado nem apagado.
          </p>
          <div className="flex justify-end pt-1">
            {critico ? (
              <ConfirmarEnvio titulo={`Confirmar ${def.nome.toLowerCase()}?`} rotulo={`Registrar ${def.nome.toLowerCase()}`} confirmar="Sim, registrar"
                descricao="O saldo muda agora e a movimentação não poderá ser apagada. Para corrigir, será preciso lançar a movimentação contrária." />
            ) : (
              <Enviar>Registrar {def.nome.toLowerCase()}</Enviar>
            )}
          </div>
        </>
      )}
    </FormAcao>
  );
}

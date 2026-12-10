"use client";

import { useState } from "react";
import { FileUp } from "lucide-react";
import { alterarPreco, entradaManual, importarNfe, novaFilial, novoProduto, registrarPerda } from "@/server/acoes";
import { DEPARTAMENTOS, UNIDADES } from "@/domain/produtos";
import { Entrada, Enviar, FormAcao, Marcador, Selecao } from "@/components/ui/form";
import { SeletorData } from "@/components/ui/calendario";
import { ConfirmarEnvio } from "@/components/ui/confirmar";
import { cn } from "@/components/ui/basicos";

export type OpcaoProduto = { id: string; nome: string; unidade: string; saldo: number };

const deps = Object.entries(DEPARTAMENTOS).map(([valor, nome]) => ({ valor, nome }));

export function FormNovoProduto({ departamento }: { departamento?: string }) {
  return (
    <FormAcao acao={novoProduto}>
      {(e) => (
        <>
          <Entrada rotulo="Nome do produto" name="nome" required maxLength={120} placeholder="Ex.: Arroz tipo 1 5 kg" erro={e.campos?.nome} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Entrada rotulo="Código de barras (EAN)" name="codigoBarras" inputMode="numeric" erro={e.campos?.codigoBarras} ajuda="8, 12, 13 ou 14 dígitos" />
            <Selecao rotulo="Unidade" name="unidade" opcoes={UNIDADES.map((u) => ({ valor: u, nome: u }))} />
            <Selecao rotulo="Departamento" name="departamento" defaultValue={departamento ?? "mercearia"} opcoes={deps} />
            <Entrada rotulo="Preço de venda (R$)" name="precoVenda" inputMode="decimal" placeholder="0,00" erro={e.campos?.precoVenda} ajuda="Sem preço, o item não vai ao PDV" />
            <Entrada rotulo="NCM" name="ncm" inputMode="numeric" maxLength={10} erro={e.campos?.ncm} ajuda="8 dígitos" />
            <Entrada rotulo="CEST" name="cest" inputMode="numeric" maxLength={9} erro={e.campos?.cest} ajuda="7 dígitos, se houver ST" />
            <Entrada rotulo="Estoque mínimo" name="estoqueMinimo" inputMode="decimal" erro={e.campos?.estoqueMinimo} ajuda="Gera alerta de reposição" />
          </div>
          <Marcador rotulo="Controla validade (perecível)" name="controlaValidade" defaultChecked />
          <div className="flex justify-end pt-1"><Enviar>Cadastrar produto</Enviar></div>
        </>
      )}
    </FormAcao>
  );
}

function SelecaoProduto({ produtos, erro, comSaldo }: { produtos: OpcaoProduto[]; erro?: string; comSaldo?: boolean }) {
  const lista = comSaldo ? produtos.filter((p) => p.saldo > 0) : produtos;
  return (
    <Selecao
      rotulo="Produto"
      name="produtoId"
      required
      erro={erro}
      opcoes={[{ valor: "", nome: lista.length ? "Selecione…" : "Nenhum produto disponível" },
        ...lista.map((p) => ({ valor: p.id, nome: `${p.nome}${comSaldo ? ` — saldo ${p.saldo.toLocaleString("pt-BR")} ${p.unidade}` : ""}` }))]}
    />
  );
}

export function FormEntrada({ produtos }: { produtos: OpcaoProduto[] }) {
  return (
    <FormAcao acao={entradaManual}>
      {(e) => (
        <>
          <SelecaoProduto produtos={produtos} erro={e.campos?.produtoId} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Entrada rotulo="Quantidade" name="quantidade" inputMode="decimal" required erro={e.campos?.quantidade} ajuda="Até 3 casas decimais (kg, L)" />
            <Entrada rotulo="Custo unitário (R$)" name="custoUnitario" inputMode="decimal" erro={e.campos?.custoUnitario} />
            <Entrada rotulo="Lote" name="lote" maxLength={60} erro={e.campos?.lote} />
            <SeletorData name="validade" rotulo="Validade" />
          </div>
          <Entrada rotulo="Referência" name="referencia" maxLength={120} placeholder="Ex.: transferência, ajuste de inventário" />
          <div className="flex justify-end pt-1"><Enviar>Lançar entrada</Enviar></div>
        </>
      )}
    </FormAcao>
  );
}

const MOTIVOS = ["vencido", "avaria", "quebra", "furto", "consumo interno", "erro de cadastro"];

export function FormPerda({ produtos }: { produtos: OpcaoProduto[] }) {
  return (
    <FormAcao acao={registrarPerda}>
      {(e) => (
        <>
          <SelecaoProduto produtos={produtos} comSaldo erro={e.campos?.produtoId} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Entrada rotulo="Quantidade perdida" name="quantidade" inputMode="decimal" required erro={e.campos?.quantidade} />
            <Selecao rotulo="Motivo" name="motivo" required erro={e.campos?.motivo}
              opcoes={[{ valor: "", nome: "Selecione…" }, ...MOTIVOS.map((m) => ({ valor: m, nome: m[0].toUpperCase() + m.slice(1) }))]} />
          </div>
          <p className="text-xs text-muted">A baixa sai primeiro dos lotes que vencem antes e fica registrada no livro de movimentações, que não pode ser editado.</p>
          <div className="flex justify-end pt-1">
            <ConfirmarEnvio
              titulo="Registrar perda?"
              descricao="O estoque será reduzido agora e a movimentação não poderá ser apagada. Para corrigir depois, será preciso lançar uma entrada."
              rotulo="Registrar perda"
              confirmar="Sim, registrar"
            />
          </div>
        </>
      )}
    </FormAcao>
  );
}

export function FormImportarNfe({ produtos }: { produtos: OpcaoProduto[] }) {
  const [arquivo, setArquivo] = useState<string>("");
  return (
    <FormAcao acao={importarNfe} manterAberto>
      {(e) => (
        <>
          {!e.pendentes && (
            <label
              className={cn(
                "flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed px-6 py-10 text-center transition-colors",
                e.campos?.arquivo ? "border-danger" : "border-border-strong hover:border-accent",
              )}
            >
              <FileUp className="size-6 text-accent" />
              <span className="text-sm font-medium text-text">{arquivo || "Selecione o XML da NF-e (modelo 55)"}</span>
              <span className="text-xs text-muted">Arquivo .xml de até 5 MB, enviado pelo fornecedor ou baixado no portal da SEFAZ</span>
              <input type="file" name="arquivo" accept=".xml,text/xml,application/xml" className="sr-only"
                onChange={(ev) => setArquivo(ev.target.files?.[0]?.name ?? "")} />
            </label>
          )}
          {e.xml && <input type="hidden" name="xml" value={e.xml} />}
          {e.pendentes && (
            <div className="space-y-3">
              <p className="text-sm text-muted">
                Estes itens ainda não têm produto correspondente. Escolha o produto e quantas unidades do seu cadastro cada unidade da nota representa (ex.: caixa com 12 = 12). O vínculo fica salvo para as próximas notas deste fornecedor.
              </p>
              {e.pendentes.map((it) => (
                <div key={it.codigo} className="rounded-lg border border-border p-3">
                  <p className="text-sm font-medium text-text">{it.descricao}</p>
                  <p className="mb-2 text-xs text-subtle">Código {it.codigo}{it.ean ? ` · EAN ${it.ean}` : ""} · unidade {it.unidade}</p>
                  <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
                    <Selecao rotulo="Produto" name={`vinculo:${it.codigo}`} required
                      opcoes={[{ valor: "", nome: "Selecione…" }, ...produtos.map((p) => ({ valor: p.id, nome: `${p.nome} (${p.unidade})` }))]} />
                    <Entrada rotulo="Fator" name={`fator:${it.codigo}`} defaultValue="1" inputMode="decimal" />
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="flex justify-end pt-1"><Enviar>{e.pendentes ? "Vincular e importar" : "Importar nota"}</Enviar></div>
        </>
      )}
    </FormAcao>
  );
}

export function FormPreco({ produtoId, preco }: { produtoId: string; preco: number | null }) {
  return (
    <FormAcao acao={alterarPreco} manterAberto className="!space-y-0">
      {(e) => (
        <div className="flex items-center justify-end gap-1.5">
          <input type="hidden" name="produtoId" value={produtoId} />
          <label className="sr-only" htmlFor={`preco-${produtoId}`}>Novo preço</label>
          <input
            id={`preco-${produtoId}`}
            name="precoVenda"
            inputMode="decimal"
            defaultValue={preco === null ? "" : preco.toFixed(2).replace(".", ",")}
            placeholder="0,00"
            aria-invalid={e.campos?.precoVenda ? true : undefined}
            className="h-8 w-24 rounded-lg border border-border-strong bg-[var(--campo-input)] px-2 text-right text-sm tabular-nums text-text focus:border-accent focus:outline-none aria-[invalid=true]:border-danger"
          />
          <Enviar variante="secundario" className="!h-8 !px-2.5 !text-xs">Salvar</Enviar>
        </div>
      )}
    </FormAcao>
  );
}

export function FormNovaFilial() {
  return (
    <FormAcao acao={novaFilial}>
      {(e) => (
        <>
          <Entrada rotulo="Nome da filial" name="nome" required erro={e.campos?.nome} placeholder="Ex.: Loja Centro" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Entrada rotulo="CNPJ" name="cnpj" inputMode="numeric" erro={e.campos?.cnpj} ajuda="Só números" />
            <Entrada rotulo="UF" name="uf" maxLength={2} erro={e.campos?.uf} placeholder="SP" />
          </div>
          <div className="flex justify-end pt-1"><Enviar>Criar filial</Enviar></div>
        </>
      )}
    </FormAcao>
  );
}

"use client";

import { abrirInventarioAcao, criarLocalAcao, salvarConfigAcao } from "@/server/acoes-estoque";
import { Entrada, Enviar, FormAcao, Marcador, Selecao } from "@/components/ui/form";
import { DEPARTAMENTOS } from "@/domain/produtos";

export function FormLocal() {
  return (
    <FormAcao acao={criarLocalAcao} manterAberto className="grid gap-4 sm:grid-cols-[1fr_200px_auto] sm:items-end sm:space-y-0">
      {(e) => (
        <>
          <Entrada rotulo="Nome do local" name="nome" required maxLength={60} placeholder="Ex.: Depósito fundos" erro={e.campos?.nome} />
          <Selecao rotulo="Tipo" name="tipo" defaultValue="deposito" opcoes={[
            { valor: "deposito", nome: "Depósito" }, { valor: "camara_fria", nome: "Câmara fria" },
            { valor: "loja", nome: "Área de venda" }, { valor: "outro", nome: "Outro" },
          ]} />
          <Enviar>Criar local</Enviar>
        </>
      )}
    </FormAcao>
  );
}

export function FormConfig({ diasAlerta, diasCritico, diasParado }: { diasAlerta: number; diasCritico: number; diasParado: number }) {
  return (
    <FormAcao acao={salvarConfigAcao} manterAberto>
      {(e) => (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Entrada rotulo="Alerta de validade (dias)" name="diasAlerta" type="number" min={1} max={180} defaultValue={diasAlerta} erro={e.campos?.diasAlerta} ajuda="Entra em “vencendo”" />
            <Entrada rotulo="Prazo crítico (dias)" name="diasCritico" type="number" min={0} max={60} defaultValue={diasCritico} erro={e.campos?.diasCritico} ajuda="Fica vermelho" />
            <Entrada rotulo="Sem giro após (dias)" name="diasParado" type="number" min={7} max={365} defaultValue={diasParado} erro={e.campos?.diasParado} ajuda="Produto parado" />
          </div>
          <div className="flex justify-end"><Enviar variante="secundario">Salvar alertas</Enviar></div>
        </>
      )}
    </FormAcao>
  );
}

export function FormAbrirInventario({ categorias }: { categorias: { id: string; nome: string }[] }) {
  return (
    <FormAcao acao={abrirInventarioAcao}>
      {(e) => (
        <>
          <Selecao rotulo="Tipo" name="tipo" defaultValue="rotativo" opcoes={[
            { valor: "rotativo", nome: "Rotativo — uma parte do estoque por vez" },
            { valor: "geral", nome: "Geral — todos os produtos ativos" },
          ]} ajuda="O rotativo prioriza os produtos que estão há mais tempo sem contagem." />
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-text">Setores (em branco = todos)</legend>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {Object.entries(DEPARTAMENTOS).map(([v, n]) => (
                <Marcador key={v} rotulo={n} name="departamentos" value={v} />
              ))}
            </div>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            {categorias.length > 0 && (
              <Selecao rotulo="Categoria (opcional)" name="categorias" opcoes={[{ valor: "", nome: "Todas" }, ...categorias.map((c) => ({ valor: c.id, nome: c.nome }))]} />
            )}
            <Entrada rotulo="Itens no rotativo" name="limite" type="number" min={1} max={500} defaultValue={30} erro={e.campos?.limite} ajuda="Ignorado no inventário geral" />
          </div>
          <div className="space-y-2">
            <Marcador rotulo="Contagem cega (quem conta não vê o saldo do sistema)" name="cega" defaultChecked />
            <Marcador rotulo="Segunda contagem dos itens divergentes" name="segundaContagem" defaultChecked />
          </div>
          <Entrada rotulo="Observação" name="observacao" maxLength={500} />
          <p className="text-xs text-muted">Abrir o inventário não muda o estoque. O saldo só é ajustado quando um gerente aprovar as diferenças.</p>
          <div className="flex justify-end"><Enviar>Abrir inventário</Enviar></div>
        </>
      )}
    </FormAcao>
  );
}

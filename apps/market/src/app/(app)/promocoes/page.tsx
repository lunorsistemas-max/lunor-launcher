import type { Metadata } from "next";
import { HandCoins } from "lucide-react";
import { Aviso, CabecalhoPagina, Card, CardTitulo, EstadoVazio, GradeIndicadores, Indicador } from "@/components/ui/basicos";
import { Tabela } from "@/components/ui/tabela";
import { contexto } from "@/server/contexto";
import { listarLotes, somarDias } from "@/server/consultas";
import { moeda } from "@/lib/formato";
import { Grade2, p, Roteiro, SemFilial, type Busca } from "../_comum";
import { colunasLote } from "../_estoque";

export const metadata: Metadata = { title: "Promoções" };

export default async function Promocoes({ searchParams }: { searchParams: Busca }) {
  const sp = await searchParams;
  const c = await contexto();
  if (!c.filial) return (<><CabecalhoPagina titulo="Promoções" situacao="parcial" /><SemFilial /></>);

  const dias = Math.min(90, Math.max(1, Number(p(sp, "dias")) || 15));
  const ate = somarDias(dias);
  const candidatos = (await listarLotes(c, { ate })).filter((l) => (l.dias ?? 0) >= 0);
  const emRisco = candidatos.reduce((s, l) => s + l.quantidade * (l.custo ?? 0), 0);

  return (
    <>
      <CabecalhoPagina
        titulo="Promoções"
        situacao="parcial"
        descricao="O cadastro de campanhas ainda não existe. O que já funciona: sugestões de oferta a partir dos lotes que vão vencer, para vender antes de virar perda."
      />
      <GradeIndicadores>
        <Indicador rotulo="Promoções ativas" valor="0" detalhe="cadastro de campanhas em construção" />
        <Indicador rotulo="Lotes candidatos" valor={candidatos.length} detalhe={`vencem em até ${dias} dias`} icone={HandCoins} tom={candidatos.length ? "atencao" : "neutro"} />
        <Indicador rotulo="Capital em risco" valor={moeda(emRisco)} detalhe="saldo desses lotes a custo" tom={emRisco ? "atencao" : "neutro"} />
        <Indicador rotulo="Janela da sugestão" valor={`${dias} dias`} />
      </GradeIndicadores>
      <Grade2>
        <Card>
          <CardTitulo titulo="Sugestões de oferta" descricao="Lotes com saldo que vencem logo — ordem do mais urgente" />
          <Tabela legenda="Lotes candidatos a promoção" linhas={candidatos} colunas={colunasLote} chave={(l) => l.id} params={sp} caminho="/promocoes"
            vazio={<EstadoVazio icone={HandCoins} titulo="Nenhum lote vencendo nesse prazo" descricao="Quando houver lotes perto do vencimento, eles aparecem aqui como candidatos a oferta." />} />
        </Card>
        <div className="space-y-6">
          <Roteiro itens={[
            { texto: "Sugestões a partir da validade", pronto: true },
            { texto: "Cadastro de promoção (preço de/por, período, filiais)" },
            { texto: "Leve X pague Y e preço por quantidade" },
            { texto: "Aplicação automática no PDV", nota: "Depende do módulo PDV" },
            { texto: "Etiquetas de oferta para gôndola" },
            { texto: "Resultado da campanha: vendas e margem" },
          ]} />
          <Aviso>Oferta abaixo do custo reduz perda, mas não gera lucro: compare o preço da oferta com o custo médio em Precificação antes de decidir.</Aviso>
        </div>
      </Grade2>
    </>
  );
}

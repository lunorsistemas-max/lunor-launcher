import type { Metadata } from "next";
import { Truck } from "lucide-react";
import { CabecalhoPagina, Card, CardTitulo, EstadoVazio, GradeIndicadores, Indicador } from "@/components/ui/basicos";
import { Ranking } from "@/components/ui/graficos";
import { DEPARTAMENTOS } from "@/domain/produtos";
import { contexto } from "@/server/contexto";
import { indicadores, publicaveis as publicaveisPorDep } from "@/server/consultas";
import { Grade2, Roteiro } from "../_comum";

export const metadata: Metadata = { title: "Delivery" };

export default async function Delivery() {
  const c = await contexto();
  const [ind, grupos] = await Promise.all([indicadores(c), publicaveisPorDep(c)]);
  const porDep = grupos
    .map((g) => ({ rotulo: DEPARTAMENTOS[g.departamento], valor: Number(g.qtd) }))
    .filter((x) => x.valor > 0)
    .sort((a, b) => b.valor - a.valor);

  return (
    <>
      <CabecalhoPagina
        titulo="Delivery"
        situacao="planejado"
        descricao="Pedidos online com retirada ou entrega, reaproveitando a loja RMS Order da Lunor. Ainda não recebe pedidos."
      />
      <GradeIndicadores>
        <Indicador rotulo="Pedidos hoje" valor="—" detalhe="loja online ainda não ativa" />
        <Indicador rotulo="Itens publicáveis" valor={ind.publicaveis} detalhe="com preço e estoque nesta filial" icone={Truck} />
        <Indicador rotulo="Sem preço ou sem estoque" valor={ind.ativos - ind.publicaveis} />
        <Indicador rotulo="Departamentos com oferta" valor={porDep.length} />
      </GradeIndicadores>
      <Grade2>
        <Card>
          <CardTitulo titulo="O que poderia ir para a vitrine hoje" descricao="Itens com preço e saldo, por departamento" />
          {porDep.length ? <Ranking itens={porDep} /> : <EstadoVazio icone={Truck} titulo="Nenhum item publicável" descricao="Produtos precisam de preço e estoque para aparecer numa loja online." />}
        </Card>
        <Roteiro itens={[
          { texto: "Catálogo com preço e estoque por filial", pronto: true },
          { texto: "Vitrine online (RMS Order) com estoque real" },
          { texto: "Separação de pedidos com substituição de itens" },
          { texto: "Itens de peso variável com ajuste no fechamento" },
          { texto: "Entrega própria, retirada na loja e taxa por bairro" },
          { texto: "Pagamento online (Pix e cartão)" },
        ]} />
      </Grade2>
    </>
  );
}

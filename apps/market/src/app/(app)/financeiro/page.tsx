import type { Metadata } from "next";
import { Boxes, Receipt, Trash2 } from "lucide-react";
import { Aviso, CabecalhoPagina, Card, CardTitulo, GradeIndicadores, Indicador } from "@/components/ui/basicos";
import { Barras } from "@/components/ui/graficos";
import { contexto } from "@/server/contexto";
import { mensal, resumoGeral } from "@/server/consultas";
import { mesCurto, moeda, percentual } from "@/lib/formato";
import { Grade2, Operacoes, Roteiro, SemFilial } from "../_comum";

export const metadata: Metadata = { title: "Financeiro" };

export default async function Financeiro() {
  const c = await contexto();
  if (!c.filial) return (<><CabecalhoPagina titulo="Financeiro" situacao="parcial" /><SemFilial /></>);
  const [r, meses] = await Promise.all([resumoGeral(c), mensal(c, 6)]);
  const f = r.filial!;
  const indicePerda = f.comprasTotal ? (f.perdasValor / f.comprasTotal) * 100 : null;

  return (
    <>
      <CabecalhoPagina
        titulo="Financeiro"
        situacao="parcial"
        descricao="Onde o dinheiro da loja está parado e por onde ele escapa. Vendas, contas a pagar e a receber entram quando o PDV e o contas a pagar existirem."
      />
      <GradeIndicadores>
        <Indicador rotulo="Capital em estoque" valor={moeda(f.valorEstoque)} detalhe="saldo × custo de entrada" icone={Boxes} />
        <Indicador rotulo="Compras (30 dias)" valor={moeda(f.comprasTotal)} icone={Receipt} />
        <Indicador rotulo="Perdas (30 dias)" valor={moeda(f.perdasValor)} icone={Trash2} tom={f.perdasValor ? "atencao" : "neutro"} />
        <Indicador rotulo="Perdas ÷ compras" valor={percentual(indicePerda)} detalhe="dos últimos 30 dias" tom={indicePerda !== null && indicePerda > 3 ? "critico" : "neutro"} />
      </GradeIndicadores>
      <Grade2>
        <Card>
          <CardTitulo titulo="Compras e perdas por mês" descricao="Valores a custo, últimos 6 meses" />
          <Barras titulo="Compras e perdas por mês" rotulos={meses.map((m) => mesCurto(m.mes))} formatar={moeda}
            series={[
              { nome: "Compras", cor: "var(--accent)", valores: meses.map((m) => m.compras) },
              { nome: "Perdas", cor: "var(--magenta)", valores: meses.map((m) => m.perdas) },
            ]} />
        </Card>
        <div className="space-y-6">
          <Roteiro itens={[
            { texto: "Capital em estoque e perdas a custo", pronto: true },
            { texto: "Compras por mês a partir das NF-e", pronto: true },
            { texto: "Contas a pagar (boletos das NF-e, vencimentos)" },
            { texto: "Vendas e recebimentos por forma de pagamento", nota: "Depende do PDV" },
            { texto: "Fluxo de caixa e DRE por categoria" },
            { texto: "Conciliação bancária" },
          ]} />
          <Aviso>Os números acima são a custo de entrada (o que você pagou), não a preço de venda.</Aviso>
        </div>
      </Grade2>
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <Operacoes itens={[
          { nome: "Revisar margens", descricao: "Produtos com margem negativa ou baixa", href: "/precificacao?situacao=margem-negativa" },
          { nome: "Relatório de perdas", descricao: "Por motivo e por produto", href: "/relatorios" },
          { nome: "Notas de compra", descricao: "Tudo o que entrou e quanto custou", href: "/compras" },
        ]} />
      </div>
    </>
  );
}

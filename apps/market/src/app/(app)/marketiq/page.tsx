import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Brain, CheckCircle2 } from "lucide-react";
import { CabecalhoPagina, Card, CardTitulo, EstadoVazio, GradeIndicadores, Indicador, Selo } from "@/components/ui/basicos";
import { contexto } from "@/server/contexto";
import { alertasValidade, indicadores, listarProdutos, resumoGeral } from "@/server/consultas";
import { moeda } from "@/lib/formato";
import { Grade2, SemFilial } from "../_comum";

export const metadata: Metadata = { title: "MarketIQ" };

type Insight = { prioridade: 1 | 2 | 3; titulo: string; porque: string; acao: string; href: string };

/**
 * MarketIQ: regras explícitas sobre os dados da loja — nada de previsão
 * opaca. Cada recomendação mostra o cálculo que a gerou.
 */
export default async function MarketIQ() {
  const c = await contexto();
  if (!c.filial) return (<><CabecalhoPagina titulo="MarketIQ" /><SemFilial /></>);
  const [r, ind, validade, exNegativa] = await Promise.all([
    resumoGeral(c), indicadores(c), alertasValidade(c, 7),
    listarProdutos(c, { situacao: "margem-negativa", apenasAtivos: true }, 1),
  ]);
  const f = r.filial!;
  const ativos = { length: ind.ativos };
  const ins: Insight[] = [];

  const vencidos = validade.filter((v) => v.diasParaVencer < 0);
  if (vencidos.length) ins.push({
    prioridade: 1, titulo: `Retirar ${vencidos.length} lote(s) vencido(s) da área de venda`,
    porque: `Há saldo em lotes com validade passada (${vencidos.slice(0, 3).map((v) => v.produto).join(", ")}${vencidos.length > 3 ? "…" : ""}). Vender produto vencido gera autuação.`,
    acao: "Ver e registrar a perda", href: "/estoque?aba=validade",
  });
  if (ind.margemNegativa) ins.push({
    prioridade: 1, titulo: `${ind.margemNegativa} produto(s) vendidos abaixo do custo`,
    porque: `Preço menor que o custo médio dos lotes em estoque. Ex.: ${exNegativa[0]?.nome ?? "veja a lista"}.`,
    acao: "Revisar preços", href: "/precificacao?situacao=margem-negativa",
  });
  if (ind.semPrecoComEstoque) ins.push({
    prioridade: 2, titulo: `Dar preço a ${ind.semPrecoComEstoque} produto(s) com estoque`,
    porque: "Mercadoria parada: tem saldo, mas não pode ser vendida sem preço.", acao: "Precificar", href: "/precificacao?situacao=sem-preco",
  });
  const vencendo = validade.filter((v) => v.diasParaVencer >= 0);
  if (vencendo.length) ins.push({
    prioridade: 2, titulo: `Ofertar ${vencendo.length} lote(s) que vencem em até 7 dias`,
    porque: "Vender com desconto agora costuma custar menos que a perda total depois.", acao: "Ver sugestões de oferta", href: "/promocoes?dias=7",
  });
  if (f.abaixoMinimo) ins.push({
    prioridade: 2, titulo: `Repor ${f.abaixoMinimo} produto(s) abaixo do mínimo`,
    porque: "Saldo menor que o estoque mínimo definido no cadastro.", acao: "Ver lista", href: "/produtos?situacao=abaixo-minimo",
  });
  if (f.comprasTotal && f.perdasValor / f.comprasTotal > 0.03) ins.push({
    prioridade: 2, titulo: "Perdas acima de 3% das compras",
    porque: `Nos últimos 30 dias, perdas de ${moeda(f.perdasValor)} contra compras de ${moeda(f.comprasTotal)}.`,
    acao: "Ver perdas por motivo", href: "/relatorios",
  });
  const semNcm = ind.semNcm;
  if (semNcm) ins.push({
    prioridade: 3, titulo: `Completar o NCM de ${semNcm} produto(s)`,
    porque: "Sem NCM não será possível emitir NFC-e para esses itens.", acao: "Ver pendências fiscais", href: "/fiscal",
  });
  if (ativos.length && !f.comprasQtd) ins.push({
    prioridade: 3, titulo: "Nenhuma NF-e importada nos últimos 30 dias",
    porque: "Sem notas de entrada, custo e validade dependem de lançamento manual.", acao: "Importar NF-e", href: "/compras?aba=importar",
  });

  ins.sort((a, b) => a.prioridade - b.prioridade);
  const tom = { 1: "critico", 2: "atencao", 3: "info" } as const;
  const nome = { 1: "Urgente", 2: "Importante", 3: "Melhoria" } as const;

  return (
    <>
      <CabecalhoPagina titulo="Market" destaque="IQ" descricao="As prioridades do dia, calculadas com regras claras sobre o estoque, as validades, os preços e as compras da filial." />
      <GradeIndicadores>
        <Indicador rotulo="Recomendações" valor={ins.length} icone={Brain} />
        <Indicador rotulo="Urgentes" valor={ins.filter((i) => i.prioridade === 1).length} tom={ins.some((i) => i.prioridade === 1) ? "critico" : "bom"} />
        <Indicador rotulo="Capital em estoque" valor={moeda(f.valorEstoque)} />
        <Indicador rotulo="Perdas (30 dias)" valor={moeda(f.perdasValor)} />
      </GradeIndicadores>
      <Grade2>
        <div className="space-y-3">
          {ins.length === 0 ? (
            <EstadoVazio icone={CheckCircle2} titulo="Nada pedindo ação agora" descricao={ativos.length ? "Nenhuma das regras disparou para esta filial." : "Cadastre produtos e lance estoque para o MarketIQ ter o que analisar."} />
          ) : ins.map((i) => (
            <Card key={i.titulo}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <Selo tom={tom[i.prioridade]}>{nome[i.prioridade]}</Selo>
                  <h2 className="mt-2 font-medium text-text">{i.titulo}</h2>
                  <p className="mt-1 text-sm text-muted">{i.porque}</p>
                </div>
                <Link href={i.href} className="inline-flex items-center gap-1.5 text-sm text-accent hover:underline">
                  {i.acao} <ArrowRight className="size-4" />
                </Link>
              </div>
            </Card>
          ))}
        </div>
        <Card>
          <CardTitulo titulo="Como o MarketIQ decide" />
          <ul className="space-y-2 text-sm text-muted">
            <li><b className="text-text">Urgente:</b> lote vencido com saldo, ou preço abaixo do custo.</li>
            <li><b className="text-text">Importante:</b> estoque sem preço, validade em até 7 dias, abaixo do mínimo, perdas acima de 3% das compras.</li>
            <li><b className="text-text">Melhoria:</b> cadastro fiscal incompleto, sem notas de entrada recentes.</li>
          </ul>
          <p className="mt-4 text-xs text-subtle">Sem previsão de demanda por enquanto: ela precisa do histórico de vendas do PDV para não chutar.</p>
        </Card>
      </Grade2>
    </>
  );
}

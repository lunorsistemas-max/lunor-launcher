import type { Metadata } from "next";
import { Download, FileText } from "lucide-react";
import { Abas, CabecalhoPagina, Card, CardTitulo, EstadoVazio, GradeIndicadores, Indicador, botao } from "@/components/ui/basicos";
import { Tabela } from "@/components/ui/tabela";
import { BarraFiltros } from "@/components/ui/filtros";
import { Ranking } from "@/components/ui/graficos";
import { DEPARTAMENTOS } from "@/domain/produtos";
import { contexto } from "@/server/contexto";
import { listarMovimentos, perdasPorMotivo, somarDias } from "@/server/consultas";
import { moeda } from "@/lib/formato";
import { Grade2, p, SemFilial, type Busca } from "../_comum";
import { colunasMov, TIPO } from "../_estoque";

export const metadata: Metadata = { title: "Relatórios" };

export default async function Relatorios({ searchParams }: { searchParams: Busca }) {
  const sp = await searchParams;
  const c = await contexto();
  const aba = p(sp, "aba") ?? "perdas";
  if (!c.filial) return (<><CabecalhoPagina titulo="Relatórios" /><SemFilial /></>);

  const dias = [7, 30, 90, 365].includes(Number(p(sp, "periodo"))) ? Number(p(sp, "periodo")) : 30;
  const deps = Object.entries(DEPARTAMENTOS).map(([valor, nome]) => ({ valor, nome }));
  const de = somarDias(-dias);

  const filtrosMov = { tipo: aba === "perdas" ? "perda" : p(sp, "tipo"), de: aba === "perdas" ? de : p(sp, "de"), ate: aba === "perdas" ? undefined : p(sp, "ate"), departamento: p(sp, "departamento"), limite: 2000 };
  const [motivos, movs] = await Promise.all([
    aba === "perdas" ? perdasPorMotivo(c, dias, p(sp, "departamento")) : Promise.resolve([]),
    listarMovimentos(c, filtrosMov),
  ]);
  const totalPerda = motivos.reduce((s, m) => s + m.valor, 0);
  const csv = new URLSearchParams(Object.entries(filtrosMov).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => [k, String(v)]));

  return (
    <>
      <CabecalhoPagina
        titulo="Relatórios"
        descricao={`Dados do livro de movimentações da filial ${c.filial.nome}. Exportação em CSV abre no Excel.`}
        acoes={<a href={`/relatorios/exportar?${csv}`} className={botao("secundario")}><Download className="size-4" /> Exportar CSV</a>}
      />
      <Abas ativa={aba} abas={[
        { id: "perdas", nome: "Perdas", href: "/relatorios" },
        { id: "movimentacoes", nome: "Movimentações", href: "/relatorios?aba=movimentacoes" },
      ]} />
      {aba === "perdas" ? (
        <>
          <BarraFiltros filtros={[
            { tipo: "selecao", nome: "periodo", rotulo: "Últimos 30 dias", opcoes: [{ valor: "7", nome: "Últimos 7 dias" }, { valor: "90", nome: "Últimos 90 dias" }, { valor: "365", nome: "Últimos 12 meses" }] },
            { tipo: "selecao", nome: "departamento", rotulo: "Todos os departamentos", opcoes: deps },
          ]} />
          <GradeIndicadores>
            <Indicador rotulo="Perdas no período" valor={moeda(totalPerda)} detalhe="a custo de entrada" tom={totalPerda ? "atencao" : "neutro"} />
            <Indicador rotulo="Registros" valor={movs.length} />
            <Indicador rotulo="Principal motivo" valor={motivos[0]?.motivo ?? "—"} />
            <Indicador rotulo="Período" valor={`${dias} dias`} />
          </GradeIndicadores>
          <Grade2>
            <Tabela legenda="Perdas registradas" linhas={movs} colunas={colunasMov} chave={(l) => l.id} params={sp} caminho="/relatorios"
              vazio={<EstadoVazio icone={FileText} titulo="Nenhuma perda no período" />} />
            <Card>
              <CardTitulo titulo="Por motivo" />
              {motivos.length ? <Ranking itens={motivos.map((m) => ({ rotulo: m.motivo, valor: m.valor, detalhe: `${m.qtd}x` }))} formatar={moeda} cor="var(--magenta)" />
                : <p className="py-4 text-center text-sm text-muted">Sem perdas.</p>}
            </Card>
          </Grade2>
        </>
      ) : (
        <>
          <BarraFiltros filtros={[
            { tipo: "selecao", nome: "tipo", rotulo: "Todos os tipos", opcoes: Object.entries(TIPO).map(([valor, t]) => ({ valor, nome: t.nome })) },
            { tipo: "selecao", nome: "departamento", rotulo: "Todos os departamentos", opcoes: deps },
            { tipo: "data", nome: "de", rotulo: "De" },
            { tipo: "data", nome: "ate", rotulo: "Até" },
          ]} />
          <Tabela legenda="Movimentações" linhas={movs} colunas={colunasMov} chave={(l) => l.id} params={sp} caminho="/relatorios" porPagina={50}
            vazio={<EstadoVazio icone={FileText} titulo="Nenhuma movimentação com esses filtros" />} />
        </>
      )}
    </>
  );
}

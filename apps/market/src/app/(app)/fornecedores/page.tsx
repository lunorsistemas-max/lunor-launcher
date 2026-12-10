import type { Metadata } from "next";
import { Truck } from "lucide-react";
import { CabecalhoPagina, Card, CardTitulo, EstadoVazio, GradeIndicadores, Indicador, LinkBotao } from "@/components/ui/basicos";
import { Tabela, type Coluna } from "@/components/ui/tabela";
import { BarraFiltros } from "@/components/ui/filtros";
import { Ranking } from "@/components/ui/graficos";
import { contexto } from "@/server/contexto";
import { listarFornecedores } from "@/server/consultas";
import { data, moeda } from "@/lib/formato";
import { Grade2, p, type Busca } from "../_comum";

export const metadata: Metadata = { title: "Fornecedores" };

type Linha = Awaited<ReturnType<typeof listarFornecedores>>[number];
const cnpj = (v: string) => v.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");

const colunas: Coluna<Linha>[] = [
  { id: "nome", titulo: "Fornecedor", valor: (l) => l.nome, celula: (l) => (
    <span className="block"><span className="block font-medium">{l.nome}</span><span className="text-xs text-subtle tabular-nums">{cnpj(l.cnpj)}</span></span>
  ) },
  { id: "compras", titulo: "Notas", alinhar: "direita", valor: (l) => l.compras, celula: (l) => l.compras },
  { id: "total", titulo: "Total comprado", alinhar: "direita", valor: (l) => l.total, celula: (l) => moeda(l.total) },
  { id: "ultima", titulo: "Última compra", valor: (l) => l.ultima, celula: (l) => data(l.ultima), secundaria: true },
  { id: "vinculos", titulo: "Itens vinculados", alinhar: "direita", valor: (l) => l.vinculos, celula: (l) => l.vinculos, secundaria: true },
];

export default async function Fornecedores({ searchParams }: { searchParams: Busca }) {
  const sp = await searchParams;
  const c = await contexto();
  const [todos, lista] = await Promise.all([listarFornecedores(c), listarFornecedores(c, p(sp, "q"))]);
  const total = todos.reduce((s, f) => s + f.total, 0);
  const top = todos.filter((f) => f.total > 0).slice(0, 6);
  const concentracao = total && top[0] ? (top[0].total / total) * 100 : null;

  return (
    <>
      <CabecalhoPagina
        titulo="Fornecedores"
        descricao="Cadastrados automaticamente na importação da NF-e, pelo CNPJ do emitente."
        acoes={<LinkBotao href="/compras?aba=importar" variante="primario">Importar NF-e</LinkBotao>}
      />
      <GradeIndicadores>
        <Indicador rotulo="Fornecedores" valor={todos.length} icone={Truck} />
        <Indicador rotulo="Total comprado" valor={moeda(total)} />
        <Indicador rotulo="Com compra registrada" valor={todos.filter((f) => f.compras > 0).length} />
        <Indicador
          rotulo="Maior fornecedor"
          valor={concentracao === null ? "—" : `${concentracao.toFixed(0)}%`}
          detalhe={top[0] ? `do volume · ${top[0].nome}` : "sem compras"}
          tom={concentracao !== null && concentracao > 50 ? "atencao" : "neutro"}
        />
      </GradeIndicadores>
      <Grade2>
        <div>
          <BarraFiltros filtros={[{ tipo: "busca", nome: "q", rotulo: "Nome ou CNPJ" }]} />
          <Tabela legenda="Fornecedores" linhas={lista} colunas={colunas} chave={(l) => l.id} params={sp} caminho="/fornecedores"
            vazio={<EstadoVazio icone={Truck} titulo={todos.length ? "Nenhum fornecedor com essa busca" : "Nenhum fornecedor ainda"}
              descricao={todos.length ? undefined : "O primeiro aparece quando você importar uma NF-e de compra."} />} />
        </div>
        <Card>
          <CardTitulo titulo="Quem mais abastece" descricao="Participação no total comprado" />
          {top.length ? <Ranking itens={top.map((f) => ({ rotulo: f.nome, valor: f.total }))} formatar={moeda} /> : <p className="py-6 text-center text-sm text-muted">Sem compras registradas.</p>}
        </Card>
      </Grade2>
    </>
  );
}

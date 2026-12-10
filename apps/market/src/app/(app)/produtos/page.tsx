import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FileSpreadsheet, FolderTree, Package, PackageX, Plus } from "lucide-react";
import { Aviso, CabecalhoPagina, EstadoVazio, GradeIndicadores, Indicador, LinkBotao, Selo } from "@/components/ui/basicos";
import { Tabela, type Coluna } from "@/components/ui/tabela";
import { BarraFiltros } from "@/components/ui/filtros";
import { BarraLote, MarcarProduto, MarcarTodos } from "@/components/produtos/lote";
import { DEPARTAMENTOS } from "@/domain/produtos";
import { contexto, podeGerir } from "@/server/contexto";
import { catalogo, categorias, indicadores, opcoesFornecedores, type LinhaProduto } from "@/server/consultas";
import { moeda, numero, percentual } from "@/lib/formato";
import { p, type Busca } from "../_comum";

export const metadata: Metadata = { title: "Produtos" };

const SITUACOES = [
  { valor: "sem-preco", nome: "Sem preço" },
  { valor: "sem-preco-com-estoque", nome: "Com estoque e sem preço" },
  { valor: "sem-estoque", nome: "Sem estoque" },
  { valor: "abaixo-minimo", nome: "Abaixo do mínimo" },
  { valor: "acima-maximo", nome: "Acima do máximo" },
  { valor: "margem-negativa", nome: "Margem negativa" },
  { valor: "margem-baixa", nome: "Margem abaixo de 15%" },
  { valor: "sem-ncm", nome: "Sem NCM" },
];

export default async function Produtos({ searchParams }: { searchParams: Busca }) {
  const sp = await searchParams;
  if (p(sp, "novo") === "1") redirect("/produtos/novo");
  const c = await contexto();
  const gerir = podeGerir(c);
  const status = (["ativos", "inativos", "todos"] as const).find((s) => s === p(sp, "status")) ?? "ativos";
  const filtro = { q: p(sp, "q"), departamento: p(sp, "departamento"), situacao: p(sp, "situacao"), categoria: p(sp, "categoria"), status };
  const [ind, pag, cats, forn] = await Promise.all([indicadores(c), catalogo(c, filtro), categorias(c), gerir ? opcoesFornecedores(c) : Promise.resolve([])]);
  const lista = pag.linhas;

  const colunas: Coluna<LinhaProduto>[] = [
    ...(gerir ? [{ id: "sel", titulo: "Selecionar", cabecalho: <MarcarTodos />, celula: (l: LinhaProduto) => <MarcarProduto id={l.id} nome={l.nome} /> }] : []),
    {
      id: "nome", titulo: "Produto", valor: (l) => l.nome,
      celula: (l) => (
        <Link href={`/produtos/${l.id}`} className="block min-w-0 hover:underline">
          <span className="flex items-center gap-2 font-medium">
            <span className="truncate">{l.nome}</span>
            {!l.ativo && <Selo>inativo</Selo>}
          </span>
          <span className="text-xs text-subtle">
            {[l.codigoBarras ?? "sem código de barras", l.codigoInterno, l.unidade].filter(Boolean).join(" · ")}
          </span>
        </Link>
      ),
    },
    { id: "cat", titulo: "Categoria", valor: (l) => l.categoria ?? DEPARTAMENTOS[l.departamento], secundaria: true,
      celula: (l) => <span className="block"><span className="block">{l.categoria ?? "—"}</span><span className="text-xs text-subtle">{DEPARTAMENTOS[l.departamento]}{l.marca ? ` · ${l.marca}` : ""}</span></span> },
    {
      id: "saldo", titulo: "Saldo", alinhar: "direita", valor: (l) => l.saldo,
      celula: (l) => (
        <span className={l.estoqueMinimo !== null && l.saldo < l.estoqueMinimo ? "text-warning" : l.estoqueMaximo !== null && l.saldo > l.estoqueMaximo ? "text-info" : l.saldo <= 0 ? "text-subtle" : ""}>
          {numero(l.saldo)}
        </span>
      ),
    },
    { id: "custo", titulo: "Custo", alinhar: "direita", valor: (l) => l.custo, celula: (l) => moeda(l.custo), secundaria: true },
    { id: "preco", titulo: "Preço", alinhar: "direita", valor: (l) => l.precoVenda, celula: (l) => (l.precoVenda === null ? <Selo tom="atencao">sem preço</Selo> : moeda(l.precoVenda)) },
    {
      id: "margem", titulo: "Margem", alinhar: "direita", valor: (l) => l.margem, secundaria: true,
      celula: (l) => <span className={l.margem !== null && l.margem < 0 ? "text-danger" : ""}>{percentual(l.margem)}</span>,
    },
  ];

  const raiz = cats.filter((x) => !x.paiId);
  const opcoesCategoria = raiz.flatMap((r) => [{ valor: r.id, nome: r.nome }, ...cats.filter((s) => s.paiId === r.id).map((s) => ({ valor: s.id, nome: `${r.nome} › ${s.nome}` }))]);

  return (
    <>
      <CabecalhoPagina
        titulo="Produtos"
        descricao="Catálogo da organização com saldo, custo e margem da filial ativa. Clique num produto para ver ou editar o cadastro completo."
        acoes={gerir && (
          <>
            <LinkBotao href="/produtos/categorias"><FolderTree className="size-4" /> Categorias</LinkBotao>
            <LinkBotao href="/produtos/importar"><FileSpreadsheet className="size-4" /> Importar planilha</LinkBotao>
            <LinkBotao href="/produtos/novo" variante="primario"><Plus className="size-4" /> Novo produto</LinkBotao>
          </>
        )}
      />
      <GradeIndicadores>
        <Indicador rotulo="Produtos ativos" valor={numero(ind.ativos)} detalhe={ind.inativos ? `${ind.inativos} inativo(s)` : undefined} href="/produtos" />
        <Indicador rotulo="Sem preço" valor={numero(ind.semPreco)} tom={ind.semPreco ? "atencao" : "bom"} href="/produtos?situacao=sem-preco" />
        <Indicador rotulo="Abaixo do mínimo" valor={numero(ind.abaixoMinimo)} tom={ind.abaixoMinimo ? "atencao" : "neutro"} href="/produtos?situacao=abaixo-minimo" />
        <Indicador rotulo="Acima do máximo" valor={numero(ind.acimaMaximo)} detalhe="capital parado" tom={ind.acimaMaximo ? "atencao" : "neutro"} href="/produtos?situacao=acima-maximo" />
      </GradeIndicadores>

      <div className="mt-6">
        <BarraFiltros
          filtros={[
            { tipo: "busca", nome: "q", rotulo: "Nome, código de barras, código interno ou marca" },
            { tipo: "selecao", nome: "status", rotulo: "Ativos", opcoes: [{ valor: "inativos", nome: "Inativos" }, { valor: "todos", nome: "Ativos e inativos" }] },
            { tipo: "selecao", nome: "departamento", rotulo: "Todos os departamentos", opcoes: Object.entries(DEPARTAMENTOS).map(([valor, nome]) => ({ valor, nome })) },
            ...(opcoesCategoria.length ? [{ tipo: "selecao" as const, nome: "categoria", rotulo: "Todas as categorias", opcoes: opcoesCategoria }] : []),
            { tipo: "selecao", nome: "situacao", rotulo: "Qualquer situação", opcoes: SITUACOES },
          ]}
        />
        {gerir && <BarraLote categorias={cats} fornecedores={forn} />}
        {pag.total > pag.linhas.length && (
          <div className="mb-3"><Aviso>Mostrando {pag.linhas.length} de {pag.total} produtos. Use a busca ou os filtros para encontrar o restante.</Aviso></div>
        )}
        <Tabela
          legenda="Produtos"
          linhas={lista}
          colunas={colunas}
          chave={(l) => l.id}
          params={sp}
          caminho="/produtos"
          porPagina={50}
          vazio={
            ind.ativos === 0 && ind.inativos === 0 ? (
              <EstadoVazio icone={Package} titulo="Nenhum produto cadastrado"
                descricao="Cadastre um a um, importe uma planilha com o catálogo inteiro ou importe uma NF-e de compra."
                acao={gerir && <div className="flex flex-wrap justify-center gap-2"><LinkBotao href="/produtos/importar">Importar planilha</LinkBotao><LinkBotao href="/produtos/novo" variante="primario">Novo produto</LinkBotao></div>} />
            ) : (
              <EstadoVazio icone={PackageX} titulo="Nenhum produto com esses filtros" descricao="Ajuste a busca ou limpe os filtros." />
            )
          }
        />
      </div>
    </>
  );
}

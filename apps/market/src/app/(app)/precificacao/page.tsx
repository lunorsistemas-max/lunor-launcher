import type { Metadata } from "next";
import { Tag } from "lucide-react";
import { Aviso, CabecalhoPagina, Card, CardTitulo, EstadoVazio, GradeIndicadores, Indicador, Selo } from "@/components/ui/basicos";
import { Tabela, type Coluna } from "@/components/ui/tabela";
import { BarraFiltros } from "@/components/ui/filtros";
import { FormPreco } from "@/components/formularios";
import { DEPARTAMENTOS } from "@/domain/produtos";
import { contexto, podeGerir } from "@/server/contexto";
import { catalogo, historicoPrecos, indicadores, type LinhaProduto } from "@/server/consultas";
import { data, moeda, percentual } from "@/lib/formato";
import { p, type Busca } from "../_comum";

export const metadata: Metadata = { title: "Precificação" };

export default async function Precificacao({ searchParams }: { searchParams: Busca }) {
  const sp = await searchParams;
  const c = await contexto();
  const gerir = podeGerir(c);
  const [ind, pag, historico] = await Promise.all([
    indicadores(c),
    catalogo(c, { q: p(sp, "q"), departamento: p(sp, "departamento"), situacao: p(sp, "situacao"), apenasAtivos: true }),
    historicoPrecos(c),
  ]);
  const lista = pag.linhas;

  const margemMedia = ind.margemMedia;

  const colunas: Coluna<LinhaProduto>[] = [
    { id: "nome", titulo: "Produto", valor: (l) => l.nome, celula: (l) => (
      <span className="block"><span className="block font-medium">{l.nome}</span><span className="text-xs text-subtle">{DEPARTAMENTOS[l.departamento]}</span></span>
    ) },
    { id: "custo", titulo: "Custo médio", alinhar: "direita", valor: (l) => l.custo, celula: (l) => l.custo === null ? <span className="text-subtle">sem custo</span> : moeda(l.custo) },
    { id: "margem", titulo: "Margem", alinhar: "direita", valor: (l) => l.margem, celula: (l) => (
      l.margem === null ? "—" : <Selo tom={l.margem < 0 ? "critico" : l.margem < 15 ? "atencao" : "bom"}>{percentual(l.margem)}</Selo>
    ) },
    gerir
      ? { id: "preco", titulo: "Preço de venda", alinhar: "direita", valor: (l) => l.precoVenda, celula: (l) => <FormPreco produtoId={l.id} preco={l.precoVenda} /> }
      : { id: "preco", titulo: "Preço de venda", alinhar: "direita", valor: (l) => l.precoVenda, celula: (l) => moeda(l.precoVenda) },
  ];

  return (
    <>
      <CabecalhoPagina titulo="Precificação" descricao="Custo médio ponderado dos lotes em estoque contra o preço de venda. Alterações valem na hora para toda a organização." />
      <GradeIndicadores>
        <Indicador rotulo="Margem média" valor={percentual(margemMedia)} detalhe="ponderada pelo preço" icone={Tag} tom={margemMedia !== null && margemMedia < 15 ? "atencao" : "neutro"} />
        <Indicador rotulo="Margem negativa" valor={ind.margemNegativa} tom="critico" href="/precificacao?situacao=margem-negativa" />
        <Indicador rotulo="Margem abaixo de 15%" valor={ind.margemBaixa} tom="atencao" href="/precificacao?situacao=margem-baixa" />
        <Indicador rotulo="Sem preço" valor={ind.semPreco} href="/precificacao?situacao=sem-preco" />
      </GradeIndicadores>
      {!gerir && <div className="mt-4"><Aviso>Seu perfil pode consultar preços, mas só dono ou gerente altera.</Aviso></div>}
      <div className="mt-6">
        <BarraFiltros filtros={[
          { tipo: "busca", nome: "q", rotulo: "Nome ou código de barras" },
          { tipo: "selecao", nome: "departamento", rotulo: "Todos os departamentos", opcoes: Object.entries(DEPARTAMENTOS).map(([valor, nome]) => ({ valor, nome })) },
          { tipo: "selecao", nome: "situacao", rotulo: "Qualquer situação", opcoes: [
            { valor: "sem-preco", nome: "Sem preço" }, { valor: "margem-negativa", nome: "Margem negativa" },
            { valor: "margem-baixa", nome: "Margem abaixo de 15%" }, { valor: "sem-custo", nome: "Sem custo conhecido" },
          ] },
        ]} />
        {pag.total > pag.linhas.length && (
          <div className="mb-3"><Aviso>Mostrando {pag.linhas.length} de {pag.total} produtos. Use a busca ou os filtros para encontrar o restante.</Aviso></div>
        )}
        <Tabela legenda="Preços e margens" linhas={lista} colunas={colunas} chave={(l) => l.id} params={sp} caminho="/precificacao"
          vazio={<EstadoVazio icone={Tag} titulo={ind.ativos ? "Nenhum produto com esses filtros" : "Nenhum produto cadastrado"} />} />
      </div>
      <Card className="mt-6">
        <CardTitulo titulo="Últimas alterações de preço" descricao="Registro automático e permanente, com data e hora" />
        {historico.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted">Nenhuma alteração de preço registrada.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {historico.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span className="min-w-0 truncate text-text">{h.produto}</span>
                <span className="flex items-center gap-3 tabular-nums text-muted">
                  <span>{moeda(h.anterior)} → <b className="font-medium text-text">{moeda(h.novo)}</b></span>
                  <span className="text-xs text-subtle">{data(h.quando)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

import type { Metadata } from "next";
import { Receipt, Truck } from "lucide-react";
import { Abas, Aviso, CabecalhoPagina, Card, CardTitulo, EstadoVazio, GradeIndicadores, Indicador, LinkBotao } from "@/components/ui/basicos";
import { Tabela, type Coluna } from "@/components/ui/tabela";
import { BarraFiltros } from "@/components/ui/filtros";
import { Barras } from "@/components/ui/graficos";
import { FormImportarNfe } from "@/components/formularios";
import { contexto, podeGerir } from "@/server/contexto";
import { listarCompras, listarFornecedores, mensal, somarDias, type LinhaCompra } from "@/server/consultas";
import { data, mesCurto, moeda } from "@/lib/formato";
import { Grade2, opcoesProdutos, p, SemFilial, type Busca } from "../_comum";

export const metadata: Metadata = { title: "Compras" };

const colunas: Coluna<LinhaCompra>[] = [
  { id: "emissao", titulo: "Emissão", valor: (l) => l.emitidaEm, celula: (l) => <span className="tabular-nums">{data(l.emitidaEm)}</span> },
  { id: "nota", titulo: "NF-e", valor: (l) => Number(l.numero), celula: (l) => <span className="tabular-nums">{l.numero}/{l.serie}</span> },
  { id: "fornecedor", titulo: "Fornecedor", valor: (l) => l.fornecedor, celula: (l) => <span className="font-medium">{l.fornecedor}</span> },
  { id: "itens", titulo: "Lotes", alinhar: "direita", valor: (l) => l.itens, celula: (l) => l.itens, secundaria: true },
  { id: "total", titulo: "Valor", alinhar: "direita", valor: (l) => l.valorTotal, celula: (l) => moeda(l.valorTotal) },
  { id: "chave", titulo: "Chave de acesso", celula: (l) => <span className="font-mono text-xs text-subtle">{l.chave.replace(/(\d{4})(?=\d)/g, "$1 ").slice(0, 24)}…</span>, secundaria: true },
];

export default async function Compras({ searchParams }: { searchParams: Busca }) {
  const sp = await searchParams;
  const c = await contexto();
  const aba = p(sp, "aba") ?? "notas";
  if (!c.filial) return (<><CabecalhoPagina titulo="Compras" /><SemFilial /></>);

  const [todas, lista, fornecedores, meses, produtos] = await Promise.all([
    listarCompras(c),
    listarCompras(c, { q: p(sp, "q"), de: p(sp, "de"), ate: p(sp, "ate") }),
    listarFornecedores(c),
    mensal(c, 6),
    aba === "importar" ? opcoesProdutos(c) : Promise.resolve([]),
  ]);
  const limite = somarDias(-30);
  const recentes = todas.filter((x) => x.emitidaEm >= limite);
  const total30 = recentes.reduce((s, x) => s + x.valorTotal, 0);

  return (
    <>
      <CabecalhoPagina
        titulo="Compras"
        destaque={c.filial.nome}
        descricao="Notas fiscais de entrada. Cada importação cria os lotes com lote e validade e registra a entrada no estoque."
        acoes={aba !== "importar" && podeGerir(c) && <LinkBotao href="/compras?aba=importar" variante="primario">Importar NF-e</LinkBotao>}
      />
      <GradeIndicadores>
        <Indicador rotulo="Notas (30 dias)" valor={recentes.length} icone={Receipt} />
        <Indicador rotulo="Comprado (30 dias)" valor={moeda(total30)} />
        <Indicador rotulo="Ticket médio por nota" valor={moeda(recentes.length ? total30 / recentes.length : null)} />
        <Indicador rotulo="Fornecedores" valor={fornecedores.length} icone={Truck} href="/fornecedores" />
      </GradeIndicadores>

      <div className="mt-6">
        <Abas ativa={aba} abas={[
          { id: "notas", nome: "Notas recebidas", href: "/compras", contador: todas.length },
          { id: "importar", nome: "Importar NF-e", href: "/compras?aba=importar" },
        ]} />
        {aba === "importar" ? (
          podeGerir(c) ? (
            <Grade2>
              <Card>
                <CardTitulo titulo="Importar XML da NF-e" descricao={`Entrada na filial ${c.filial.nome}`} />
                <FormImportarNfe produtos={produtos} />
              </Card>
              <Card>
                <CardTitulo titulo="Como funciona" />
                <ol className="list-decimal space-y-2 pl-4 text-sm text-muted">
                  <li>O sistema valida a chave de acesso e recusa nota repetida.</li>
                  <li>Itens são reconhecidos pelo código de barras ou por vínculos já feitos com o fornecedor.</li>
                  <li>Itens novos pedem vínculo com um produto e o fator de conversão (ex.: caixa com 12).</li>
                  <li>Lote e validade vêm do grupo de rastreabilidade da nota, quando o fornecedor informa.</li>
                  <li>Nada é gravado até todos os itens estarem vinculados.</li>
                </ol>
              </Card>
            </Grade2>
          ) : (
            <Aviso tom="atencao">Só dono ou gerente pode importar notas de compra.</Aviso>
          )
        ) : (
          <Grade2>
            <div>
              <BarraFiltros filtros={[
                { tipo: "busca", nome: "q", rotulo: "Fornecedor, número ou chave" },
                { tipo: "data", nome: "de", rotulo: "Emitida de" },
                { tipo: "data", nome: "ate", rotulo: "Emitida até" },
              ]} />
              <Tabela legenda="Notas de compra" linhas={lista} colunas={colunas} chave={(l) => l.id} params={sp} caminho="/compras"
                vazio={<EstadoVazio icone={Receipt} titulo={todas.length ? "Nenhuma nota com esses filtros" : "Nenhuma nota importada"}
                  descricao={todas.length ? "Ajuste o período ou a busca." : "Importe o XML da primeira NF-e para alimentar estoque, custo e fornecedores."}
                  acao={!todas.length && <LinkBotao href="/compras?aba=importar" variante="primario">Importar NF-e</LinkBotao>} />} />
            </div>
            <Card>
              <CardTitulo titulo="Compras por mês" descricao="Valor total das notas (emissão)" />
              <Barras titulo="Compras por mês" rotulos={meses.map((m) => mesCurto(m.mes))} formatar={(v) => moeda(v)}
                series={[{ nome: "Compras", cor: "var(--accent)", valores: meses.map((m) => m.compras) }]} />
            </Card>
          </Grade2>
        )}
      </div>
    </>
  );
}

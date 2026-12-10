import type { Metadata } from "next";
import { ScanBarcode } from "lucide-react";
import { Aviso, CabecalhoPagina, Card, CardTitulo, EstadoVazio, GradeIndicadores, Indicador, Selo } from "@/components/ui/basicos";
import { Tabela, type Coluna } from "@/components/ui/tabela";
import { Progresso } from "@/components/ui/graficos";
import { contexto } from "@/server/contexto";
import { indicadores, listarProdutos, type LinhaProduto } from "@/server/consultas";
import { Grade2, Roteiro, type Busca } from "../_comum";

export const metadata: Metadata = { title: "PDV" };

const colunas: Coluna<LinhaProduto>[] = [
  { id: "nome", titulo: "Produto", valor: (l) => l.nome, celula: (l) => <span className="font-medium">{l.nome}</span> },
  { id: "bloqueio", titulo: "O que falta para vender", celula: (l) => (
    <span className="flex flex-wrap gap-1">
      {l.precoVenda === null && <Selo tom="critico">preço</Selo>}
      {!l.codigoBarras && l.unidade !== "KG" && <Selo tom="atencao">código de barras</Selo>}
      {!l.ncm && <Selo tom="atencao">NCM</Selo>}
    </span>
  ) },
  { id: "saldo", titulo: "Saldo", alinhar: "direita", valor: (l) => l.saldo, celula: (l) => l.saldo.toLocaleString("pt-BR"), secundaria: true },
];

export default async function Pdv({ searchParams }: { searchParams: Busca }) {
  const sp = await searchParams;
  const c = await contexto();
  // Item de balança (KG) é lido pela etiqueta da balança, não exige EAN próprio.
  const [ind, bloqueados] = await Promise.all([
    indicadores(c), listarProdutos(c, { situacao: "pendencia-pdv", apenasAtivos: true }),
  ]);
  const ativos = { length: ind.ativos };
  const prontos = { length: ind.vendaveis };

  return (
    <>
      <CabecalhoPagina
        titulo="PDV"
        situacao="planejado"
        descricao="O caixa ainda não está disponível. Enquanto isso, esta página mostra se o catálogo está pronto para vender no dia em que o PDV entrar."
      />
      <GradeIndicadores>
        <Indicador rotulo="Prontos para venda" valor={`${prontos.length}/${ativos.length}`} detalhe="com preço e código ou balança" icone={ScanBarcode} tom={prontos.length === ativos.length && ativos.length ? "bom" : "atencao"} />
        <Indicador rotulo="Sem preço" valor={ind.semPreco} tom="critico" href="/precificacao?situacao=sem-preco" />
        <Indicador rotulo="Sem código de barras" valor={ind.ativos - ind.vendaveis - ind.semPreco < 0 ? 0 : ind.ativos - ind.semPreco - ind.vendaveis} detalhe="com preço, sem código e fora da balança" />
        <Indicador rotulo="Vendas hoje" valor="—" detalhe="disponível com o PDV" />
      </GradeIndicadores>
      <Grade2>
        <Card>
          <CardTitulo titulo="Itens com pendência" descricao="Resolver antes de abrir o caixa" />
          <Tabela legenda="Produtos com pendência para venda" linhas={bloqueados} colunas={colunas} chave={(l) => l.id} params={sp} caminho="/pdv"
            vazio={<EstadoVazio icone={ScanBarcode} titulo={ativos.length ? "Catálogo pronto para vender" : "Nenhum produto cadastrado"} />} />
        </Card>
        <div className="space-y-6">
          <Card>
            <CardTitulo titulo="Prontidão do catálogo" />
            <div className="space-y-4">
              <Progresso rotulo="Com preço" atual={ind.ativos - ind.semPreco} total={ativos.length} />
              <Progresso rotulo="Com preço e identificáveis no caixa" atual={ind.vendaveis} total={ativos.length} tom="var(--info)" />
              <Progresso rotulo="Com NCM (NFC-e)" atual={ind.ativos - ind.semNcm} total={ativos.length} tom="var(--magenta)" />
            </div>
          </Card>
          <Roteiro itens={[
            { texto: "Catálogo com preço, código e baixa de estoque FEFO", pronto: true },
            { texto: "Tela de caixa com leitor de código de barras" },
            { texto: "Balança e etiquetas de peso variável" },
            { texto: "Pagamento: TEF/cartão e Pix integrados" },
            { texto: "Emissão de NFC-e", nota: "Depende do estado da filial" },
            { texto: "Abertura, sangria e fechamento de caixa" },
            { texto: "Operação offline com sincronização" },
          ]} />
          <Aviso>A baixa de estoque que o caixa vai usar já existe e está testada: sai primeiro o lote que vence antes, com trava contra venda duplicada.</Aviso>
        </div>
      </Grade2>
    </>
  );
}

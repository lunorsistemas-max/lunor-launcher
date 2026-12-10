import type { Metadata } from "next";
import { FileCheck2, Landmark } from "lucide-react";
import { Aviso, CabecalhoPagina, Card, CardTitulo, EstadoVazio, GradeIndicadores, Indicador, Selo } from "@/components/ui/basicos";
import { Tabela, type Coluna } from "@/components/ui/tabela";
import { Progresso } from "@/components/ui/graficos";
import { DEPARTAMENTOS } from "@/domain/produtos";
import { contexto } from "@/server/contexto";
import { indicadores, listarCompras, listarProdutos, type LinhaProduto } from "@/server/consultas";
import { Grade2, Roteiro, type Busca } from "../_comum";

export const metadata: Metadata = { title: "Fiscal" };

const colunas: Coluna<LinhaProduto>[] = [
  { id: "nome", titulo: "Produto", valor: (l) => l.nome, celula: (l) => <span className="font-medium">{l.nome}</span> },
  { id: "dep", titulo: "Departamento", valor: (l) => DEPARTAMENTOS[l.departamento], celula: (l) => DEPARTAMENTOS[l.departamento], secundaria: true },
  { id: "ean", titulo: "Código de barras", valor: (l) => l.codigoBarras, celula: (l) => l.codigoBarras ?? <span className="text-subtle">—</span> },
  { id: "pendencia", titulo: "Pendência", celula: (l) => <Selo tom="atencao">{!l.ncm ? "sem NCM" : "sem código de barras"}</Selo> },
];

export default async function Fiscal({ searchParams }: { searchParams: Busca }) {
  const sp = await searchParams;
  const c = await contexto();
  const [ind, pendentes, compras] = await Promise.all([
    indicadores(c), listarProdutos(c, { situacao: "sem-ncm", apenasAtivos: true }), listarCompras(c),
  ]);
  const comNcm = ind.ativos - ind.semNcm;
  const comEan = ind.comEan;
  const ativos = { length: ind.ativos };
  const ufs = [...new Set(c.filiais.map((f) => f.uf).filter(Boolean))];

  return (
    <>
      <CabecalhoPagina
        titulo="Fiscal"
        situacao="parcial"
        descricao="Qualidade do cadastro para emissão de nota e notas de entrada. A emissão de NFC-e depende do estado de cada filial e ainda não está ativa."
      />
      <GradeIndicadores>
        <Indicador rotulo="Produtos com NCM" valor={`${comNcm}/${ativos.length}`} tom={ind.semNcm ? "atencao" : "bom"} icone={Landmark} />
        <Indicador rotulo="Com código de barras" valor={`${comEan}/${ativos.length}`} />
        <Indicador rotulo="NF-e de entrada" valor={compras.length} detalhe="importadas nesta filial" icone={FileCheck2} href="/compras" />
        <Indicador rotulo="NFC-e emitidas" valor="0" detalhe="emissão ainda não ativa" />
      </GradeIndicadores>
      <Grade2>
        <Card>
          <CardTitulo titulo="Produtos sem NCM" descricao="Sem NCM não é possível emitir NFC-e para o item" />
          <Tabela legenda="Pendências fiscais" linhas={pendentes} colunas={colunas} chave={(l) => l.id} params={sp} caminho="/fiscal"
            vazio={<EstadoVazio icone={FileCheck2} titulo={ativos.length ? "Todos os produtos têm NCM" : "Nenhum produto cadastrado"} />} />
        </Card>
        <div className="space-y-6">
          <Card>
            <CardTitulo titulo="Prontidão do cadastro" />
            <div className="space-y-4">
              <Progresso rotulo="NCM preenchido" atual={comNcm} total={ativos.length} />
              <Progresso rotulo="Código de barras" atual={comEan} total={ativos.length} tom="var(--info)" />
            </div>
          </Card>
          <Roteiro titulo="Emissão e obrigações" itens={[
            { texto: "Leitura e validação de NF-e de entrada", pronto: true },
            { texto: "NCM e CEST no cadastro de produtos", pronto: true },
            { texto: "Emissão de NFC-e", nota: `Regras do estado: ${ufs.length ? ufs.join(", ") : "defina a UF das filiais"}. SP e CE podem exigir SAT/MF-e.` },
            { texto: "Tributação por NCM/CEST e ICMS-ST" },
            { texto: "Arquivos para o contador (SPED Fiscal)" },
            { texto: "Certificado digital A1 e homologação na SEFAZ" },
          ]} />
          <Aviso tom="atencao">As regras tributárias variam por estado e mudam com frequência. Antes de emitir, o cadastro fiscal precisa ser validado pelo contador da loja.</Aviso>
        </div>
      </Grade2>
    </>
  );
}

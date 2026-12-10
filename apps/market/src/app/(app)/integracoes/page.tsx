import type { Metadata } from "next";
import { Database, FileCode2, Landmark, Plug, Receipt, Scale, ShieldCheck, Store, CreditCard } from "lucide-react";
import { CabecalhoPagina, Card, GradeIndicadores, Indicador, Selo } from "@/components/ui/basicos";
import { supabaseConfigurado } from "@/server/auth";
import { contexto } from "@/server/contexto";
import { listarCompras } from "@/server/consultas";

export const metadata: Metadata = { title: "Integrações" };

type Estado = "conectado" | "disponivel" | "nao-configurado" | "planejado";
const SELO: Record<Estado, { nome: string; tom: "bom" | "info" | "atencao" | "neutro" }> = {
  conectado: { nome: "Conectado", tom: "bom" },
  disponivel: { nome: "Disponível", tom: "info" },
  "nao-configurado": { nome: "Não configurado", tom: "atencao" },
  planejado: { nome: "Planejado", tom: "neutro" },
};

export default async function Integracoes() {
  const c = await contexto();
  const notas = c.filial ? (await listarCompras(c)).length : 0;
  const bancoProducao = Boolean(process.env.DATABASE_URL);

  const itens: { nome: string; descricao: string; estado: Estado; icone: typeof Plug; detalhe?: string }[] = [
    { nome: "Banco de dados", icone: Database, estado: "conectado",
      descricao: bancoProducao ? "Postgres (Supabase), com isolamento por organização e filial no próprio banco." : "Banco local de desenvolvimento (PGlite). Em produção, Supabase.",
      detalhe: bancoProducao ? "produção" : "desenvolvimento" },
    { nome: "Login (Supabase Auth)", icone: ShieldCheck, estado: supabaseConfigurado() ? "conectado" : "nao-configurado",
      descricao: "Contas de usuário com sessão verificada no servidor." },
    { nome: "Importação de NF-e (XML)", icone: FileCode2, estado: "disponivel",
      descricao: "Leitura do XML do fornecedor com validação da chave, lote e validade.", detalhe: `${notas} nota(s) nesta filial` },
    { nome: "Manifesto e download na SEFAZ", icone: Receipt, estado: "planejado",
      descricao: "Buscar automaticamente as NF-e emitidas contra o CNPJ da loja, sem depender do fornecedor." },
    { nome: "Emissão de NFC-e / SAT", icone: Landmark, estado: "planejado",
      descricao: "Depende da UF da filial e do certificado digital A1." },
    { nome: "TEF e Pix", icone: CreditCard, estado: "planejado", descricao: "Pagamentos integrados ao caixa." },
    { nome: "Balanças e etiquetas", icone: Scale, estado: "planejado", descricao: "Carga de preços para balanças e leitura de etiqueta de peso variável." },
    { nome: "RMS Order (loja online)", icone: Store, estado: "planejado", descricao: "Vitrine e pedidos online da Lunor, ligados ao estoque real." },
  ];

  return (
    <>
      <CabecalhoPagina titulo="Integrações" situacao="parcial" descricao="O que está conectado de verdade e o que ainda vai chegar. Nenhuma integração aparece como ativa sem estar funcionando." />
      <GradeIndicadores>
        <Indicador rotulo="Conectadas" valor={itens.filter((i) => i.estado === "conectado").length} tom="bom" />
        <Indicador rotulo="Disponíveis" valor={itens.filter((i) => i.estado === "disponivel").length} />
        <Indicador rotulo="A configurar" valor={itens.filter((i) => i.estado === "nao-configurado").length} tom="atencao" />
        <Indicador rotulo="Planejadas" valor={itens.filter((i) => i.estado === "planejado").length} />
      </GradeIndicadores>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {itens.map((i) => {
          const I = i.icone;
          return (
            <Card key={i.nome}>
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-surface-3"><I aria-hidden className="size-5 text-accent" /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-medium text-text">{i.nome}</h2>
                    <Selo tom={SELO[i.estado].tom}>{SELO[i.estado].nome}</Selo>
                  </div>
                  <p className="mt-1 text-sm text-muted">{i.descricao}</p>
                  {i.detalhe && <p className="mt-1 text-xs text-subtle">{i.detalhe}</p>}
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}

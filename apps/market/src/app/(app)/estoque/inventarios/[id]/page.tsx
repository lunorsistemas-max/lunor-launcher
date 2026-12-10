import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Aviso, CabecalhoPagina, LinkBotao, Selo } from "@/components/ui/basicos";
import { Contagem } from "@/components/estoque/contagem";
import { AcoesInventario, Comparacao } from "@/components/estoque/revisao";
import { ROTULO_STATUS } from "@/domain/inventario";
import { contexto, podeGerir } from "@/server/contexto";
import { inventario } from "@/server/consultas";
import { data } from "@/lib/formato";

export const metadata: Metadata = { title: "Inventário" };

export default async function PaginaInventario({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await contexto();
  const r = await inventario(c, id);
  if (!r) notFound();
  const { inv, itens, comparacao } = r;
  const gerir = podeGerir(c);
  const rodada = inv.status === "segunda_contagem" ? 2 : 1;
  const contando = inv.status === "contagem" || inv.status === "segunda_contagem";
  const lista = (rodada === 2 ? itens.filter((i) => i.precisaSegunda) : itens).map((i) => ({
    produtoId: i.produtoId, nome: i.nome, codigoBarras: i.codigoBarras, unidade: i.unidade,
    contado: rodada === 2 ? i.contagem2 : i.contagem1,
  }));

  return (
    <>
      <CabecalhoPagina
        titulo={`Inventário nº ${inv.numero}`}
        destaque={inv.tipo === "geral" ? "geral" : "rotativo"}
        descricao={`Aberto em ${data(inv.criadoEm)} · ${itens.length} produto(s)${inv.cega ? " · contagem cega" : ""}${inv.observacao ? ` · ${inv.observacao}` : ""}`}
        acoes={
          <>
            <Selo tom={inv.status === "aprovado" ? "bom" : inv.status === "revisao" ? "atencao" : inv.status === "cancelado" ? "neutro" : "info"}>{ROTULO_STATUS[inv.status]}</Selo>
            <LinkBotao href="/estoque/inventarios">Todos os inventários</LinkBotao>
            {gerir && <AcoesInventario id={inv.id} status={inv.status} segunda={inv.segundaContagem} />}
          </>
        }
      />

      {contando && (
        <>
          {rodada === 2 && (
            <div className="mb-4"><Aviso tom="atencao">Segunda contagem: só os itens que divergiram na primeira. Conte de novo, de preferência com outra pessoa.</Aviso></div>
          )}
          <Contagem inventarioId={inv.id} itens={lista} rodada={rodada} />
        </>
      )}

      {inv.status === "revisao" && !gerir && (
        <Aviso>Contagem encerrada. O gerente está revisando as diferenças.</Aviso>
      )}
      {inv.status === "cancelado" && <Aviso>Inventário cancelado. O estoque não foi alterado.</Aviso>}

      {comparacao && (
        <div className="mt-6">
          <Comparacao id={inv.id} linhas={comparacao} status={inv.status} />
        </div>
      )}
      {gerir && contando && inv.cega && !comparacao && (
        <p className="mt-4 text-xs text-muted">Contagem cega: a comparação com o sistema aparece ao encerrar a contagem.</p>
      )}
    </>
  );
}

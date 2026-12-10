import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Boxes, History, Tag } from "lucide-react";
import { CabecalhoPagina, Card, CardTitulo, LinkBotao, Selo } from "@/components/ui/basicos";
import { FormProduto } from "@/components/produtos/form-produto";
import { DEPARTAMENTOS } from "@/domain/produtos";
import { contexto, podeGerir } from "@/server/contexto";
import { categorias, opcoesFornecedores, produto, situacaoProduto } from "@/server/consultas";
import { data, moeda, numero, percentual } from "@/lib/formato";
import { p as param, type Busca } from "../../_comum";

export const metadata: Metadata = { title: "Produto" };

export default async function FichaProduto({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Busca }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const c = await contexto();
  const prod = await produto(c, id);
  if (!prod) notFound();
  const [cats, forn, sit] = await Promise.all([categorias(c), opcoesFornecedores(c), situacaoProduto(c, id)]);
  const custo = sit.custoMedio ?? prod.custoReferencia ?? null;
  const margem = prod.precoVenda && custo !== null ? ((prod.precoVenda - custo) / prod.precoVenda) * 100 : null;
  const markup = prod.precoVenda && custo ? ((prod.precoVenda - custo) / custo) * 100 : null;
  const gerir = podeGerir(c);

  return (
    <>
      <CabecalhoPagina
        titulo={prod.nome}
        descricao={[DEPARTAMENTOS[prod.departamento], prod.categoriaNome, prod.subcategoriaNome, prod.marca].filter(Boolean).join(" · ")}
        acoes={<><LinkBotao href={`/estoque?q=${encodeURIComponent(prod.codigoBarras ?? prod.nome)}`}>Ver lotes</LinkBotao><LinkBotao href="/produtos">Catálogo</LinkBotao></>}
      />
      {param(sp, "criado") === "1" && (
        <p role="status" className="mb-4 rounded-xl border border-success/40 bg-success/10 px-3 py-2 text-sm">Produto cadastrado. Ele já aparece no estoque, nas compras, na precificação e para o PDV.</p>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div>
          {gerir ? (
            <FormProduto produto={prod} categorias={cats} fornecedores={forn} custoMedio={sit.custoMedio} />
          ) : (
            <Card><CardTitulo titulo="Cadastro" descricao="Seu perfil pode consultar; só dono ou gerente edita." />
              <dl className="grid gap-2 text-sm sm:grid-cols-2">
                {[["Código de barras", prod.codigoBarras], ["Código interno", prod.codigoInterno], ["Unidade", prod.unidade], ["NCM", prod.ncm], ["Preço", moeda(prod.precoVenda)]].map(([k, v]) => (
                  <div key={k as string}><dt className="text-muted">{k}</dt><dd className="text-text">{v || "—"}</dd></div>
                ))}
              </dl>
            </Card>
          )}
        </div>
        <aside className="space-y-4">
          <Card>
            <div className="flex items-center gap-2">
              <Selo tom={prod.ativo ? "bom" : "neutro"}>{prod.ativo ? "Ativo" : "Inativo"}</Selo>
              {prod.precoVenda === undefined && <Selo tom="atencao">sem preço</Selo>}
              {prod.pesavel && <Selo tom="info">pesável</Selo>}
            </div>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between gap-3"><dt className="flex items-center gap-1.5 text-muted"><Boxes className="size-4" /> Saldo em {c.filial?.nome ?? "—"}</dt><dd className="tabular-nums text-text">{numero(sit.saldo)} {prod.unidade}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Lotes com saldo</dt><dd className="tabular-nums text-text">{sit.lotes}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Custo médio (lotes)</dt><dd className="tabular-nums text-text">{moeda(sit.custoMedio)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Último custo de compra</dt><dd className="tabular-nums text-text">{moeda(sit.ultimoCusto)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="flex items-center gap-1.5 text-muted"><Tag className="size-4" /> Preço</dt><dd className="tabular-nums text-text">{moeda(prod.precoVenda)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">Margem / markup</dt><dd className={margem !== null && margem < 0 ? "tabular-nums text-danger" : "tabular-nums text-text"}>{percentual(margem)} / {percentual(markup)}</dd></div>
            </dl>
            <p className="mt-3 text-xs text-subtle">Cadastrado em {data(prod.criadoEm)} · alterado em {data(prod.atualizadoEm)}</p>
          </Card>
          <Card>
            <CardTitulo titulo="Histórico de preço" />
            {sit.precos.length === 0 ? <p className="text-sm text-muted">Sem preço registrado.</p> : (
              <ul className="space-y-2 text-sm">
                {sit.precos.map((h, i) => (
                  <li key={i} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-muted"><History className="size-3.5" /> {data(h.quando)}</span>
                    <span className="tabular-nums text-text">{h.anterior === null ? "" : `${moeda(h.anterior)} → `}{moeda(h.novo)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </aside>
      </div>
    </>
  );
}

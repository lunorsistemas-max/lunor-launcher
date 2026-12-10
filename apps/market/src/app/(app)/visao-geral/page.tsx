import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, Boxes, Package, Receipt, Trash2 } from "lucide-react";
import { Card, CardTitulo, CabecalhoPagina, EstadoVazio, GradeIndicadores, Indicador, LinkBotao, Selo } from "@/components/ui/basicos";
import { Barras } from "@/components/ui/graficos";
import { Modal } from "@/components/ui/modal";
import { FormEntrada, FormNovoProduto } from "@/components/formularios";
import { contexto } from "@/server/contexto";
import { alertasValidade, resumoGeral } from "@/server/consultas";
import { data, moeda, numero } from "@/lib/formato";
import { Grade2, opcoesProdutos, SemFilial } from "../_comum";

export const metadata: Metadata = { title: "Visão Geral" };

export default async function VisaoGeral() {
  const c = await contexto();
  const [r, alertas, produtos] = await Promise.all([resumoGeral(c), alertasValidade(c, 7), opcoesProdutos(c)]);
  const primeiroNome = c.usuario.email.split("@")[0];
  const f = r.filial;
  const ativos = Number(r.produtos.ativos);

  return (
    <>
      <CabecalhoPagina
        titulo={`Olá, ${primeiroNome}.`}
        destaque={c.filial ? c.filial.nome : undefined}
        descricao="O estado da loja agora — tudo calculado a partir do estoque, das compras e das movimentações registradas."
        acoes={
          <>
            <Modal gatilho="Novo produto" titulo="Cadastrar produto" variante="secundario"><FormNovoProduto /></Modal>
            {c.filial && <Modal gatilho="Lançar entrada" titulo="Entrada de estoque" descricao={c.filial.nome}><FormEntrada produtos={produtos} /></Modal>}
          </>
        }
      />

      {!f ? (
        <SemFilial />
      ) : ativos === 0 ? (
        <EstadoVazio
          icone={Package}
          titulo="Sua loja ainda está vazia"
          descricao="Comece cadastrando produtos ou importando a NF-e de uma compra: os produtos, lotes e validades entram de uma vez."
          acao={<div className="flex flex-wrap justify-center gap-2"><LinkBotao href="/compras?aba=importar" variante="primario">Importar NF-e</LinkBotao><LinkBotao href="/produtos?novo=1">Cadastrar produto</LinkBotao></div>}
        />
      ) : (
        <>
          <GradeIndicadores>
            <Indicador rotulo="Capital em estoque" valor={moeda(f.valorEstoque)} detalhe="Saldo × custo de entrada" icone={Boxes} href="/estoque" />
            <Indicador
              rotulo="Validade"
              valor={`${f.vencidos} / ${f.vencendo}`}
              detalhe="lotes vencidos / vencendo em 7 dias"
              tom={f.vencidos ? "critico" : f.vencendo ? "atencao" : "bom"}
              icone={AlertTriangle}
              href="/estoque?aba=validade"
            />
            <Indicador rotulo="Perdas (30 dias)" valor={moeda(f.perdasValor)} detalhe={`${f.perdasQtd} registro(s) a custo`} tom={f.perdasValor ? "atencao" : "neutro"} icone={Trash2} href="/relatorios" />
            <Indicador rotulo="Compras (30 dias)" valor={moeda(f.comprasTotal)} detalhe={`${f.comprasQtd} nota(s) importada(s)`} icone={Receipt} href="/compras" />
          </GradeIndicadores>

          <Grade2>
            <Card>
              <CardTitulo titulo="Movimentação de estoque" descricao="Quantidades por dia nos últimos 14 dias" />
              <Barras
                titulo="Movimentação de estoque nos últimos 14 dias"
                rotulos={f.serie.map((s) => s.dia.slice(8, 10) + "/" + s.dia.slice(5, 7))}
                series={[
                  { nome: "Entradas", cor: "var(--accent)", valores: f.serie.map((s) => s.entradas) },
                  { nome: "Saídas", cor: "var(--info)", valores: f.serie.map((s) => s.saidas) },
                  { nome: "Perdas", cor: "var(--magenta)", valores: f.serie.map((s) => s.perdas) },
                ]}
              />
            </Card>
            <Card>
              <CardTitulo titulo="Catálogo" descricao={`${numero(ativos)} produtos ativos`} />
              <ul className="space-y-2 text-sm">
                {[
                  { rotulo: "Sem preço de venda", v: Number(r.produtos.sem_preco), href: "/produtos?situacao=sem-preco" },
                  { rotulo: "Abaixo do estoque mínimo", v: f.abaixoMinimo, href: "/produtos?situacao=abaixo-minimo" },
                  { rotulo: "Sem NCM (fiscal)", v: Number(r.produtos.sem_ncm), href: "/fiscal" },
                ].map((i) => (
                  <li key={i.rotulo}>
                    <Link href={i.href} className="flex items-center justify-between rounded-lg px-2 py-2 hover:bg-surface-2">
                      <span className="text-muted">{i.rotulo}</span>
                      <Selo tom={i.v ? "atencao" : "bom"}>{i.v}</Selo>
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          </Grade2>

          <Card className="mt-6">
            <CardTitulo
              titulo="Precisa de atenção"
              descricao="Lotes vencidos ou vencendo nos próximos 7 dias"
              acao={<LinkBotao href="/estoque?aba=validade" variante="fantasma">Ver todos</LinkBotao>}
            />
            {alertas.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">Nenhum lote vencido ou perto de vencer.</p>
            ) : (
              <ul className="divide-y divide-border">
                {alertas.slice(0, 6).map((a) => (
                  <li key={a.loteId} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="min-w-0">
                      <span className="block truncate text-text">{a.produto}</span>
                      <span className="text-xs text-subtle">{a.lote ? `Lote ${a.lote} · ` : ""}validade {data(a.validade)}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-3">
                      <span className="tabular-nums text-muted">{numero(Number(a.quantidade))}</span>
                      <Selo tom={a.diasParaVencer < 0 ? "critico" : "atencao"}>
                        {a.diasParaVencer < 0 ? `vencido há ${-a.diasParaVencer}d` : a.diasParaVencer === 0 ? "vence hoje" : `${a.diasParaVencer}d`}
                      </Selo>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </>
  );
}

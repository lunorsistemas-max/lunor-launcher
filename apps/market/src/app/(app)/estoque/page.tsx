import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle, ArchiveX, Boxes, CalendarClock, ClipboardCheck, History, PackageMinus, PackagePlus, Repeat, Scale, Snail, TrendingUp, Warehouse,
} from "lucide-react";
import { Abas, CabecalhoPagina, Card, CardTitulo, cn, EstadoVazio, GradeIndicadores, Indicador, LinkBotao, Selo } from "@/components/ui/basicos";
import { Tabela } from "@/components/ui/tabela";
import { BarraFiltros } from "@/components/ui/filtros";
import { Modal } from "@/components/ui/modal";
import { Ranking } from "@/components/ui/graficos";
import { FormMovimentacao } from "@/components/estoque/form-movimentacao";
import { FormConfig } from "@/components/estoque/forms";
import { DEPARTAMENTOS } from "@/domain/produtos";
import { ROTULO_STATUS, type StatusInventario } from "@/domain/inventario";
import { contexto, podeGerir } from "@/server/contexto";
import { listarLotes, listarMovimentos, locais, locaisDestino, opcoesFornecedores, painel, somarDias } from "@/server/consultas";
import { data, moeda, numero } from "@/lib/formato";
import { colunasLoteCompleto, colunasMov, TIPO } from "../_estoque";
import { opcoesProdutos, p, SemFilial, type Busca } from "../_comum";

export const metadata: Metadata = { title: "Estoque" };

const deps = Object.entries(DEPARTAMENTOS).map(([valor, nome]) => ({ valor, nome }));

export default async function Estoque({ searchParams }: { searchParams: Busca }) {
  const sp = await searchParams;
  const c = await contexto();
  const aba = p(sp, "aba") ?? "painel";
  if (!c.filial) return (<><CabecalhoPagina titulo="Estoque" /><SemFilial /></>);
  const filial = c.filial;

  const [pn, produtos, meusLocais, destinos, fornecedores] = await Promise.all([
    painel(c), opcoesProdutos(c), locais(c), locaisDestino(c), opcoesFornecedores(c),
  ]);
  const k = pn!;
  const { cfg } = k;

  const prazo = p(sp, "dias");
  const ate = aba === "validade" ? p(sp, "ate") ?? somarDias(prazo ? Number(prazo) : cfg.diasAlerta) : undefined;
  const lotes = aba === "lotes" || aba === "validade"
    ? await listarLotes(c, { q: p(sp, "q"), ate, departamento: p(sp, "departamento"), local: p(sp, "local") })
    : [];
  const movs = aba === "movimentacoes"
    ? await listarMovimentos(c, { tipo: p(sp, "tipo"), de: p(sp, "de"), ate: p(sp, "ate"), departamento: p(sp, "departamento") })
    : aba === "painel" ? await listarMovimentos(c, { limite: 8 }) : [];

  const opLocais = meusLocais.filter((l) => l.ativo).map((l) => ({ id: l.id, nome: l.nome }));
  const opDestinos = destinos.map((d) => ({ valor: `${d.filial_id}|${d.id}`, nome: d.filial_id === filial.id ? d.nome : `${d.filial} › ${d.nome}` }));
  const todosLotes = aba === "painel" || aba === "movimentacoes" ? await listarLotes(c) : lotes;
  const opLotes = todosLotes.map((l) => ({
    id: l.id, produtoId: l.produtoId,
    nome: `${l.lote ?? "sem lote"} · ${l.local} · ${numero(l.quantidade - l.reservado)} ${l.unidade}${l.validade ? ` · vence ${data(l.validade)}` : ""}`,
  }));
  const colunas = colunasLoteCompleto(cfg.diasAlerta, cfg.diasCritico);

  return (
    <>
      <CabecalhoPagina
        titulo="Estoque"
        destaque={filial.nome}
        descricao="Saldo por lote, local e validade. Nada muda sem uma movimentação registrada no livro."
        acoes={
          <>
            <LinkBotao href="/estoque/inventarios"><ClipboardCheck aria-hidden className="size-4" />Inventários</LinkBotao>
            <LinkBotao href="/estoque/locais"><Warehouse aria-hidden className="size-4" />Locais</LinkBotao>
            <Modal gatilho="Nova movimentação" titulo="Nova movimentação" descricao={filial.nome} largura="max-w-2xl"
              abertoInicial={p(sp, "mov") !== undefined || p(sp, "entrada") === "1" || p(sp, "perda") === "1"}>
              <FormMovimentacao produtos={produtos} locais={opLocais} destinos={opDestinos} lotes={opLotes}
                fornecedores={fornecedores.map((f) => ({ id: f.id, nome: f.nome }))}
                tipoInicial={p(sp, "perda") === "1" ? "perda" : p(sp, "mov") || "entrada"} />
            </Modal>
          </>
        }
      />

      <Abas
        ativa={aba}
        abas={[
          { id: "painel", nome: "Painel", href: "/estoque" },
          { id: "lotes", nome: "Lotes", href: "/estoque?aba=lotes" },
          { id: "validade", nome: "Validade", href: "/estoque?aba=validade", contador: k.vencidos + k.vencendo },
          { id: "movimentacoes", nome: "Movimentações", href: "/estoque?aba=movimentacoes" },
        ]}
      />

      {aba === "painel" && (
        <>
          <GradeIndicadores>
            <Indicador rotulo="Valor do estoque (custo)" valor={moeda(k.valor)} icone={Boxes} href="/estoque?aba=lotes" />
            <Indicador rotulo="Produtos com saldo" valor={numero(k.skus)} icone={PackagePlus} href="/estoque?aba=lotes" />
            <Indicador rotulo="Abaixo do mínimo" valor={k.abaixoMinimo} tom={k.abaixoMinimo ? "atencao" : "bom"} icone={PackageMinus} href="/produtos?situacao=abaixo-minimo" />
            <Indicador rotulo="Sem estoque" valor={k.semEstoque} tom={k.semEstoque ? "critico" : "bom"} icone={ArchiveX} href="/produtos?situacao=sem-estoque" />
            <Indicador rotulo="Acima do máximo" valor={k.excesso} tom={k.excesso ? "atencao" : "neutro"} icone={Scale} href="/produtos?situacao=acima-maximo" />
            <Indicador rotulo={`Vencendo em ${cfg.diasAlerta} dias`} valor={k.vencendo} tom={k.vencendo ? "atencao" : "bom"} icone={CalendarClock}
              detalhe={k.valorVencendo ? `${moeda(k.valorVencendo)} a custo` : undefined} href="/estoque?aba=validade" />
            <Indicador rotulo="Lotes vencidos com saldo" valor={k.vencidos} tom={k.vencidos ? "critico" : "bom"} icone={AlertTriangle} href="/estoque?aba=validade" />
            <Indicador rotulo="Ajustes em 30 dias" valor={k.ajustesRecentes} tom={k.ajustesRecentes ? "atencao" : "neutro"} icone={Repeat} href="/estoque?aba=movimentacoes&tipo=ajuste" />
          </GradeIndicadores>

          <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-3">
            <Card>
              <CardTitulo titulo="Maior giro" descricao="Saídas e consumo nos últimos 30 dias" acao={<TrendingUp aria-hidden className="size-4 text-accent" />} />
              {k.giro.length ? (
                <Ranking itens={k.giro.map((g) => ({ rotulo: g.nome, valor: g.saida, detalhe: g.unidade }))} formatar={numero} />
              ) : <p className="text-sm text-muted">Nenhuma saída registrada nos últimos 30 dias.</p>}
            </Card>
            <Card>
              <CardTitulo titulo="Sem giro" descricao={`Com saldo e sem saída há ${cfg.diasParado}+ dias`} acao={<Snail aria-hidden className="size-4 text-accent" />} />
              {k.parados.length ? (
                <ul className="-mx-1 divide-y divide-border">
                  {k.parados.map((x) => (
                    <li key={x.produtoId} className="flex items-center justify-between gap-3 px-1 py-2 text-sm">
                      <Link href={`/produtos/${x.produtoId}`} className="min-w-0 truncate text-text hover:text-accent">{x.nome}</Link>
                      <span className="shrink-0 text-right tabular-nums text-muted">
                        {moeda(x.valor)}
                        <span className="block text-xs text-subtle">{x.ultimaSaida ? `última saída ${data(x.ultimaSaida)}` : "nunca saiu"}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted">Nenhum produto parado. Capital girando.</p>}
            </Card>
            <Card>
              <CardTitulo titulo="Divergências de inventário" descricao="Inventários com diferença aguardando decisão"
                acao={<Link href="/estoque/inventarios" className="text-xs text-accent hover:underline">Ver todos</Link>} />
              {k.divergencias.length ? (
                <ul className="-mx-1 divide-y divide-border">
                  {k.divergencias.map((d) => (
                    <li key={d.inventarioId}>
                      <Link href={`/estoque/inventarios/${d.inventarioId}`} className="flex items-center justify-between gap-3 px-1 py-2 text-sm hover:text-accent">
                        <span>Inventário nº {d.numero}</span>
                        <span className="flex items-center gap-2">
                          <Selo tom="atencao">{d.itens} item(ns)</Selo>
                          <span className="text-xs text-subtle">{ROTULO_STATUS[d.status as StatusInventario] ?? d.status}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted">Nenhuma divergência pendente.</p>}
            </Card>
          </div>

          <Card className="mt-4">
            <CardTitulo titulo="Últimas movimentações" descricao="Do livro de estoque, com responsável"
              acao={<Link href="/estoque?aba=movimentacoes" className="text-xs text-accent hover:underline">Ver livro</Link>} />
            {movs.length ? (
              <ul className="-mx-1 divide-y divide-border">
                {movs.map((m) => (
                  <li key={m.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-1 py-2 text-sm">
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-2">
                        <Selo tom={TIPO[m.tipo]?.tom}>{TIPO[m.tipo]?.nome ?? m.tipo}</Selo>
                        <span className="truncate text-text">{m.produto}</span>
                      </span>
                      <span className="block truncate text-xs text-subtle">{data(m.data)} · {m.origem} → {m.destino}{m.responsavel ? ` · ${m.responsavel}` : ""}</span>
                    </span>
                    <span className="shrink-0 tabular-nums text-muted">{m.quantidade > 0 && m.tipo !== "reserva" && m.tipo !== "liberacao" ? "+" : ""}{numero(m.quantidade)} {m.unidade}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">Nenhuma movimentação ainda.</p>}
          </Card>
        </>
      )}

      {aba === "lotes" && (
        <>
          <BarraFiltros filtros={[
            { tipo: "busca", nome: "q", rotulo: "Produto, código, lote ou documento" },
            { tipo: "selecao", nome: "local", rotulo: "Todos os locais", opcoes: meusLocais.map((l) => ({ valor: l.id, nome: l.nome })) },
            { tipo: "selecao", nome: "departamento", rotulo: "Todos os departamentos", opcoes: deps },
          ]} />
          <p className="mb-3 text-xs text-muted">A ordem é a de saída: o lote que vence primeiro é o primeiro a ser baixado (FEFO).</p>
          <Tabela legenda="Lotes com saldo" linhas={lotes} colunas={colunas} chave={(l) => l.id} params={sp} caminho="/estoque"
            vazio={<EstadoVazio icone={Boxes} titulo="Nenhum lote com saldo" descricao="Lance uma entrada ou importe uma NF-e para começar." />} />
        </>
      )}

      {aba === "validade" && (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted">Consultar próximos</span>
            {[3, 7, 15, 30, 60, 90].map((d) => (
              <Link key={d} href={`/estoque?aba=validade&dias=${d}`}
                className={cn("rounded-full px-3 py-1 tabular-nums", (prazo ? Number(prazo) : cfg.diasAlerta) === d && !p(sp, "ate") ? "bg-surface-3 text-text" : "text-muted hover:text-text")}>
                {d} dias
              </Link>
            ))}
          </div>
          <BarraFiltros filtros={[
            { tipo: "busca", nome: "q", rotulo: "Produto, código ou lote" },
            { tipo: "selecao", nome: "departamento", rotulo: "Todos os departamentos", opcoes: deps },
            { tipo: "data", nome: "ate", rotulo: "Vence até" },
          ]} />
          <Tabela legenda="Lotes por validade" linhas={lotes.filter((l) => l.validade)} colunas={colunas} chave={(l) => l.id} params={sp} caminho="/estoque"
            vazio={<EstadoVazio icone={CalendarClock} titulo={`Nenhum lote vencendo até ${data(ate)}`} descricao="Escolha um prazo maior para ampliar a consulta." />} />
          {podeGerir(c) && (
            <Card className="mt-6">
              <CardTitulo titulo="Alertas de validade" descricao="Valem para todas as lojas da organização e para as notificações." />
              <FormConfig diasAlerta={cfg.diasAlerta} diasCritico={cfg.diasCritico} diasParado={cfg.diasParado} />
            </Card>
          )}
        </>
      )}

      {aba === "movimentacoes" && (
        <>
          <BarraFiltros filtros={[
            { tipo: "selecao", nome: "tipo", rotulo: "Todos os tipos", opcoes: Object.entries(TIPO).map(([valor, t]) => ({ valor, nome: t.nome })) },
            { tipo: "selecao", nome: "departamento", rotulo: "Todos os departamentos", opcoes: deps },
            { tipo: "data", nome: "de", rotulo: "De" },
            { tipo: "data", nome: "ate", rotulo: "Até" },
          ]} />
          <Tabela legenda="Livro de movimentações" linhas={movs} colunas={colunasMov} chave={(l) => l.id} params={sp} caminho="/estoque"
            vazio={<EstadoVazio icone={History} titulo="Nenhuma movimentação no período" descricao="Toda entrada, saída, transferência, perda ou ajuste aparece aqui com responsável e motivo." />} />
        </>
      )}
    </>
  );
}

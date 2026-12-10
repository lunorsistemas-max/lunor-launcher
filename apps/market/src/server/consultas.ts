import "server-only";
import type { Tx } from "@/db/types";
import { lerConfig, listarLocais, lotesAVencer, painelEstoque } from "@/domain/estoque";
import { compararInventario, itensParaContar, listarInventarios, obterInventario } from "@/domain/inventario";
import { convitesPendentes } from "@/domain/equipe";
import { listarCategorias, obterProduto } from "@/domain/produtos";
import {
  indicadoresProdutos, listarCatalogo, publicaveisPorDepartamento,
  type FiltroCatalogo, type Indicadores, type LinhaCatalogo,
} from "@/domain/indicadores";
import { comoUsuario, podeGerir, type Contexto } from "./contexto";

/** Data de hoje no fuso de Brasília (validade é por dia de calendário). */
export function hojeBR() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

/** Hoje + `dias` (pode ser negativo), em AAAA-MM-DD no fuso de Brasília. */
export function somarDias(dias: number) {
  const d = new Date(`${hojeBR()}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

const n = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));

// ------------------------------------------------------------ visão geral

export type SerieDia = { dia: string; entradas: number; saidas: number; perdas: number };

export async function resumoGeral(c: Contexto) {
  const hoje = hojeBR();
  return comoUsuario(async (tx) => {
    const [p] = await tx.query<Record<string, string>>(
      `select count(*) filter (where ativo) as ativos,
              count(*) filter (where ativo and preco_venda is null) as sem_preco,
              count(*) filter (where ativo and ncm is null) as sem_ncm
         from produtos where org_id = $1`,
      [c.org.id],
    );
    if (!c.filial) return { produtos: p, filial: null };
    const f = c.filial.id;
    const [e] = await tx.query<Record<string, string>>(
      `select coalesce(sum(quantidade * coalesce(custo_unitario, 0)), 0) as valor,
              count(*) filter (where quantidade > 0 and validade < $2::date) as vencidos,
              count(*) filter (where quantidade > 0 and validade between $2::date and $2::date + 7) as vencendo
         from lotes where filial_id = $1`,
      [f, hoje],
    );
    const [perdas] = await tx.query<Record<string, string>>(
      `select coalesce(sum(-m.quantidade * coalesce(l.custo_unitario, 0)), 0) as valor, count(*) as qtd
         from movimentos_estoque m join lotes l on l.id = m.lote_id
        where m.filial_id = $1 and m.tipo = 'perda' and m.criado_em >= now() - interval '30 days'`,
      [f],
    );
    const [compras] = await tx.query<Record<string, string>>(
      `select count(*) as qtd, coalesce(sum(valor_total), 0) as total
         from compras where filial_id = $1 and emitida_em >= now() - interval '30 days'`,
      [f],
    );
    const [minimo] = await tx.query<{ qtd: string }>(
      `select count(*) as qtd from produtos p
        where p.org_id = $1 and p.ativo and p.estoque_minimo is not null
          and coalesce((select sum(quantidade) from lotes where produto_id = p.id and filial_id = $2), 0) < p.estoque_minimo`,
      [c.org.id, f],
    );
    const serie = await serieMovimentos(tx, f, 14);
    return {
      produtos: p,
      filial: {
        valorEstoque: n(e.valor), vencidos: n(e.vencidos), vencendo: n(e.vencendo),
        perdasValor: n(perdas.valor), perdasQtd: n(perdas.qtd),
        comprasQtd: n(compras.qtd), comprasTotal: n(compras.total), abaixoMinimo: n(minimo.qtd),
        serie,
      },
    };
  });
}

async function serieMovimentos(tx: Tx, filialId: string, dias: number): Promise<SerieDia[]> {
  const rows = await tx.query<{ dia: string; tipo: string; q: string }>(
    `select to_char((criado_em at time zone 'America/Sao_Paulo')::date, 'YYYY-MM-DD') as dia, tipo,
            sum(abs(quantidade)) as q
       from movimentos_estoque
      where filial_id = $1 and criado_em >= now() - ($2::int || ' days')::interval
      group by 1, 2`,
    [filialId, dias],
  );
  const hoje = new Date(`${hojeBR()}T12:00:00Z`);
  return Array.from({ length: dias }, (_, i) => {
    const d = new Date(hoje);
    d.setUTCDate(d.getUTCDate() - (dias - 1 - i));
    const dia = d.toISOString().slice(0, 10);
    const de = (t: string) => n(rows.find((r) => r.dia === dia && r.tipo === t)?.q);
    return { dia, entradas: de("entrada"), saidas: de("saida"), perdas: de("perda") };
  });
}

// ------------------------------------------------------------- produtos

export type LinhaProduto = LinhaCatalogo;
export type FiltroProdutos = FiltroCatalogo;

/** Catálogo filtrado no banco; `total` é o número real (a lista pode vir cortada). */
export async function catalogo(c: Contexto, f: FiltroProdutos = {}, limite = 2000) {
  return comoUsuario((tx) => listarCatalogo(tx, c.org.id, c.filial?.id ?? null, f, limite));
}

export async function listarProdutos(c: Contexto, f: FiltroProdutos = {}, limite = 2000): Promise<LinhaProduto[]> {
  return (await catalogo(c, f, limite)).linhas;
}

/** Contagens do catálogo inteiro (sem limite), opcionalmente por departamento. */
export async function indicadores(c: Contexto, departamento?: string): Promise<Indicadores> {
  return comoUsuario((tx) => indicadoresProdutos(tx, c.org.id, c.filial?.id ?? null, departamento));
}

export async function publicaveis(c: Contexto) {
  return comoUsuario((tx) => publicaveisPorDepartamento(tx, c.org.id, c.filial?.id ?? null));
}

export async function historicoPrecos(c: Contexto, limite = 12) {
  const rows = await comoUsuario((tx) =>
    tx.query<{ id: string; produto: string; anterior: string | null; novo: string | null; quando: string }>(
      `select h.id, p.nome as produto, h.preco_anterior::text as anterior, h.preco_novo::text as novo,
              to_char(h.criado_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI') as quando
         from historico_precos h join produtos p on p.id = h.produto_id
        where h.org_id = $1 and h.preco_anterior is distinct from h.preco_novo
        order by h.criado_em desc limit $2`,
      [c.org.id, limite],
    ),
  );
  return rows.map((r) => ({ ...r, anterior: r.anterior === null ? null : Number(r.anterior), novo: r.novo === null ? null : Number(r.novo) }));
}

// --------------------------------------------------------------- estoque

export type LinhaLote = {
  id: string; produtoId: string; produto: string; unidade: string; lote: string | null;
  validade: string | null; dias: number | null; quantidade: number; custo: number | null; entrada: string;
  inicial: number; reservado: number; local: string; endereco: string | null; fornecedor: string | null;
  documento: string | null; fabricacao: string | null;
};

export async function listarLotes(c: Contexto, f: { q?: string; ate?: string; departamento?: string; local?: string } = {}) {
  if (!c.filial) return [];
  const filialId = c.filial.id;
  const hoje = hojeBR();
  const rows = await comoUsuario((tx) =>
    tx.query<Record<string, unknown>>(
      `select l.id, p.id as produto_id, p.nome as produto, p.unidade, l.lote, l.validade::text as validade,
              (l.validade - $2::date)::int as dias, l.quantidade, l.custo_unitario, l.quantidade_inicial, l.reservado,
              lc.nome as local, l.endereco, fo.nome as fornecedor, l.documento, l.fabricacao::text as fabricacao,
              to_char(l.criado_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') as entrada
         from lotes l join produtos p on p.id = l.produto_id
         join locais lc on lc.id = l.local_id
         left join fornecedores fo on fo.id = l.fornecedor_id
        where l.filial_id = $1 and l.quantidade > 0
          and ($3::text is null or p.nome ilike '%' || $3 || '%' or p.codigo_barras = $3 or l.lote = $3 or l.documento ilike '%' || $3 || '%')
          and ($4::date is null or l.validade <= $4::date)
          and ($5::text is null or p.departamento = $5)
          and ($6::uuid is null or l.local_id = $6)
        order by l.validade nulls last, p.nome
        limit 2000`,
      [filialId, hoje, f.q || null, f.ate || null, f.departamento || null, f.local && /^[0-9a-f-]{36}$/i.test(f.local) ? f.local : null],
    ),
  );
  return rows.map((r): LinhaLote => ({
    id: String(r.id), produtoId: String(r.produto_id), produto: String(r.produto), unidade: String(r.unidade),
    lote: (r.lote as string) ?? null, validade: (r.validade as string) ?? null,
    dias: r.dias === null ? null : n(r.dias), quantidade: n(r.quantidade),
    custo: r.custo_unitario === null ? null : n(r.custo_unitario), entrada: String(r.entrada),
    inicial: n(r.quantidade_inicial), reservado: n(r.reservado), local: String(r.local), endereco: (r.endereco as string) ?? null,
    fornecedor: (r.fornecedor as string) ?? null, documento: (r.documento as string) ?? null, fabricacao: (r.fabricacao as string) ?? null,
  }));
}

export type LinhaMovimento = {
  id: string; data: string; tipo: string; produto: string; unidade: string; lote: string | null;
  quantidade: number; motivo: string | null; referencia: string | null; valor: number;
  origem: string; destino: string; responsavel: string | null; documento: string | null;
};

export async function listarMovimentos(
  c: Contexto,
  f: { tipo?: string; de?: string; ate?: string; departamento?: string; limite?: number; produto?: string } = {},
) {
  if (!c.filial) return [];
  const filialId = c.filial.id;
  const rows = await comoUsuario((tx) =>
    tx.query<Record<string, unknown>>(
      `select m.id, to_char(m.criado_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI') as data,
              m.tipo, p.nome as produto, coalesce(m.unidade, p.unidade) as unidade, l.lote, m.quantidade, m.motivo, m.referencia,
              m.documento, m.usuario_email, m.quantidade * coalesce(l.custo_unitario, 0) as valor,
              lc.nome as local, fo.nome as fornecedor, fd.nome as destino_filial, ld.nome as destino_local,
              (select fo2.nome || ' › ' || lc2.nome from movimentos_estoque m2 join lotes l2 on l2.id = m2.lote_id
                 join filiais fo2 on fo2.id = m2.filial_id join locais lc2 on lc2.id = l2.local_id
                where m2.operacao_id = m.operacao_id and m2.quantidade < 0 limit 1) as origem_transf
         from movimentos_estoque m
         join produtos p on p.id = m.produto_id
         join lotes l on l.id = m.lote_id
         left join locais lc on lc.id = coalesce(m.local_id, l.local_id)
         left join fornecedores fo on fo.id = l.fornecedor_id
         left join filiais fd on fd.id = m.destino_filial_id
         left join locais ld on ld.id = m.destino_local_id
        where m.filial_id = $1
          and ($2::text is null or m.tipo = $2)
          and ($3::date is null or (m.criado_em at time zone 'America/Sao_Paulo')::date >= $3::date)
          and ($4::date is null or (m.criado_em at time zone 'America/Sao_Paulo')::date <= $4::date)
          and ($5::text is null or p.departamento = $5)
          and ($7::uuid is null or m.produto_id = $7)
        order by m.criado_em desc
        limit $6`,
      [filialId, f.tipo || null, f.de || null, f.ate || null, f.departamento || null, f.limite ?? 300,
       f.produto && /^[0-9a-f-]{36}$/i.test(f.produto) ? f.produto : null],
    ),
  );
  // Origem e destino legíveis a partir do tipo e do sinal da quantidade.
  const contraparte: Record<string, [string, string]> = {
    entrada: ["Fornecedor", ""], saida: ["", "Venda"], perda: ["", "Perda"], avaria: ["", "Avaria"],
    consumo: ["", "Consumo interno"], ajuste: ["Ajuste", "Ajuste"], inventario: ["Inventário", "Inventário"],
    devolucao: ["Cliente", "Fornecedor"], reserva: ["Disponível", "Reservado"], liberacao: ["Reservado", "Disponível"],
  };
  return rows.map((r): LinhaMovimento => {
    const q = n(r.quantidade);
    const local = String(r.local ?? "—");
    const tipo = String(r.tipo);
    let origem: string, destino: string;
    if (tipo === "transferencia") {
      origem = q < 0 ? local : String(r.origem_transf ?? "—");
      destino = q < 0 ? `${r.destino_filial ?? ""} › ${r.destino_local ?? ""}` : local;
    } else if (tipo === "reserva" || tipo === "liberacao") {
      [origem, destino] = contraparte[tipo];
    } else if (q > 0) {
      origem = tipo === "entrada" ? String(r.fornecedor ?? r.documento ?? "Entrada manual") : contraparte[tipo]?.[0] || "—";
      destino = local;
    } else {
      origem = local;
      destino = (tipo === "devolucao" ? String(r.fornecedor ?? "Fornecedor") : contraparte[tipo]?.[1]) || "—";
    }
    return {
      id: String(r.id), data: String(r.data), tipo, produto: String(r.produto), unidade: String(r.unidade),
      lote: (r.lote as string) ?? null, quantidade: q, motivo: (r.motivo as string) ?? null,
      referencia: (r.referencia as string) ?? null, valor: n(r.valor), origem, destino,
      responsavel: (r.usuario_email as string) ?? null, documento: (r.documento as string) ?? null,
    };
  });
}

export async function perdasPorMotivo(c: Contexto, dias = 30, departamento?: string) {
  if (!c.filial) return [];
  const filialId = c.filial.id;
  const rows = await comoUsuario((tx) =>
    tx.query<{ motivo: string; qtd: string; valor: string }>(
      `select coalesce(m.motivo, 'sem motivo') as motivo, count(*) as qtd,
              sum(-m.quantidade * coalesce(l.custo_unitario, 0)) as valor
         from movimentos_estoque m join lotes l on l.id = m.lote_id join produtos p on p.id = m.produto_id
        where m.filial_id = $1 and m.tipo = 'perda' and m.criado_em >= now() - ($2::int || ' days')::interval
          and ($3::text is null or p.departamento = $3)
        group by 1 order by 3 desc`,
      [filialId, dias, departamento ?? null],
    ),
  );
  return rows.map((r) => ({ motivo: r.motivo, qtd: n(r.qtd), valor: n(r.valor) }));
}

export async function alertasValidade(c: Contexto, dias = 7) {
  if (!c.filial) return [];
  const filialId = c.filial.id;
  return comoUsuario((tx) => lotesAVencer(tx, { filialId, dias, hoje: hojeBR() }));
}

// --------------------------------------------------------------- compras

export type LinhaCompra = {
  id: string; numero: string; serie: string; chave: string; fornecedor: string; emitidaEm: string;
  valorTotal: number; itens: number;
};

export async function listarCompras(c: Contexto, f: { q?: string; de?: string; ate?: string } = {}) {
  if (!c.filial) return [];
  const filialId = c.filial.id;
  const rows = await comoUsuario((tx) =>
    tx.query<Record<string, unknown>>(
      `select co.id, co.numero, co.serie, co.chave_nfe, fo.nome as fornecedor,
              to_char(co.emitida_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') as emitida_em,
              co.valor_total, (select count(*) from lotes where compra_id = co.id) as itens
         from compras co join fornecedores fo on fo.id = co.fornecedor_id
        where co.filial_id = $1
          and ($2::text is null or fo.nome ilike '%' || $2 || '%' or co.numero = $2 or co.chave_nfe = $2)
          and ($3::date is null or (co.emitida_em at time zone 'America/Sao_Paulo')::date >= $3::date)
          and ($4::date is null or (co.emitida_em at time zone 'America/Sao_Paulo')::date <= $4::date)
        order by co.emitida_em desc limit 300`,
      [filialId, f.q || null, f.de || null, f.ate || null],
    ),
  );
  return rows.map((r): LinhaCompra => ({
    id: String(r.id), numero: String(r.numero), serie: String(r.serie), chave: String(r.chave_nfe),
    fornecedor: String(r.fornecedor), emitidaEm: String(r.emitida_em), valorTotal: n(r.valor_total), itens: n(r.itens),
  }));
}

/** Totais mensais (últimos `meses`) — compras por emissão e perdas a custo. */
export async function mensal(c: Contexto, meses = 6) {
  if (!c.filial) return [];
  const filialId = c.filial.id;
  const rows = await comoUsuario((tx) =>
    tx.query<{ mes: string; compras: string; perdas: string }>(
      `with m as (
         select to_char(date_trunc('month', now() at time zone 'America/Sao_Paulo') - (i || ' months')::interval, 'YYYY-MM') as mes
           from generate_series(0, $2::int - 1) i)
       select m.mes,
              coalesce((select sum(valor_total) from compras
                         where filial_id = $1 and to_char(emitida_em at time zone 'America/Sao_Paulo', 'YYYY-MM') = m.mes), 0) as compras,
              coalesce((select sum(-mv.quantidade * coalesce(l.custo_unitario, 0))
                          from movimentos_estoque mv join lotes l on l.id = mv.lote_id
                         where mv.filial_id = $1 and mv.tipo = 'perda'
                           and to_char(mv.criado_em at time zone 'America/Sao_Paulo', 'YYYY-MM') = m.mes), 0) as perdas
         from m order by m.mes`,
      [filialId, meses],
    ),
  );
  return rows.map((r) => ({ mes: r.mes, compras: n(r.compras), perdas: n(r.perdas) }));
}

// ----------------------------------------------------------- fornecedores

export async function listarFornecedores(c: Contexto, q?: string) {
  const rows = await comoUsuario((tx) =>
    tx.query<Record<string, unknown>>(
      `select fo.id, fo.nome, fo.cnpj,
              count(co.id) as compras, coalesce(sum(co.valor_total), 0) as total,
              to_char(max(co.emitida_em) at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') as ultima,
              (select count(*) from produto_codigos_fornecedor v where v.fornecedor_id = fo.id) as vinculos
         from fornecedores fo left join compras co on co.fornecedor_id = fo.id
        where fo.org_id = $1 and ($2::text is null or fo.nome ilike '%' || $2 || '%' or fo.cnpj = $2)
        group by fo.id order by total desc, fo.nome`,
      [c.org.id, q || null],
    ),
  );
  return rows.map((r) => ({
    id: String(r.id), nome: String(r.nome), cnpj: String(r.cnpj), compras: n(r.compras), total: n(r.total),
    ultima: (r.ultima as string) ?? null, vinculos: n(r.vinculos),
  }));
}

// --------------------------------------------------------- configurações

export async function dadosOrganizacao(c: Contexto) {
  return comoUsuario(async (tx) => {
    const [org] = await tx.query<{ nome: string; cnpj: string | null; criado: string }>(
      "select nome, cnpj, to_char(criado_em, 'YYYY-MM-DD') as criado from organizacoes where id = $1",
      [c.org.id],
    );
    const filiais = await tx.query<{ id: string; nome: string; cnpj: string | null; uf: string | null }>(
      "select id, nome, cnpj, uf from filiais where org_id = $1 order by criado_em",
      [c.org.id],
    );
    const membros = await tx.query<{ user_id: string; papel: string; filiais: string | null }>(
      `select m.user_id, m.papel,
              (select string_agg(f.nome, ', ' order by f.nome) from membro_filiais mf
                 join filiais f on f.id = mf.filial_id where mf.user_id = m.user_id and mf.org_id = m.org_id) as filiais
         from membros m where m.org_id = $1 order by m.criado_em`,
      [c.org.id],
    );
    const convites = c.org.papel === "dono" ? await convitesPendentes(tx, c.org.id) : [];
    return { org, filiais, membros, convites };
  });
}

// ------------------------------------------------------------ busca global

export type ResultadoBusca = { tipo: "produto" | "fornecedor" | "compra"; id: string; titulo: string; detalhe: string; href: string };

export async function buscar(c: Contexto, termo: string): Promise<ResultadoBusca[]> {
  const q = termo.trim();
  if (q.length < 2) return [];
  const filialId = c.filial?.id;
  return comoUsuario(async (tx) => {
    const produtos = await tx.query<{ id: string; nome: string; codigo_barras: string | null; preco: string | null }>(
      `select id, nome, codigo_barras, preco_venda::text as preco from produtos
        where org_id = $1 and (nome ilike '%' || $2 || '%' or codigo_barras = $2) order by nome limit 6`,
      [c.org.id, q],
    );
    const fornecedores = await tx.query<{ id: string; nome: string; cnpj: string }>(
      `select id, nome, cnpj from fornecedores
        where org_id = $1 and (nome ilike '%' || $2 || '%' or cnpj = $2) order by nome limit 4`,
      [c.org.id, q],
    );
    const compras = filialId
      ? await tx.query<{ id: string; numero: string; nome: string }>(
          `select co.id, co.numero, fo.nome from compras co join fornecedores fo on fo.id = co.fornecedor_id
            where co.filial_id = $1 and (co.numero = $2 or co.chave_nfe = $2) limit 3`,
          [filialId, q],
        )
      : [];
    return [
      ...produtos.map((p) => ({
        tipo: "produto" as const, id: p.id, titulo: p.nome,
        detalhe: [p.codigo_barras, p.preco ? `R$ ${p.preco.replace(".", ",")}` : "sem preço"].filter(Boolean).join(" · "),
        href: `/produtos?q=${encodeURIComponent(p.codigo_barras ?? p.nome)}`,
      })),
      ...fornecedores.map((f) => ({
        tipo: "fornecedor" as const, id: f.id, titulo: f.nome, detalhe: `CNPJ ${f.cnpj}`,
        href: `/fornecedores?q=${f.cnpj}`,
      })),
      ...compras.map((co) => ({
        tipo: "compra" as const, id: co.id, titulo: `NF-e ${co.numero}`, detalhe: co.nome, href: `/compras?q=${co.numero}`,
      })),
    ];
  });
}

// ---------------------------------------------------------- notificações

export type Notificacao = { id: string; nivel: "critico" | "atencao" | "info"; titulo: string; detalhe: string; href: string };

/** Notificações derivadas dos dados (não há fila separada — sempre refletem o estado atual). */
export async function notificacoes(c: Contexto): Promise<Notificacao[]> {
  const lista: Notificacao[] = [];
  if (c.filial && podeGerir(c)) {
    const filialId = c.filial.id;
    const revisao = await comoUsuario((tx) => tx.query<{ id: string; numero: number }>(
      "select id, numero from inventarios where filial_id = $1 and status = 'revisao' order by criado_em limit 3", [filialId]));
    for (const r of revisao) {
      lista.push({ id: `inv-${r.id}`, nivel: "info", titulo: `Inventário nº ${r.numero} aguarda aprovação`,
        detalhe: "A contagem terminou. Revise as diferenças antes de ajustar o estoque.", href: `/estoque/inventarios/${r.id}` });
    }
  }
  // Prazo crítico configurado em Estoque › Validade (padrão 3 dias).
  const cfg = await configEstoque(c);
  const alertas = await alertasValidade(c, cfg.diasCritico);
  for (const a of alertas.slice(0, 8)) {
    lista.push({
      id: `validade-${a.loteId}`,
      nivel: a.diasParaVencer <= 0 ? "critico" : "atencao",
      titulo: a.diasParaVencer < 0 ? `${a.produto} vencido` : `${a.produto} vence em ${a.diasParaVencer} dia(s)`,
      detalhe: `${Number(a.quantidade).toLocaleString("pt-BR")} em estoque${a.lote ? ` · lote ${a.lote}` : ""}`,
      href: "/estoque?aba=validade",
    });
  }
  const ind = await indicadores(c);
  if (ind.semPrecoComEstoque) {
    lista.push({
      id: `sem-preco-${ind.semPrecoComEstoque}`, nivel: "atencao",
      titulo: `${ind.semPrecoComEstoque} produto(s) com estoque e sem preço`,
      detalhe: "Não podem ser vendidos no PDV até receberem preço.", href: "/produtos?situacao=sem-preco-com-estoque",
    });
  }
  if (ind.abaixoMinimo) {
    const exemplos = await listarProdutos(c, { situacao: "abaixo-minimo", apenasAtivos: true }, 3);
    lista.push({
      id: `minimo-${ind.abaixoMinimo}-${exemplos.map((p) => p.id.slice(0, 8)).join("")}`, nivel: "atencao",
      titulo: `${ind.abaixoMinimo} produto(s) abaixo do estoque mínimo`,
      detalhe: exemplos.map((p) => p.nome).join(", "), href: "/produtos?situacao=abaixo-minimo",
    });
  }
  return lista;
}

// ------------------------------------------------------------ cadastro

export async function produto(c: Contexto, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return comoUsuario((tx) => obterProduto(tx, c.org.id, id));
}

export async function categorias(c: Contexto) {
  return comoUsuario((tx) => listarCategorias(tx, c.org.id));
}

export async function opcoesFornecedores(c: Contexto) {
  return comoUsuario((tx) =>
    tx.query<{ id: string; nome: string; cnpj: string }>("select id, nome, cnpj from fornecedores where org_id = $1 order by nome", [c.org.id]),
  );
}

/** Situação do produto na filial ativa: saldo, custo médio, lotes e preços recentes. */
export async function situacaoProduto(c: Contexto, id: string) {
  return comoUsuario(async (tx) => {
    const [r] = await tx.query<{ saldo: string | null; custo: string | null; lotes: string; ultima: string | null }>(
      `select sum(quantidade) as saldo,
              sum(quantidade * custo_unitario) filter (where quantidade > 0 and custo_unitario is not null)
                / nullif(sum(quantidade) filter (where quantidade > 0 and custo_unitario is not null), 0) as custo,
              count(*) filter (where quantidade > 0) as lotes,
              (select custo_unitario::text from lotes where produto_id = $1 and custo_unitario is not null order by criado_em desc limit 1) as ultima
         from lotes where produto_id = $1 and filial_id = $2::uuid`,
      [id, c.filial?.id ?? null],
    );
    const precos = await tx.query<{ anterior: string | null; novo: string | null; quando: string }>(
      `select preco_anterior::text as anterior, preco_novo::text as novo,
              to_char(criado_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI') as quando
         from historico_precos where produto_id = $1 order by criado_em desc limit 6`,
      [id],
    );
    const n = (v: string | null) => (v === null ? null : Number(v));
    return {
      saldo: n(r?.saldo ?? null) ?? 0, custoMedio: n(r?.custo ?? null), lotes: Number(r?.lotes ?? 0),
      ultimoCusto: n(r?.ultima ?? null),
      precos: precos.map((p) => ({ anterior: n(p.anterior), novo: n(p.novo), quando: p.quando })),
    };
  });
}

// ------------------------------------------------------------ estoque completo

export async function configEstoque(c: Contexto) {
  return comoUsuario((tx) => lerConfig(tx, c.org.id));
}

export async function painel(c: Contexto) {
  if (!c.filial) return null;
  const filialId = c.filial.id;
  return comoUsuario(async (tx) => {
    const cfg = await lerConfig(tx, c.org.id);
    return { cfg, ...(await painelEstoque(tx, c.org.id, filialId, cfg, hojeBR())) };
  });
}

export async function locais(c: Contexto, filialId?: string) {
  const f = filialId ?? c.filial?.id;
  if (!f) return [];
  return comoUsuario((tx) => listarLocais(tx, f));
}

/** Locais de todas as filiais acessíveis (destino de transferência). */
export async function locaisDestino(c: Contexto) {
  return comoUsuario((tx) =>
    tx.query<{ id: string; nome: string; filial_id: string; filial: string }>(
      `select l.id, l.nome, l.filial_id, f.nome as filial from locais l join filiais f on f.id = l.filial_id
        where l.ativo and f.org_id = $1 order by f.criado_em, (l.tipo = 'loja') desc, l.nome`,
      [c.org.id],
    ),
  );
}

export async function inventarios(c: Contexto) {
  if (!c.filial) return [];
  const f = c.filial.id;
  return comoUsuario((tx) => listarInventarios(tx, f));
}

export async function inventario(c: Contexto, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return comoUsuario(async (tx) => {
    const inv = await obterInventario(tx, id);
    if (!inv) return null;
    const itens = await itensParaContar(tx, id);
    const comparacao = podeGerir(c) && c.filial && ["revisao", "aprovado", "segunda_contagem"].includes(inv.status)
      ? await compararInventario(tx, id, c.filial.id) : null;
    return { inv, itens, comparacao };
  });
}

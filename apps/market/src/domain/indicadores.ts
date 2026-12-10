import type { Tx } from "@/db/types";
import type { Departamento } from "./produtos";

/*
 * Catálogo com saldo e custo da filial, calculado no banco por agregação
 * agrupada (uma passada em lotes), sem subconsulta por produto. Contagens e
 * filtros rodam aqui — nunca sobre uma lista truncada.
 *
 * Custo = médio ponderado dos lotes com saldo na filial; sem saldo, o custo do
 * último lote conhecido.
 */
const BASE = `
  with s as (
    select produto_id, sum(quantidade) as saldo,
           sum(quantidade * custo_unitario) filter (where custo_unitario is not null and quantidade > 0) as valor_c,
           sum(quantidade) filter (where custo_unitario is not null and quantidade > 0) as qtd_c
      from lotes where filial_id = $2::uuid group by produto_id
  ),
  u as (
    select distinct on (produto_id) produto_id, custo_unitario
      from lotes where org_id = $1 and custo_unitario is not null
     order by produto_id, criado_em desc
  ),
  base as (
    select p.id, p.nome, p.codigo_barras, p.codigo_interno, p.marca, p.unidade, p.departamento, p.ncm, p.preco_venda,
           p.estoque_minimo, p.estoque_maximo, p.ativo, p.categoria_id, p.subcategoria_id,
           c.nome as categoria_nome, sc.nome as subcategoria_nome,
           coalesce(s.saldo, 0) as saldo,
           coalesce(s.valor_c / nullif(s.qtd_c, 0), u.custo_unitario, p.custo_referencia) as custo
      from produtos p
      left join s on s.produto_id = p.id
      left join u on u.produto_id = p.id
      left join categorias c on c.id = p.categoria_id
      left join categorias sc on sc.id = p.subcategoria_id
     where p.org_id = $1
  )`;

const SITUACOES: Record<string, string> = {
  "sem-preco": "preco_venda is null",
  "sem-estoque": "saldo <= 0",
  "abaixo-minimo": "estoque_minimo is not null and saldo < estoque_minimo",
  "acima-maximo": "estoque_maximo is not null and saldo > estoque_maximo",
  "inativo": "not ativo",
  "margem-negativa": "preco_venda is not null and custo is not null and preco_venda < custo",
  "margem-baixa": "preco_venda > 0 and custo is not null and preco_venda >= custo and (preco_venda - custo) / preco_venda < 0.15",
  "sem-custo": "custo is null",
  "sem-ncm": "ncm is null",
  "sem-preco-com-estoque": "preco_venda is null and saldo > 0",
  "publicavel": "preco_venda is not null and saldo > 0",
  "pendencia-pdv": "(preco_venda is null or (codigo_barras is null and unidade <> 'KG') or ncm is null)",
};

export type Indicadores = {
  ativos: number; semPreco: number; semEstoque: number; abaixoMinimo: number; margemNegativa: number;
  margemBaixa: number; semNcm: number; comEan: number; vendaveis: number; semPrecoComEstoque: number;
  publicaveis: number; granel: number; margemMedia: number | null; acimaMaximo: number; inativos: number;
};

export async function indicadoresProdutos(
  tx: Tx, orgId: string, filialId: string | null, departamento?: string,
): Promise<Indicadores> {
  const [r] = await tx.query<Record<string, string | null>>(
    `${BASE}
     select count(*) as ativos,
            count(*) filter (where ${SITUACOES["sem-preco"]}) as sem_preco,
            count(*) filter (where ${SITUACOES["sem-estoque"]}) as sem_estoque,
            count(*) filter (where ${SITUACOES["abaixo-minimo"]}) as abaixo_minimo,
            count(*) filter (where ${SITUACOES["margem-negativa"]}) as margem_negativa,
            count(*) filter (where ${SITUACOES["margem-baixa"]}) as margem_baixa,
            count(*) filter (where ${SITUACOES["sem-ncm"]}) as sem_ncm,
            count(*) filter (where codigo_barras is not null) as com_ean,
            count(*) filter (where preco_venda is not null and (codigo_barras is not null or unidade = 'KG')) as vendaveis,
            count(*) filter (where ${SITUACOES["sem-preco-com-estoque"]}) as sem_preco_com_estoque,
            count(*) filter (where ${SITUACOES["publicavel"]}) as publicaveis,
            count(*) filter (where unidade in ('KG', 'G')) as granel,
            count(*) filter (where ${SITUACOES["acima-maximo"]}) as acima_maximo,
            (select count(*) from produtos where org_id = $1 and not ativo) as inativos,
            sum(preco_venda - custo) filter (where preco_venda > 0 and custo is not null)
              / nullif(sum(preco_venda) filter (where preco_venda > 0 and custo is not null), 0) * 100 as margem_media
       from base where ativo and ($3::text is null or departamento = $3)`,
    [orgId, filialId, departamento ?? null],
  );
  const n = (k: string) => Number(r[k] ?? 0);
  return {
    ativos: n("ativos"), semPreco: n("sem_preco"), semEstoque: n("sem_estoque"), abaixoMinimo: n("abaixo_minimo"),
    margemNegativa: n("margem_negativa"), margemBaixa: n("margem_baixa"), semNcm: n("sem_ncm"), comEan: n("com_ean"),
    vendaveis: n("vendaveis"), semPrecoComEstoque: n("sem_preco_com_estoque"), publicaveis: n("publicaveis"),
    granel: n("granel"), margemMedia: r.margem_media === null ? null : Number(r.margem_media),
    acimaMaximo: n("acima_maximo"), inativos: n("inativos"),
  };
}

export type LinhaCatalogo = {
  id: string; nome: string; codigoBarras: string | null; codigoInterno: string | null; marca: string | null;
  categoria: string | null; estoqueMaximo: number | null;
  unidade: string; departamento: Departamento;
  ncm: string | null; precoVenda: number | null; custo: number | null; margem: number | null;
  saldo: number; estoqueMinimo: number | null; ativo: boolean;
};

export type FiltroCatalogo = {
  q?: string; departamento?: string; situacao?: string; apenasAtivos?: boolean; categoria?: string;
  /** "ativos" (padrão quando omitido em telas de operação), "inativos" ou "todos". */
  status?: "ativos" | "inativos" | "todos";
};

/** Catálogo filtrado no banco, com o total real (para avisar quando a lista é cortada). */
export async function listarCatalogo(
  tx: Tx, orgId: string, filialId: string | null, f: FiltroCatalogo = {}, limite = 2000,
): Promise<{ linhas: LinhaCatalogo[]; total: number }> {
  const situacao = f.situacao && SITUACOES[f.situacao] ? SITUACOES[f.situacao] : "true";
  const where = `where (${situacao})
      and ($3::text is null or nome ilike '%' || $3 || '%' or codigo_barras = $3 or lower(codigo_interno) = lower($3)
           or marca ilike '%' || $3 || '%'
           or exists (select 1 from produto_codigos pc where pc.produto_id = base.id and pc.codigo = $3))
      and ($4::text is null or departamento = $4)
      and (not $5::boolean or ativo)
      and ($7::uuid is null or categoria_id = $7 or subcategoria_id = $7)
      and ($8::text = 'todos' or ($8 = 'ativos' and ativo) or ($8 = 'inativos' and not ativo))`;
  const uuid = /^[0-9a-f-]{36}$/i;
  const params: unknown[] = [orgId, filialId, f.q || null, f.departamento || null, Boolean(f.apenasAtivos), null,
    f.categoria && uuid.test(f.categoria) ? f.categoria : null, f.status ?? "todos"];
  params[5] = limite;
  const [{ total }] = await tx.query<{ total: string }>(`${BASE} select count(*) as total from base ${where} and $6::int > 0`, params);
  const rows = await tx.query<Record<string, unknown>>(`${BASE} select * from base ${where} order by nome limit $6`, params);
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return {
    total: Number(total),
    linhas: rows.map((r) => {
      const preco = num(r.preco_venda);
      const custo = num(r.custo);
      return {
        id: String(r.id), nome: String(r.nome), codigoBarras: (r.codigo_barras as string) ?? null,
        codigoInterno: (r.codigo_interno as string) ?? null, marca: (r.marca as string) ?? null,
        categoria: [r.categoria_nome, r.subcategoria_nome].filter(Boolean).join(" › ") || null,
        estoqueMaximo: num(r.estoque_maximo),
        unidade: String(r.unidade), departamento: r.departamento as Departamento, ncm: (r.ncm as string) ?? null,
        precoVenda: preco, custo, margem: preco && custo !== null ? ((preco - custo) / preco) * 100 : null,
        saldo: Number(r.saldo ?? 0), estoqueMinimo: num(r.estoque_minimo), ativo: Boolean(r.ativo),
      };
    }),
  };
}

/** Itens publicáveis (preço + saldo) por departamento — base do Delivery. */
export async function publicaveisPorDepartamento(tx: Tx, orgId: string, filialId: string | null) {
  return tx.query<{ departamento: Departamento; qtd: string }>(
    `${BASE} select departamento, count(*) as qtd from base
      where ativo and ${SITUACOES["publicavel"]} group by departamento order by 2 desc`,
    [orgId, filialId],
  );
}

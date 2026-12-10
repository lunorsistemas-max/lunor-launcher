import { z } from "zod";
import type { Tx } from "@/db/types";
import { deMilesimos, quantidadePositiva } from "./quantidade";

const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "data deve estar no formato AAAA-MM-DD");

const Entrada = z.object({
  orgId: z.uuid(),
  filialId: z.uuid(),
  produtoId: z.uuid(),
  quantidade: z.union([z.number(), z.string()]),
  lote: z.string().trim().max(60).optional(),
  validade: data.nullish(),
  fabricacao: data.nullish(),
  custoUnitario: z.union([z.number(), z.string()]).optional(),
  compraId: z.uuid().optional(),
  fornecedorId: z.uuid().optional(),
  localId: z.uuid().optional(),
  endereco: z.string().trim().max(40).optional(),
  documento: z.string().trim().max(80).optional(),
  referencia: z.string().max(120).optional(),
  motivo: z.string().trim().max(200).optional(),
  /** "entrada" (compra, transferência manual) ou "devolucao" (devolução de cliente). */
  tipo: z.enum(["entrada", "devolucao"]).default("entrada"),
}).refine((d) => d.tipo !== "devolucao" || d.motivo, { message: "devolução exige motivo", path: ["motivo"] });

/** Cria um lote e registra a entrada no livro de movimentações. Retorna o id do lote. */
export async function registrarEntrada(tx: Tx, input: z.input<typeof Entrada>): Promise<string> {
  const d = Entrada.parse(input);
  const qtd = deMilesimos(quantidadePositiva(d.quantidade));
  const [lote] = await tx.query<{ id: string }>(
    `insert into lotes (org_id, filial_id, produto_id, lote, validade, fabricacao, quantidade, custo_unitario, compra_id,
                        fornecedor_id, local_id, endereco, documento)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) returning id`,
    [d.orgId, d.filialId, d.produtoId, d.lote ?? null, d.validade ?? null, d.fabricacao ?? null, qtd,
     d.custoUnitario ?? null, d.compraId ?? null, d.fornecedorId ?? null, d.localId ?? null, d.endereco ?? null, d.documento ?? null],
  );
  await tx.query(
    `insert into movimentos_estoque (org_id, filial_id, produto_id, lote_id, tipo, quantidade, referencia, documento, motivo, user_id)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, app.user_id())`,
    [d.orgId, d.filialId, d.produtoId, lote.id, d.tipo, qtd, d.referencia ?? null, d.documento ?? null, d.motivo ?? null],
  );
  return lote.id;
}

export class EstoqueInsuficienteError extends Error {
  constructor(public disponivel: string, public solicitado: string) {
    super(`Estoque insuficiente: disponível ${disponivel}, solicitado ${solicitado}`);
  }
}

function traduzir(e: unknown, qtd: string): never {
  const err = e as { code?: string; message?: string };
  if (err.code === "LM001") {
    const m = err.message?.match(/(?:disponível|reservado) ([\d.]+), solicitado ([\d.]+)/);
    throw new EstoqueInsuficienteError(m?.[1] ?? "?", m?.[2] ?? qtd);
  }
  throw e;
}

export const TIPOS_SAIDA = ["saida", "perda", "avaria", "consumo", "devolucao"] as const;

const Baixa = z
  .object({
    orgId: z.uuid(),
    filialId: z.uuid(),
    produtoId: z.uuid(),
    quantidade: z.union([z.number(), z.string()]),
    tipo: z.enum(TIPOS_SAIDA),
    motivo: z.string().trim().min(1).max(200).optional(),
    referencia: z.string().max(120).optional(),
    documento: z.string().trim().max(80).optional(),
    localId: z.uuid().optional(),
    /** Lote específico (ex.: devolução de um lote ao fornecedor); sem ele, FEFO. */
    loteId: z.uuid().optional(),
  })
  .refine((b) => !["perda", "avaria", "devolucao"].includes(b.tipo) || b.motivo, { message: "esta movimentação exige motivo", path: ["motivo"] });

/**
 * Baixa estoque pelo critério FEFO (vence primeiro, sai primeiro). Lotes sem
 * validade saem por último e o saldo reservado é respeitado. A regra roda no
 * banco (app.baixar_estoque_v2), que trava os lotes contra venda simultânea e
 * é o único caminho para reduzir saldo. Tudo ou nada.
 */
export async function baixar(tx: Tx, input: z.input<typeof Baixa>) {
  const d = Baixa.parse(input);
  const qtd = deMilesimos(quantidadePositiva(d.quantidade));
  try {
    const rows = await tx.query<{ lote_id: string; quantidade: string }>(
      `select lote_id, quantidade::numeric(14,3)::text as quantidade
         from app.baixar_estoque_v2($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, null)`,
      [d.orgId, d.filialId, d.produtoId, qtd, d.tipo, d.motivo ?? null, d.referencia ?? null, d.localId ?? null, d.documento ?? null, d.loteId ?? null],
    );
    return rows.map((r) => ({ loteId: r.lote_id, quantidade: r.quantidade }));
  } catch (e) {
    traduzir(e, qtd);
  }
}

const Transferencia = z.object({
  orgId: z.uuid(), filialId: z.uuid(), produtoId: z.uuid(),
  quantidade: z.union([z.number(), z.string()]),
  localOrigemId: z.uuid().optional(),
  filialDestinoId: z.uuid(),
  localDestinoId: z.uuid(),
  motivo: z.string().trim().max(200).optional(),
  documento: z.string().trim().max(80).optional(),
});

/** Transfere entre locais ou lojas (FEFO na origem, lote espelho no destino). Devolve o id da operação. */
export async function transferir(tx: Tx, input: z.input<typeof Transferencia>): Promise<string> {
  const d = Transferencia.parse(input);
  const qtd = deMilesimos(quantidadePositiva(d.quantidade));
  try {
    const [r] = await tx.query<{ op: string }>(
      "select app.transferir($1, $2, $3, $4, $5, $6, $7, $8, $9) as op",
      [d.orgId, d.filialId, d.localOrigemId ?? null, d.filialDestinoId, d.localDestinoId, d.produtoId, qtd, d.motivo ?? null, d.documento ?? null],
    );
    return r.op;
  } catch (e) {
    traduzir(e, qtd);
  }
}

const Reserva = z.object({
  orgId: z.uuid(), filialId: z.uuid(), produtoId: z.uuid(),
  quantidade: z.union([z.number(), z.string()]),
  motivo: z.string().trim().max(200).optional(),
  documento: z.string().trim().max(80).optional(),
});

/** Reserva saldo (FEFO) para um pedido ou encomenda; reservado não sai em venda. */
export async function reservar(tx: Tx, input: z.input<typeof Reserva>, liberar = false) {
  const d = Reserva.parse(input);
  const qtd = deMilesimos(quantidadePositiva(d.quantidade));
  try {
    await tx.query("select app.reservar($1, $2, $3, $4, $5, $6, $7)", [d.orgId, d.filialId, d.produtoId, qtd, liberar, d.motivo ?? null, d.documento ?? null]);
  } catch (e) {
    traduzir(e, qtd);
  }
}

export const liberarReserva = (tx: Tx, input: z.input<typeof Reserva>) => reservar(tx, input, true);

const Ajuste = z.object({
  orgId: z.uuid(), filialId: z.uuid(), produtoId: z.uuid(),
  /** Positivo = sobra (entra), negativo = falta (sai). */
  delta: z.number().refine((v) => v !== 0, "ajuste não pode ser zero"),
  motivo: z.string().trim().min(1, "ajuste exige motivo").max(200),
  referencia: z.string().max(120).optional(),
  localId: z.uuid().optional(),
});

/** Ajuste manual de saldo (só dono/gerente), sempre registrado. */
export async function ajustar(tx: Tx, input: z.input<typeof Ajuste>) {
  const d = Ajuste.parse(input);
  const mil = Math.round(Math.abs(d.delta) * 1000);
  const q = deMilesimos(quantidadePositiva(mil / 1000));
  try {
    await tx.query("select app.ajustar_estoque($1, $2, $3, $4, 'ajuste', $5, $6, $7)", [
      d.orgId, d.filialId, d.produtoId, d.delta < 0 ? `-${q}` : q, d.motivo, d.referencia ?? null, d.localId ?? null,
    ]);
  } catch (e) {
    traduzir(e, q);
  }
}

// --------------------------------------------------------- locais

export type Local = { id: string; nome: string; tipo: string; ativo: boolean; lotes: number };

export async function listarLocais(tx: Tx, filialId: string): Promise<Local[]> {
  const rows = await tx.query<{ id: string; nome: string; tipo: string; ativo: boolean; lotes: string }>(
    `select l.id, l.nome, l.tipo, l.ativo, (select count(*) from lotes where local_id = l.id and quantidade > 0) as lotes
       from locais l where l.filial_id = $1 order by (l.tipo = 'loja') desc, l.nome`,
    [filialId],
  );
  return rows.map((r) => ({ ...r, lotes: Number(r.lotes) }));
}

export async function criarLocal(tx: Tx, orgId: string, filialId: string, nome: string, tipo: string): Promise<string> {
  const d = z.object({ nome: z.string().trim().min(1, "informe o nome").max(60), tipo: z.enum(["loja", "deposito", "camara_fria", "outro"]) }).parse({ nome, tipo });
  const [r] = await tx.query<{ id: string }>("insert into locais (org_id, filial_id, nome, tipo) values ($1, $2, $3, $4) returning id", [orgId, filialId, d.nome, d.tipo]);
  return r.id;
}

// --------------------------------------------------------- configuração de alertas

export type ConfigEstoque = { diasAlerta: number; diasCritico: number; diasParado: number };

export async function lerConfig(tx: Tx, orgId: string): Promise<ConfigEstoque> {
  const [r] = await tx.query<{ dias_alerta: number; dias_critico: number; dias_parado: number }>(
    "select dias_alerta, dias_critico, dias_parado from config_estoque where org_id = $1", [orgId],
  );
  return r ? { diasAlerta: r.dias_alerta, diasCritico: r.dias_critico, diasParado: r.dias_parado } : { diasAlerta: 7, diasCritico: 3, diasParado: 60 };
}

export async function salvarConfig(tx: Tx, orgId: string, c: ConfigEstoque) {
  const d = z.object({
    diasAlerta: z.number().int().min(1).max(180),
    diasCritico: z.number().int().min(0).max(60),
    diasParado: z.number().int().min(7).max(365),
  }).refine((x) => x.diasCritico <= x.diasAlerta, { message: "o prazo crítico deve ser menor ou igual ao de alerta", path: ["diasCritico"] }).parse(c);
  await tx.query(
    `insert into config_estoque (org_id, dias_alerta, dias_critico, dias_parado) values ($1, $2, $3, $4)
     on conflict (org_id) do update set dias_alerta = excluded.dias_alerta, dias_critico = excluded.dias_critico,
       dias_parado = excluded.dias_parado, atualizado_em = now()`,
    [orgId, d.diasAlerta, d.diasCritico, d.diasParado],
  );
}

// --------------------------------------------------------- painel

export type PainelEstoque = {
  valor: number; skus: number; abaixoMinimo: number; semEstoque: number; excesso: number;
  vencendo: number; vencidos: number; valorVencendo: number;
  giro: { produtoId: string; nome: string; unidade: string; saida: number }[];
  parados: { produtoId: string; nome: string; unidade: string; saldo: number; valor: number; ultimaSaida: string | null }[];
  divergencias: { inventarioId: string; numero: number; itens: number; status: string }[];
  ajustesRecentes: number;
};

/** Indicadores do estoque da filial, todos calculados no banco sobre o catálogo inteiro. */
export async function painelEstoque(tx: Tx, orgId: string, filialId: string, cfg: ConfigEstoque, hoje: string): Promise<PainelEstoque> {
  const [k] = await tx.query<Record<string, string>>(
    `with s as (select produto_id, sum(quantidade) as saldo from lotes where filial_id = $2 group by produto_id)
     select coalesce((select sum(quantidade * coalesce(custo_unitario, 0)) from lotes where filial_id = $2), 0) as valor,
            count(*) filter (where coalesce(s.saldo, 0) > 0) as skus,
            count(*) filter (where p.estoque_minimo is not null and coalesce(s.saldo, 0) < p.estoque_minimo) as abaixo,
            count(*) filter (where coalesce(s.saldo, 0) <= 0) as sem,
            count(*) filter (where p.estoque_maximo is not null and coalesce(s.saldo, 0) > p.estoque_maximo) as excesso
       from produtos p left join s on s.produto_id = p.id where p.org_id = $1 and p.ativo`,
    [orgId, filialId],
  );
  const [v] = await tx.query<Record<string, string>>(
    `select count(*) filter (where validade < $2::date) as vencidos,
            count(*) filter (where validade between $2::date and $2::date + $3::int) as vencendo,
            coalesce(sum(quantidade * coalesce(custo_unitario, 0)) filter (where validade between $2::date and $2::date + $3::int), 0) as valor_vencendo
       from lotes where filial_id = $1 and quantidade > 0 and validade is not null`,
    [filialId, hoje, cfg.diasAlerta],
  );
  const giro = await tx.query<{ produto_id: string; nome: string; unidade: string; saida: string }>(
    `select m.produto_id, p.nome, p.unidade, sum(-m.quantidade) as saida
       from movimentos_estoque m join produtos p on p.id = m.produto_id
      where m.filial_id = $1 and m.tipo in ('saida', 'consumo') and m.criado_em >= now() - interval '30 days'
      group by 1, 2, 3 order by 4 desc limit 8`,
    [filialId],
  );
  const parados = await tx.query<{ produto_id: string; nome: string; unidade: string; saldo: string; valor: string; ultima: string | null }>(
    `select p.id as produto_id, p.nome, p.unidade, sum(l.quantidade) as saldo, sum(l.quantidade * coalesce(l.custo_unitario, 0)) as valor,
            (select to_char(max(m.criado_em) at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') from movimentos_estoque m
              where m.produto_id = p.id and m.filial_id = $1 and m.tipo in ('saida', 'consumo')) as ultima
       from lotes l join produtos p on p.id = l.produto_id
      where l.filial_id = $1 and l.quantidade > 0
        and not exists (select 1 from movimentos_estoque m where m.produto_id = p.id and m.filial_id = $1
                          and m.tipo in ('saida', 'consumo') and m.criado_em >= now() - ($2::int || ' days')::interval)
        -- não conta como parado o que acabou de chegar
        and (select min(l2.criado_em) from lotes l2 where l2.produto_id = p.id and l2.filial_id = $1) < now() - ($2::int || ' days')::interval
      group by p.id, p.nome, p.unidade order by valor desc limit 8`,
    [filialId, cfg.diasParado],
  );
  const divergencias = await tx.query<{ id: string; numero: string; itens: string; status: string }>(
    `select i.id, i.numero, i.status,
            (select count(*) from inventario_itens ii where ii.inventario_id = i.id and ii.contagem1 is not null) as itens
       from inventarios i where i.filial_id = $1 and i.status in ('segunda_contagem', 'revisao') order by i.criado_em desc`,
    [filialId],
  );
  const [aj] = await tx.query<{ n: string }>(
    "select count(*) as n from movimentos_estoque where filial_id = $1 and tipo = 'ajuste' and criado_em >= now() - interval '7 days'",
    [filialId],
  );
  const n = (x: string | null | undefined) => Number(x ?? 0);
  return {
    valor: n(k.valor), skus: n(k.skus), abaixoMinimo: n(k.abaixo), semEstoque: n(k.sem), excesso: n(k.excesso),
    vencidos: n(v.vencidos), vencendo: n(v.vencendo), valorVencendo: n(v.valor_vencendo),
    giro: giro.map((g) => ({ produtoId: g.produto_id, nome: g.nome, unidade: g.unidade, saida: n(g.saida) })),
    parados: parados.map((p) => ({ produtoId: p.produto_id, nome: p.nome, unidade: p.unidade, saldo: n(p.saldo), valor: n(p.valor), ultimaSaida: p.ultima })),
    divergencias: divergencias.map((d) => ({ inventarioId: d.id, numero: n(d.numero), itens: n(d.itens), status: d.status })),
    ajustesRecentes: n(aj.n),
  };
}

export async function saldo(tx: Tx, filialId: string, produtoId: string): Promise<string> {
  const [r] = await tx.query<{ saldo: string }>(
    "select coalesce(sum(quantidade), 0)::numeric(14,3)::text as saldo from lotes where filial_id = $1 and produto_id = $2",
    [filialId, produtoId],
  );
  return r.saldo;
}

export type LoteAVencer = {
  loteId: string;
  produtoId: string;
  produto: string;
  lote: string | null;
  validade: string;
  diasParaVencer: number;
  quantidade: string;
};

/** Lotes com saldo já vencidos ou que vencem em até `dias` dias a partir de `hoje`. */
export async function lotesAVencer(
  tx: Tx,
  input: { filialId: string; dias: number; hoje?: string },
): Promise<LoteAVencer[]> {
  const dias = z.number().int().min(0).max(365).parse(input.dias);
  const hoje = data.parse(input.hoje ?? new Date().toISOString().slice(0, 10));
  return tx.query<LoteAVencer>(
    `select l.id as "loteId", p.id as "produtoId", p.nome as produto, l.lote, l.validade::text as validade,
            (l.validade - $2::date)::int as "diasParaVencer", l.quantidade::text as quantidade
       from lotes l join produtos p on p.id = l.produto_id
      where l.filial_id = $1 and l.quantidade > 0 and l.validade is not null
        and l.validade <= $2::date + $3::int
      order by l.validade, p.nome`,
    [input.filialId, hoje, dias],
  );
}

import { z } from "zod";
import type { Tx } from "@/db/types";
import { DEPARTAMENTOS, type Departamento } from "./produtos";

/*
 * Inventário geral e rotativo. O estoque só muda na aprovação; até lá, as
 * contagens ficam registradas em inventario_itens. A contagem cega é imposta
 * pelo banco: o papel da aplicação não lê a coluna saldo_sistema.
 */

export type StatusInventario = "contagem" | "segunda_contagem" | "revisao" | "aprovado" | "cancelado";

export const ROTULO_STATUS: Record<StatusInventario, string> = {
  contagem: "1ª contagem",
  segunda_contagem: "2ª contagem",
  revisao: "Em revisão",
  aprovado: "Aprovado",
  cancelado: "Cancelado",
};

const Abertura = z.object({
  orgId: z.uuid(),
  filialId: z.uuid(),
  tipo: z.enum(["geral", "rotativo"]),
  departamentos: z.array(z.enum(Object.keys(DEPARTAMENTOS) as [Departamento, ...Departamento[]])).default([]),
  categorias: z.array(z.uuid()).default([]),
  cega: z.boolean().default(true),
  segundaContagem: z.boolean().default(true),
  limite: z.number().int().min(1).max(500).default(30),
  observacao: z.string().trim().max(500).optional(),
});

export async function abrirInventario(tx: Tx, input: z.input<typeof Abertura>): Promise<string> {
  const d = Abertura.parse(input);
  const [r] = await tx.query<{ id: string }>(
    "select app.abrir_inventario($1, $2, $3, $4::text[], $5::uuid[], $6, $7, $8, $9) as id",
    [d.orgId, d.filialId, d.tipo, `{${d.departamentos.join(",")}}`, `{${d.categorias.join(",")}}`, d.cega, d.segundaContagem, d.limite, d.observacao ?? null],
  );
  return r.id;
}

export type Inventario = {
  id: string; numero: number; tipo: "geral" | "rotativo"; status: StatusInventario; cega: boolean; segundaContagem: boolean;
  departamentos: string[]; criadoEm: string; aprovadoEm: string | null; itens: number; contados: number; observacao: string | null;
};

const linhaInventario = (r: Record<string, unknown>): Inventario => ({
  id: String(r.id), numero: Number(r.numero), tipo: r.tipo as Inventario["tipo"], status: r.status as StatusInventario,
  cega: Boolean(r.cega), segundaContagem: Boolean(r.segunda_contagem), departamentos: (r.departamentos as string[]) ?? [],
  criadoEm: String(r.criado), aprovadoEm: (r.aprovado as string) ?? null, itens: Number(r.itens), contados: Number(r.contados),
  observacao: (r.observacao as string) ?? null,
});

const SELECT_INV = `
  select i.id, i.numero, i.tipo, i.status, i.cega, i.segunda_contagem, i.departamentos, i.observacao,
         to_char(i.criado_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI') as criado,
         to_char(i.aprovado_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD HH24:MI') as aprovado,
         (select count(*) from inventario_itens ii where ii.inventario_id = i.id) as itens,
         (select count(*) from inventario_itens ii where ii.inventario_id = i.id
            and (case when i.status = 'segunda_contagem' then ii.contagem2 else ii.contagem1 end) is not null) as contados
    from inventarios i`;

export async function listarInventarios(tx: Tx, filialId: string): Promise<Inventario[]> {
  const rows = await tx.query<Record<string, unknown>>(`${SELECT_INV} where i.filial_id = $1 order by i.criado_em desc limit 100`, [filialId]);
  return rows.map(linhaInventario);
}

export async function obterInventario(tx: Tx, id: string): Promise<Inventario | null> {
  const [r] = await tx.query<Record<string, unknown>>(`${SELECT_INV} where i.id = $1`, [id]);
  return r ? linhaInventario(r) : null;
}

export type ItemContagem = {
  produtoId: string; nome: string; codigoBarras: string | null; unidade: string;
  contagem1: number | null; contagem2: number | null; precisaSegunda: boolean;
};

/** Lista para quem conta: sem saldo do sistema (não é nem selecionado). */
export async function itensParaContar(tx: Tx, inventarioId: string): Promise<ItemContagem[]> {
  const rows = await tx.query<Record<string, unknown>>(
    `select ii.produto_id, p.nome, p.codigo_barras, p.unidade, ii.contagem1, ii.contagem2,
            ii.produto_id in (select app.itens_segunda_contagem($1)) as precisa
       from inventario_itens ii join produtos p on p.id = ii.produto_id
      where ii.inventario_id = $1 order by p.nome`,
    [inventarioId],
  );
  const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return rows.map((r) => ({
    produtoId: String(r.produto_id), nome: String(r.nome), codigoBarras: (r.codigo_barras as string) ?? null,
    unidade: String(r.unidade), contagem1: n(r.contagem1), contagem2: n(r.contagem2), precisaSegunda: Boolean(r.precisa),
  }));
}

export async function registrarContagem(tx: Tx, inventarioId: string, produtoId: string, quantidade: number, somar: boolean): Promise<number> {
  const q = z.number().nonnegative("quantidade não pode ser negativa").refine((v) => Math.round(v * 1000) === v * 1000, "até 3 casas decimais").parse(quantidade);
  const [r] = await tx.query<{ total: string }>("select app.registrar_contagem($1, $2, $3, $4) as total", [inventarioId, produtoId, q, somar]);
  return Number(r.total);
}

export type LinhaComparacao = {
  produtoId: string; nome: string; unidade: string; saldoSistema: number; contagem1: number | null; contagem2: number | null;
  final: number | null; diferenca: number | null; custo: number | null; ajustar: boolean; ajustado: number | null;
};

/** Comparação com o saldo do sistema (o banco recusa para quem não é dono/gerente em contagem cega). */
export async function compararInventario(tx: Tx, inventarioId: string, filialId: string): Promise<LinhaComparacao[]> {
  const rows = await tx.query<Record<string, unknown>>(
    `select c.*, p.nome, p.unidade,
            coalesce((select sum(l.quantidade * l.custo_unitario) filter (where l.quantidade > 0 and l.custo_unitario is not null)
                        / nullif(sum(l.quantidade) filter (where l.quantidade > 0 and l.custo_unitario is not null), 0)
                        from lotes l where l.produto_id = c.produto_id and l.filial_id = $2), p.custo_referencia) as custo
       from app.comparar_inventario($1) c join produtos p on p.id = c.produto_id
      order by abs(coalesce(c.diferenca, 0)) desc, p.nome`,
    [inventarioId, filialId],
  );
  const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return rows.map((r) => ({
    produtoId: String(r.produto_id), nome: String(r.nome), unidade: String(r.unidade), saldoSistema: Number(r.saldo_sistema),
    contagem1: n(r.contagem1), contagem2: n(r.contagem2), final: n(r.final), diferenca: n(r.diferenca), custo: n(r.custo),
    ajustar: Boolean(r.ajustar), ajustado: n(r.ajustado),
  }));
}

export async function avancarInventario(tx: Tx, inventarioId: string): Promise<StatusInventario> {
  const [r] = await tx.query<{ s: StatusInventario }>("select app.avancar_inventario($1) as s", [inventarioId]);
  return r.s;
}

export async function marcarAjuste(tx: Tx, inventarioId: string, produtoId: string, ajustar: boolean) {
  await tx.query("select app.marcar_ajuste($1, $2, $3)", [inventarioId, produtoId, ajustar]);
}

/** Aprova: só aqui o estoque muda. Devolve quantos produtos foram ajustados. */
export async function aprovarInventario(tx: Tx, inventarioId: string, zerarNaoContados = false): Promise<number> {
  const [r] = await tx.query<{ n: number }>("select app.aprovar_inventario($1, $2) as n", [inventarioId, zerarNaoContados]);
  return Number(r.n);
}

export async function cancelarInventario(tx: Tx, inventarioId: string) {
  const r = await tx.query(
    "update inventarios set status = 'cancelado' where id = $1 and status in ('contagem', 'segunda_contagem', 'revisao') returning id",
    [inventarioId],
  );
  if (!r.length) throw new Error("Inventário não pode ser cancelado nesta etapa");
}

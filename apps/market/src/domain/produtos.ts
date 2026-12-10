import { z } from "zod";
import type { Tx } from "@/db/types";

/** Valida GTIN-8/12/13/14 (EAN/UPC) pelo dígito verificador. */
export function gtinValido(codigo: string): boolean {
  if (!/^(\d{8}|\d{12,14})$/.test(codigo)) return false;
  const digitos = codigo.split("").map(Number);
  const dv = digitos.pop()!;
  const soma = digitos.reverse().reduce((s, d, i) => s + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (soma % 10)) % 10 === dv;
}

export const UNIDADES = ["UN", "KG", "G", "L", "ML", "CX", "PCT"] as const;
export const UNIDADES_COMPRA = ["UN", "KG", "G", "L", "ML", "CX", "PCT", "FD", "DZ"] as const;

export const DEPARTAMENTOS = {
  mercearia: "Mercearia",
  acougue: "Açougue",
  padaria: "Padaria",
  hortifruti: "Hortifrúti",
  rotisseria: "Rotisseria",
  frios: "Frios e laticínios",
  bebidas: "Bebidas",
  limpeza: "Limpeza",
  higiene: "Higiene",
  congelados: "Congelados",
  outros: "Outros",
} as const;
export type Departamento = keyof typeof DEPARTAMENTOS;
const DEPS = Object.keys(DEPARTAMENTOS) as [Departamento, ...Departamento[]];

/** Origem da mercadoria (tabela A do CST do ICMS). */
export const ORIGENS: Record<number, string> = {
  0: "0 — Nacional",
  1: "1 — Estrangeira, importação direta",
  2: "2 — Estrangeira, adquirida no mercado interno",
  3: "3 — Nacional, conteúdo de importação entre 40% e 70%",
  4: "4 — Nacional, processos produtivos básicos",
  5: "5 — Nacional, conteúdo de importação até 40%",
  6: "6 — Estrangeira, importação direta sem similar nacional",
  7: "7 — Estrangeira, mercado interno sem similar nacional",
  8: "8 — Nacional, conteúdo de importação acima de 70%",
};

const texto = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : undefined));
const decimal = z.number().nonnegative().optional();

export const DadosProduto = z
  .object({
    nome: z.string().trim().min(1, "informe o nome").max(120),
    descricao: texto(2000),
    codigoInterno: z.string().trim().regex(/^[A-Za-z0-9._-]{1,30}$/, "código interno: letras, números, ponto, traço; até 30").optional(),
    codigoBarras: z.string().trim().refine(gtinValido, "código de barras inválido").optional(),
    codigosAdicionais: z.array(z.string().trim().refine(gtinValido, "código de barras adicional inválido")).max(20).default([]),
    marca: texto(80),
    fabricante: texto(120),
    departamento: z.enum(DEPS).default("mercearia"),
    categoriaId: z.uuid().optional(),
    subcategoriaId: z.uuid().optional(),
    unidade: z.enum(UNIDADES),
    unidadeCompra: z.enum(UNIDADES_COMPRA).optional(),
    fatorCompra: z.number().positive("fator deve ser maior que zero").max(100000).default(1),
    embalagem: texto(60),
    pesoKg: decimal,
    volumeL: decimal,
    pesavel: z.boolean().default(false),
    custoReferencia: decimal,
    precoVenda: z.number().nonnegative().multipleOf(0.01, "preço com no máximo 2 casas").optional(),
    estoqueMinimo: decimal,
    estoqueMaximo: decimal,
    fornecedorPrincipalId: z.uuid().optional(),
    fornecedoresAlternativos: z.array(z.uuid()).max(20).default([]),
    ncm: z.string().regex(/^\d{8}$/, "NCM deve ter 8 dígitos").optional(),
    cest: z.string().regex(/^\d{7}$/, "CEST deve ter 7 dígitos").optional(),
    origem: z.number().int().min(0).max(8).optional(),
    cfopVenda: z.string().regex(/^\d{4}$/, "CFOP deve ter 4 dígitos").optional(),
    cstIcms: z.string().regex(/^\d{2,3}$/, "CST/CSOSN deve ter 2 ou 3 dígitos").optional(),
    aliquotaIcms: z.number().min(0).max(100).optional(),
    obsFiscal: texto(500),
    controlaLote: z.boolean().default(false),
    controlaValidade: z.boolean().default(true),
    ativo: z.boolean().default(true),
  })
  .superRefine((d, ctx) => {
    if (d.estoqueMinimo !== undefined && d.estoqueMaximo !== undefined && d.estoqueMaximo < d.estoqueMinimo) {
      ctx.addIssue({ code: "custom", path: ["estoqueMaximo"], message: "estoque máximo menor que o mínimo" });
    }
    if (d.pesavel && d.unidade !== "KG" && d.unidade !== "G") {
      ctx.addIssue({ code: "custom", path: ["unidade"], message: "produto pesável é vendido em KG ou G" });
    }
    if (d.subcategoriaId && !d.categoriaId) {
      ctx.addIssue({ code: "custom", path: ["subcategoriaId"], message: "escolha a categoria antes da subcategoria" });
    }
    const todos = [d.codigoBarras, ...d.codigosAdicionais].filter(Boolean);
    if (new Set(todos).size !== todos.length) {
      ctx.addIssue({ code: "custom", path: ["codigosAdicionais"], message: "código de barras repetido no próprio produto" });
    }
  });
export type DadosProdutoEntrada = z.input<typeof DadosProduto>;

const COLUNAS: [keyof z.output<typeof DadosProduto>, string][] = [
  ["nome", "nome"], ["descricao", "descricao"], ["codigoInterno", "codigo_interno"], ["codigoBarras", "codigo_barras"],
  ["marca", "marca"], ["fabricante", "fabricante"], ["departamento", "departamento"], ["categoriaId", "categoria_id"],
  ["subcategoriaId", "subcategoria_id"], ["unidade", "unidade"], ["unidadeCompra", "unidade_compra"],
  ["fatorCompra", "fator_compra"], ["embalagem", "embalagem"], ["pesoKg", "peso_kg"], ["volumeL", "volume_l"],
  ["pesavel", "pesavel"], ["custoReferencia", "custo_referencia"], ["precoVenda", "preco_venda"],
  ["estoqueMinimo", "estoque_minimo"], ["estoqueMaximo", "estoque_maximo"], ["ncm", "ncm"], ["cest", "cest"],
  ["origem", "origem"], ["cfopVenda", "cfop_venda"], ["cstIcms", "cst_icms"], ["aliquotaIcms", "aliquota_icms"],
  ["obsFiscal", "obs_fiscal"], ["controlaLote", "controla_lote"], ["controlaValidade", "controla_validade"], ["ativo", "ativo"],
];

/**
 * Cria (sem `id`) ou atualiza um produto, com códigos adicionais e
 * fornecedores. Tudo na mesma transação; RLS limita a dono/gerente.
 */
export async function salvarProduto(tx: Tx, orgId: string, entrada: DadosProdutoEntrada, id?: string): Promise<string> {
  const d = DadosProduto.parse(entrada);
  const valores = COLUNAS.map(([k]) => (d[k] === undefined ? null : d[k]));
  let produtoId: string;
  if (id) {
    const sets = COLUNAS.map(([, col], i) => `${col} = $${i + 3}`).join(", ");
    const r = await tx.query<{ id: string }>(`update produtos set ${sets} where id = $1 and org_id = $2 returning id`, [id, orgId, ...valores]);
    if (!r.length) throw new Error("Produto não encontrado");
    produtoId = id;
  } else {
    const cols = COLUNAS.map(([, c]) => c).join(", ");
    const ph = COLUNAS.map((_, i) => `$${i + 2}`).join(", ");
    const [r] = await tx.query<{ id: string }>(`insert into produtos (org_id, ${cols}) values ($1, ${ph}) returning id`, [orgId, ...valores]);
    produtoId = r.id;
  }

  // Códigos adicionais: substitui o conjunto.
  await tx.query("delete from produto_codigos where produto_id = $1 and org_id = $2", [produtoId, orgId]);
  for (const codigo of d.codigosAdicionais) {
    await tx.query("insert into produto_codigos (org_id, produto_id, codigo) values ($1, $2, $3)", [orgId, produtoId, codigo]);
  }

  // Fornecedores: principal + alternativos (sem repetir o principal).
  await tx.query("delete from produto_fornecedores where produto_id = $1 and org_id = $2", [produtoId, orgId]);
  const alternativos = [...new Set(d.fornecedoresAlternativos)].filter((f) => f !== d.fornecedorPrincipalId);
  if (d.fornecedorPrincipalId) {
    await tx.query("insert into produto_fornecedores (org_id, produto_id, fornecedor_id, principal) values ($1, $2, $3, true)", [orgId, produtoId, d.fornecedorPrincipalId]);
  }
  for (const f of alternativos) {
    await tx.query("insert into produto_fornecedores (org_id, produto_id, fornecedor_id, principal) values ($1, $2, $3, false)", [orgId, produtoId, f]);
  }
  return produtoId;
}

/** Cadastro rápido (campos essenciais) — mesmas regras do cadastro completo. */
export async function criarProduto(
  tx: Tx,
  input: { orgId: string } & Partial<DadosProdutoEntrada> & Pick<DadosProdutoEntrada, "nome" | "unidade">,
): Promise<string> {
  const { orgId, ...dados } = input;
  return salvarProduto(tx, orgId, dados);
}

export type DetalheProduto = z.output<typeof DadosProduto> & {
  id: string;
  categoriaNome: string | null;
  subcategoriaNome: string | null;
  temImagem: boolean;
  criadoEm: string;
  atualizadoEm: string;
};

export async function obterProduto(tx: Tx, orgId: string, id: string): Promise<DetalheProduto | null> {
  const [p] = await tx.query<Record<string, unknown>>(
    `select p.*, c.nome as categoria_nome, s.nome as subcategoria_nome,
            exists (select 1 from produto_imagens i where i.produto_id = p.id) as tem_imagem,
            to_char(p.criado_em, 'YYYY-MM-DD') as criado, to_char(p.atualizado_em, 'YYYY-MM-DD HH24:MI') as atualizado
       from produtos p
       left join categorias c on c.id = p.categoria_id
       left join categorias s on s.id = p.subcategoria_id
      where p.id = $1 and p.org_id = $2`,
    [id, orgId],
  );
  if (!p) return null;
  const codigos = await tx.query<{ codigo: string }>("select codigo from produto_codigos where produto_id = $1 order by codigo", [id]);
  const forn = await tx.query<{ fornecedor_id: string; principal: boolean }>(
    "select fornecedor_id, principal from produto_fornecedores where produto_id = $1", [id],
  );
  const num = (v: unknown) => (v === null || v === undefined ? undefined : Number(v));
  const str = (v: unknown) => (v === null || v === undefined ? undefined : String(v).trim());
  return {
    id: String(p.id), nome: String(p.nome), descricao: str(p.descricao), codigoInterno: str(p.codigo_interno),
    codigoBarras: str(p.codigo_barras), codigosAdicionais: codigos.map((c) => c.codigo), marca: str(p.marca),
    fabricante: str(p.fabricante), departamento: p.departamento as Departamento, categoriaId: str(p.categoria_id),
    subcategoriaId: str(p.subcategoria_id), unidade: p.unidade as (typeof UNIDADES)[number],
    unidadeCompra: str(p.unidade_compra) as (typeof UNIDADES_COMPRA)[number] | undefined, fatorCompra: Number(p.fator_compra),
    embalagem: str(p.embalagem), pesoKg: num(p.peso_kg), volumeL: num(p.volume_l), pesavel: Boolean(p.pesavel),
    custoReferencia: num(p.custo_referencia), precoVenda: num(p.preco_venda), estoqueMinimo: num(p.estoque_minimo),
    estoqueMaximo: num(p.estoque_maximo), fornecedorPrincipalId: forn.find((f) => f.principal)?.fornecedor_id,
    fornecedoresAlternativos: forn.filter((f) => !f.principal).map((f) => f.fornecedor_id), ncm: str(p.ncm),
    cest: str(p.cest), origem: num(p.origem), cfopVenda: str(p.cfop_venda), cstIcms: str(p.cst_icms),
    aliquotaIcms: num(p.aliquota_icms), obsFiscal: str(p.obs_fiscal), controlaLote: Boolean(p.controla_lote),
    controlaValidade: Boolean(p.controla_validade), ativo: Boolean(p.ativo),
    categoriaNome: (p.categoria_nome as string) ?? null, subcategoriaNome: (p.subcategoria_nome as string) ?? null,
    temImagem: Boolean(p.tem_imagem), criadoEm: String(p.criado), atualizadoEm: String(p.atualizado),
  };
}

export type Produto = {
  id: string;
  nome: string;
  unidade: string;
  codigoBarras: string | null;
  precoVenda: string | null;
  controlaValidade: boolean;
  pesavel: boolean;
};

/**
 * Localiza um produto ATIVO pelo código lido no caixa: código de barras
 * principal, código adicional ou código interno. É o que o PDV usa.
 */
export async function buscarPorCodigo(tx: Tx, orgId: string, codigo: string): Promise<Produto | null> {
  const c = codigo.trim();
  if (!c) return null;
  const [p] = await tx.query<Produto>(
    `select p.id, p.nome, p.unidade, p.codigo_barras as "codigoBarras", p.preco_venda::text as "precoVenda",
            p.controla_validade as "controlaValidade", p.pesavel
       from produtos p
      where p.org_id = $1 and p.ativo
        and (p.codigo_barras = $2
             or exists (select 1 from produto_codigos pc where pc.org_id = p.org_id and pc.produto_id = p.id and pc.codigo = $2)
             or lower(p.codigo_interno) = lower($2))
      limit 1`,
    [orgId, c],
  );
  return p ?? null;
}

/** Compatibilidade: busca por código de barras (principal ou adicional). */
export const buscarPorCodigoBarras = buscarPorCodigo;

// --------------------------------------------------------------- imagem

const ASSINATURAS: [string, (b: Uint8Array) => boolean][] = [
  ["image/jpeg", (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ["image/png", (b) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47],
  ["image/webp", (b) => String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP"],
];

/** Detecta o tipo pelo conteúdo (não pela extensão nem pelo que o navegador diz). */
export function tipoImagem(bytes: Uint8Array): string | null {
  return ASSINATURAS.find(([, ok]) => ok(bytes))?.[0] ?? null;
}

export async function salvarImagem(tx: Tx, orgId: string, produtoId: string, bytes: Uint8Array) {
  if (bytes.length === 0) throw new Error("Imagem vazia");
  if (bytes.length > 1024 * 1024) throw new Error("Imagem maior que 1 MB");
  const mime = tipoImagem(bytes);
  if (!mime) throw new Error("Imagem precisa ser JPG, PNG ou WEBP");
  await tx.query(
    `insert into produto_imagens (produto_id, org_id, mime, dados) values ($1, $2, $3, $4)
     on conflict (produto_id) do update set mime = excluded.mime, dados = excluded.dados, atualizado_em = now()`,
    [produtoId, orgId, mime, bytes],
  );
}

export async function removerImagem(tx: Tx, orgId: string, produtoId: string) {
  await tx.query("delete from produto_imagens where produto_id = $1 and org_id = $2", [produtoId, orgId]);
}

// --------------------------------------------------------------- categorias

export type Categoria = { id: string; nome: string; paiId: string | null; produtos: number };

export async function listarCategorias(tx: Tx, orgId: string): Promise<Categoria[]> {
  const rows = await tx.query<{ id: string; nome: string; pai_id: string | null; produtos: string }>(
    `select c.id, c.nome, c.pai_id,
            (select count(*) from produtos p where p.categoria_id = c.id or p.subcategoria_id = c.id) as produtos
       from categorias c where c.org_id = $1 order by lower(c.nome)`,
    [orgId],
  );
  return rows.map((r) => ({ id: r.id, nome: r.nome, paiId: r.pai_id, produtos: Number(r.produtos) }));
}

export async function criarCategoria(tx: Tx, orgId: string, nome: string, paiId?: string): Promise<string> {
  const n = z.string().trim().min(1, "informe o nome").max(80).parse(nome);
  const [r] = await tx.query<{ id: string }>(
    "insert into categorias (org_id, nome, pai_id) values ($1, $2, $3) returning id",
    [orgId, n, paiId ?? null],
  );
  return r.id;
}

export async function renomearCategoria(tx: Tx, orgId: string, id: string, nome: string) {
  const n = z.string().trim().min(1).max(80).parse(nome);
  const r = await tx.query("update categorias set nome = $1 where id = $2 and org_id = $3 returning id", [n, id, orgId]);
  if (!r.length) throw new Error("Categoria não encontrada");
}

export class CategoriaEmUsoError extends Error {
  constructor() {
    super("A categoria tem produtos ou subcategorias. Mova-os antes de excluir.");
  }
}

export async function removerCategoria(tx: Tx, orgId: string, id: string) {
  const [uso] = await tx.query<{ n: string }>(
    `select (select count(*) from produtos where categoria_id = $1 or subcategoria_id = $1)
          + (select count(*) from categorias where pai_id = $1) as n`,
    [id],
  );
  if (Number(uso.n) > 0) throw new CategoriaEmUsoError();
  const r = await tx.query("delete from categorias where id = $1 and org_id = $2 returning id", [id, orgId]);
  if (!r.length) throw new Error("Categoria não encontrada");
}

// --------------------------------------------------------------- em lote

export const AlteracaoLote = z.discriminatedUnion("campo", [
  z.object({ campo: z.literal("ativo"), valor: z.boolean() }),
  z.object({ campo: z.literal("departamento"), valor: z.enum(DEPS) }),
  z.object({ campo: z.literal("categoria"), categoriaId: z.uuid().nullable(), subcategoriaId: z.uuid().nullable() }),
  z.object({ campo: z.literal("fornecedorPrincipal"), valor: z.uuid().nullable() }),
  z.object({ campo: z.literal("marca"), valor: z.string().trim().max(80).nullable() }),
  z.object({ campo: z.literal("estoqueMinimo"), valor: z.number().nonnegative().nullable() }),
  z.object({ campo: z.literal("estoqueMaximo"), valor: z.number().nonnegative().nullable() }),
  z.object({ campo: z.literal("controlaValidade"), valor: z.boolean() }),
  z.object({ campo: z.literal("controlaLote"), valor: z.boolean() }),
  z.object({ campo: z.literal("reajustePreco"), percentual: z.number().min(-90).max(500) }),
]);
export type AlteracaoLote = z.infer<typeof AlteracaoLote>;

/**
 * Aplica uma alteração a vários produtos de uma vez. Só campos da lista
 * acima; ids de outra organização são ignorados (filtro por org + RLS).
 * Retorna quantos produtos foram alterados.
 */
export async function alterarEmLote(tx: Tx, orgId: string, idsEntrada: string[], alteracaoEntrada: AlteracaoLote): Promise<number> {
  const ids = z.array(z.uuid()).min(1, "selecione ao menos um produto").max(5000).parse([...new Set(idsEntrada)]);
  const a = AlteracaoLote.parse(alteracaoEntrada);
  const arr = `{${ids.join(",")}}`;
  const simples: Record<string, string> = {
    ativo: "ativo", departamento: "departamento", marca: "marca", estoqueMinimo: "estoque_minimo",
    estoqueMaximo: "estoque_maximo", controlaValidade: "controla_validade", controlaLote: "controla_lote",
  };
  if (a.campo in simples && "valor" in a) {
    const r = await tx.query(
      `update produtos set ${simples[a.campo]} = $3 where org_id = $1 and id = any($2::uuid[]) returning id`,
      [orgId, arr, a.valor === "" ? null : a.valor],
    );
    return r.length;
  }
  if (a.campo === "categoria") {
    const r = await tx.query(
      "update produtos set categoria_id = $3, subcategoria_id = $4 where org_id = $1 and id = any($2::uuid[]) returning id",
      [orgId, arr, a.categoriaId, a.subcategoriaId],
    );
    return r.length;
  }
  if (a.campo === "reajustePreco") {
    const r = await tx.query(
      `update produtos set preco_venda = round(preco_venda * (1 + $3::numeric / 100), 2)
        where org_id = $1 and id = any($2::uuid[]) and preco_venda is not null returning id`,
      [orgId, arr, a.percentual],
    );
    return r.length;
  }
  // fornecedor principal
  const alvo = await tx.query<{ id: string }>("select id from produtos where org_id = $1 and id = any($2::uuid[])", [orgId, arr]);
  const alvoArr = `{${alvo.map((p) => p.id).join(",")}}`;
  if (!alvo.length) return 0;
  const fornecedor = (a as { valor: string | null }).valor;
  await tx.query("delete from produto_fornecedores where org_id = $1 and produto_id = any($2::uuid[]) and (principal or fornecedor_id = $3)", [orgId, alvoArr, fornecedor]);
  if (fornecedor) {
    await tx.query(
      `insert into produto_fornecedores (org_id, produto_id, fornecedor_id, principal)
       select $1, unnest($2::uuid[]), $3, true`,
      [orgId, alvoArr, fornecedor],
    );
  }
  return alvo.length;
}

import type { Tx } from "@/db/types";
import {
  DadosProduto, DEPARTAMENTOS, gtinValido, obterProduto, salvarProduto, UNIDADES, UNIDADES_COMPRA,
  type DadosProdutoEntrada,
} from "./produtos";

/*
 * Importação de produtos por planilha. O navegador lê o arquivo e mapeia as
 * colunas; aqui, no servidor, cada linha é convertida, validada e conferida
 * contra o banco — nada é gravado sem passar por esta validação.
 */

export type CampoImportacao = { chave: string; rotulo: string; obrigatorio?: boolean; sinonimos: string[] };

export const CAMPOS_IMPORTACAO: CampoImportacao[] = [
  { chave: "nome", rotulo: "Nome", obrigatorio: true, sinonimos: ["nome", "produto", "descricao do produto", "nome do produto", "item", "xprod"] },
  { chave: "codigo_barras", rotulo: "Código de barras (EAN)", sinonimos: ["ean", "gtin", "codigo de barras", "cod barras", "codbarras", "ean13", "cean"] },
  { chave: "codigo_interno", rotulo: "Código interno", sinonimos: ["codigo interno", "cod interno", "codigo", "cod", "sku", "referencia", "ref", "cprod"] },
  { chave: "codigos_adicionais", rotulo: "Códigos de barras adicionais", sinonimos: ["codigos adicionais", "ean adicional", "eans adicionais", "outros eans"] },
  { chave: "descricao", rotulo: "Descrição", sinonimos: ["descricao", "detalhes", "observacao"] },
  { chave: "marca", rotulo: "Marca", sinonimos: ["marca"] },
  { chave: "fabricante", rotulo: "Fabricante", sinonimos: ["fabricante", "industria"] },
  { chave: "departamento", rotulo: "Departamento", sinonimos: ["departamento", "setor", "secao"] },
  { chave: "categoria", rotulo: "Categoria", sinonimos: ["categoria", "grupo", "familia"] },
  { chave: "subcategoria", rotulo: "Subcategoria", sinonimos: ["subcategoria", "subgrupo", "sub categoria"] },
  { chave: "unidade", rotulo: "Unidade de venda", sinonimos: ["unidade", "un", "und", "unidade de venda", "ucom"] },
  { chave: "unidade_compra", rotulo: "Unidade de compra", sinonimos: ["unidade de compra", "un compra", "embalagem de compra"] },
  { chave: "fator_compra", rotulo: "Fator de conversão", sinonimos: ["fator", "fator de conversao", "qtd por embalagem", "quantidade por caixa"] },
  { chave: "embalagem", rotulo: "Embalagem", sinonimos: ["embalagem"] },
  { chave: "peso_kg", rotulo: "Peso (kg)", sinonimos: ["peso", "peso kg", "peso liquido"] },
  { chave: "volume_l", rotulo: "Volume (L)", sinonimos: ["volume", "volume l", "litros"] },
  { chave: "pesavel", rotulo: "Pesável (sim/não)", sinonimos: ["pesavel", "balanca", "granel", "vendido por peso"] },
  { chave: "custo", rotulo: "Custo de aquisição", sinonimos: ["custo", "preco de custo", "custo unitario", "custo de aquisicao"] },
  { chave: "preco_venda", rotulo: "Preço de venda", sinonimos: ["preco", "preco de venda", "venda", "preco venda", "valor"] },
  { chave: "estoque_minimo", rotulo: "Estoque mínimo", sinonimos: ["estoque minimo", "minimo", "est min"] },
  { chave: "estoque_maximo", rotulo: "Estoque máximo", sinonimos: ["estoque maximo", "maximo", "est max"] },
  { chave: "fornecedor_cnpj", rotulo: "CNPJ do fornecedor principal", sinonimos: ["cnpj fornecedor", "fornecedor cnpj", "cnpj"] },
  { chave: "ncm", rotulo: "NCM", sinonimos: ["ncm"] },
  { chave: "cest", rotulo: "CEST", sinonimos: ["cest"] },
  { chave: "origem", rotulo: "Origem (0–8)", sinonimos: ["origem", "origem da mercadoria"] },
  { chave: "cfop_venda", rotulo: "CFOP de venda", sinonimos: ["cfop", "cfop venda"] },
  { chave: "cst_icms", rotulo: "CST/CSOSN", sinonimos: ["cst", "csosn", "cst icms"] },
  { chave: "aliquota_icms", rotulo: "Alíquota ICMS (%)", sinonimos: ["aliquota", "icms", "aliquota icms"] },
  { chave: "controla_lote", rotulo: "Controla lote (sim/não)", sinonimos: ["controla lote", "lote"] },
  { chave: "controla_validade", rotulo: "Controla validade (sim/não)", sinonimos: ["controla validade", "validade", "perecivel"] },
  { chave: "ativo", rotulo: "Ativo (sim/não)", sinonimos: ["ativo", "status", "situacao"] },
];

export const MAX_LINHAS = 5000;

const sem = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Sugere o campo de destino para cada cabeçalho da planilha. */
export function sugerirMapeamento(cabecalhos: string[]): Record<number, string> {
  const mapa: Record<number, string> = {};
  const usados = new Set<string>();
  cabecalhos.forEach((h, i) => {
    const n = sem(h);
    const campo = CAMPOS_IMPORTACAO.find((c) => !usados.has(c.chave) && (c.sinonimos.includes(n) || sem(c.rotulo) === n));
    if (campo) {
      mapa[i] = campo.chave;
      usados.add(campo.chave);
    }
  });
  return mapa;
}

/** Número em formato brasileiro ("1.234,56") ou internacional ("1234.56"). */
export function parseNumero(v: string): number | null {
  const t = v.trim().replace(/^R\$\s*/i, "").replace(/%$/, "");
  if (!t) return null;
  const n = t.includes(",") ? Number(t.replace(/\./g, "").replace(",", ".")) : Number(t);
  return Number.isFinite(n) ? n : NaN;
}

function parseBool(v: string): boolean | null {
  const t = sem(v);
  if (!t) return null;
  if (["sim", "s", "x", "true", "1", "ativo", "yes", "y"].includes(t)) return true;
  if (["nao", "n", "false", "0", "inativo", "no"].includes(t)) return false;
  return null;
}

const digitos = (v: string) => v.replace(/\D/g, "");

export type LinhaEntrada = Record<string, string>; // chave do campo -> valor da célula

type Convertida = {
  dados: DadosProdutoEntrada;
  presentes: Set<string>;
  categoria?: string;
  subcategoria?: string;
  fornecedorCnpj?: string;
  erros: string[];
  avisos: string[];
};

/** Converte os textos da planilha nos tipos do cadastro, acumulando erros legíveis. */
export function converterLinha(l: LinhaEntrada): Convertida {
  const erros: string[] = [];
  const avisos: string[] = [];
  const presentes = new Set(Object.entries(l).filter(([, v]) => (v ?? "").trim() !== "").map(([k]) => k));
  const v = (k: string) => (l[k] ?? "").trim();
  const num = (k: string, rotulo: string) => {
    if (!v(k)) return undefined;
    const n = parseNumero(v(k));
    if (n === null || Number.isNaN(n)) {
      erros.push(`${rotulo}: "${v(k)}" não é um número`);
      return undefined;
    }
    return n;
  };
  const bool = (k: string, rotulo: string) => {
    if (!v(k)) return undefined;
    const b = parseBool(v(k));
    if (b === null) erros.push(`${rotulo}: use sim ou não`);
    return b ?? undefined;
  };

  let departamento: string | undefined;
  if (v("departamento")) {
    const alvo = sem(v("departamento"));
    departamento = Object.entries(DEPARTAMENTOS).find(([k, nome]) => sem(k) === alvo || sem(nome) === alvo)?.[0];
    if (!departamento) erros.push(`Departamento "${v("departamento")}" não existe`);
  }
  let unidade = v("unidade").toUpperCase();
  if (!unidade) {
    unidade = "UN";
    avisos.push("Sem unidade: usando UN");
  } else if (!(UNIDADES as readonly string[]).includes(unidade)) {
    erros.push(`Unidade "${unidade}" inválida (use ${UNIDADES.join(", ")})`);
  }
  const unidadeCompra = v("unidade_compra").toUpperCase() || undefined;
  if (unidadeCompra && !(UNIDADES_COMPRA as readonly string[]).includes(unidadeCompra)) erros.push(`Unidade de compra "${unidadeCompra}" inválida`);

  const ean = digitos(v("codigo_barras")) || undefined;
  if (ean && !gtinValido(ean)) erros.push(`Código de barras ${ean} com dígito verificador errado`);
  const adicionais = v("codigos_adicionais").split(/[;|,\s]+/).map(digitos).filter(Boolean);
  for (const a of adicionais) if (!gtinValido(a)) erros.push(`Código adicional ${a} inválido`);

  const origem = num("origem", "Origem");
  const precoVenda = num("preco_venda", "Preço");

  const dados: DadosProdutoEntrada = {
    nome: v("nome"),
    descricao: v("descricao") || undefined,
    codigoInterno: v("codigo_interno") || undefined,
    codigoBarras: ean,
    codigosAdicionais: adicionais.filter(gtinValido),
    marca: v("marca") || undefined,
    fabricante: v("fabricante") || undefined,
    departamento: departamento as DadosProdutoEntrada["departamento"],
    unidade: unidade as DadosProdutoEntrada["unidade"],
    unidadeCompra: unidadeCompra as DadosProdutoEntrada["unidadeCompra"],
    fatorCompra: num("fator_compra", "Fator de conversão"),
    embalagem: v("embalagem") || undefined,
    pesoKg: num("peso_kg", "Peso"),
    volumeL: num("volume_l", "Volume"),
    pesavel: bool("pesavel", "Pesável"),
    custoReferencia: num("custo", "Custo"),
    precoVenda: precoVenda === undefined ? undefined : Math.round(precoVenda * 100) / 100,
    estoqueMinimo: num("estoque_minimo", "Estoque mínimo"),
    estoqueMaximo: num("estoque_maximo", "Estoque máximo"),
    ncm: digitos(v("ncm")) || undefined,
    cest: digitos(v("cest")) || undefined,
    origem,
    cfopVenda: digitos(v("cfop_venda")) || undefined,
    cstIcms: digitos(v("cst_icms")) || undefined,
    aliquotaIcms: num("aliquota_icms", "Alíquota"),
    controlaLote: bool("controla_lote", "Controla lote"),
    controlaValidade: bool("controla_validade", "Controla validade"),
    ativo: bool("ativo", "Ativo"),
  };
  if (!dados.nome) erros.push("Nome é obrigatório");

  // Validação do cadastro (mesmas regras do formulário).
  const r = DadosProduto.safeParse(dados);
  if (!r.success) for (const i of r.error.issues) erros.push(i.message);

  return {
    dados, presentes, erros: [...new Set(erros)], avisos,
    categoria: v("categoria") || undefined, subcategoria: v("subcategoria") || undefined,
    fornecedorCnpj: digitos(v("fornecedor_cnpj")) || undefined,
  };
}

export type StatusLinha = "novo" | "existente" | "erro";
export type ResultadoLinha = {
  linha: number; // número da linha na planilha (cabeçalho = 1)
  nome: string;
  status: StatusLinha;
  erros: string[];
  avisos: string[];
  existenteId?: string;
};

export type Validacao = {
  linhas: ResultadoLinha[];
  resumo: { total: number; novos: number; existentes: number; erros: number };
};

type Contexto = { categorias: Map<string, { id: string; paiId: string | null }>; fornecedores: Map<string, string> };

async function carregarContexto(tx: Tx, orgId: string): Promise<Contexto> {
  const cats = await tx.query<{ id: string; nome: string; pai_id: string | null; pai_nome: string | null }>(
    `select c.id, c.nome, c.pai_id, p.nome as pai_nome from categorias c left join categorias p on p.id = c.pai_id where c.org_id = $1`,
    [orgId],
  );
  const categorias = new Map(cats.map((c) => [`${c.pai_nome ? sem(c.pai_nome) + "/" : ""}${sem(c.nome)}`, { id: c.id, paiId: c.pai_id }]));
  const forn = await tx.query<{ id: string; cnpj: string }>("select id, cnpj from fornecedores where org_id = $1", [orgId]);
  return { categorias, fornecedores: new Map(forn.map((f) => [f.cnpj, f.id])) };
}

/** Valida as linhas sem gravar nada: erros, duplicados no arquivo e produtos já cadastrados. */
export async function validarImportacao(tx: Tx, orgId: string, linhas: LinhaEntrada[]): Promise<Validacao & { convertidas: Convertida[] }> {
  if (linhas.length > MAX_LINHAS) throw new Error(`A planilha tem mais de ${MAX_LINHAS} linhas. Divida em arquivos menores.`);
  const ctx = await carregarContexto(tx, orgId);
  const convertidas = linhas.map(converterLinha);

  // Produtos existentes por código de barras (principal/adicional) e código interno.
  const eans = [...new Set(convertidas.map((c) => c.dados.codigoBarras).filter(Boolean))] as string[];
  const internos = [...new Set(convertidas.map((c) => c.dados.codigoInterno?.toLowerCase()).filter(Boolean))] as string[];
  const porEan = new Map<string, string>();
  const porInterno = new Map<string, string>();
  if (eans.length) {
    const rows = await tx.query<{ id: string; codigo: string }>(
      `select id, codigo_barras as codigo from produtos where org_id = $1 and codigo_barras in (select jsonb_array_elements_text($2::jsonb))
       union all select produto_id, codigo from produto_codigos where org_id = $1 and codigo in (select jsonb_array_elements_text($2::jsonb))`,
      [orgId, JSON.stringify(eans)],
    );
    rows.forEach((r) => porEan.set(r.codigo, r.id));
  }
  if (internos.length) {
    const rows = await tx.query<{ id: string; codigo: string }>(
      `select id, lower(codigo_interno) as codigo from produtos
        where org_id = $1 and lower(codigo_interno) in (select jsonb_array_elements_text($2::jsonb))`,
      [orgId, JSON.stringify(internos)],
    );
    rows.forEach((r) => porInterno.set(r.codigo, r.id));
  }

  const vistosEan = new Map<string, number>();
  const vistosInterno = new Map<string, number>();
  const resultado: ResultadoLinha[] = convertidas.map((c, i) => {
    const linha = i + 2;
    const erros = [...c.erros];
    const ean = c.dados.codigoBarras;
    const interno = c.dados.codigoInterno?.toLowerCase();
    if (ean) {
      if (vistosEan.has(ean)) erros.push(`Código de barras repetido na planilha (linha ${vistosEan.get(ean)})`);
      else vistosEan.set(ean, linha);
    }
    if (interno) {
      if (vistosInterno.has(interno)) erros.push(`Código interno repetido na planilha (linha ${vistosInterno.get(interno)})`);
      else vistosInterno.set(interno, linha);
    }
    const idEan = ean ? porEan.get(ean) : undefined;
    const idInterno = interno ? porInterno.get(interno) : undefined;
    if (idEan && idInterno && idEan !== idInterno) {
      erros.push("Código de barras e código interno pertencem a produtos diferentes já cadastrados");
    }
    if (c.categoria) {
      if (!ctx.categorias.has(sem(c.categoria))) c.avisos.push(`Categoria "${c.categoria}" será criada`);
      if (c.subcategoria && !ctx.categorias.has(`${sem(c.categoria)}/${sem(c.subcategoria)}`)) c.avisos.push(`Subcategoria "${c.subcategoria}" será criada`);
    } else if (c.subcategoria) {
      erros.push("Subcategoria informada sem categoria");
    }
    if (c.fornecedorCnpj && !ctx.fornecedores.has(c.fornecedorCnpj)) {
      erros.push(`Fornecedor ${c.fornecedorCnpj} não cadastrado (importe uma NF-e dele antes)`);
    }
    const existenteId = idEan ?? idInterno;
    return {
      linha, nome: c.dados.nome || "(sem nome)", erros: [...new Set(erros)], avisos: c.avisos,
      status: erros.length ? "erro" : existenteId ? "existente" : "novo", existenteId,
    };
  });

  return {
    convertidas,
    linhas: resultado,
    resumo: {
      total: resultado.length,
      novos: resultado.filter((r) => r.status === "novo").length,
      existentes: resultado.filter((r) => r.status === "existente").length,
      erros: resultado.filter((r) => r.status === "erro").length,
    },
  };
}

export type PoliticaImportacao = {
  /** "validos": importa as linhas sem erro; "tudo": só importa se nenhuma linha tiver erro. */
  lote: "validos" | "tudo";
  /** O que fazer com produtos que já existem. */
  existentes: "ignorar" | "atualizar";
};

export type Relatorio = {
  total: number;
  criados: number;
  atualizados: number;
  ignorados: number;
  falhas: { linha: number; nome: string; erros: string[] }[];
  categoriasCriadas: number;
};

export class ImportacaoBloqueadaError extends Error {
  constructor(public falhas: Relatorio["falhas"]) {
    super(`${falhas.length} linha(s) com erro. Pela política "tudo ou nada", nada foi importado.`);
  }
}

const CAMPO_PARA_DADO: Record<string, keyof DadosProdutoEntrada> = {
  nome: "nome", descricao: "descricao", codigo_interno: "codigoInterno", codigo_barras: "codigoBarras",
  codigos_adicionais: "codigosAdicionais", marca: "marca", fabricante: "fabricante", departamento: "departamento",
  unidade: "unidade", unidade_compra: "unidadeCompra", fator_compra: "fatorCompra", embalagem: "embalagem",
  peso_kg: "pesoKg", volume_l: "volumeL", pesavel: "pesavel", custo: "custoReferencia", preco_venda: "precoVenda",
  estoque_minimo: "estoqueMinimo", estoque_maximo: "estoqueMaximo", ncm: "ncm", cest: "cest", origem: "origem",
  cfop_venda: "cfopVenda", cst_icms: "cstIcms", aliquota_icms: "aliquotaIcms", controla_lote: "controlaLote",
  controla_validade: "controlaValidade", ativo: "ativo",
};

/**
 * Importa conforme a política. Valida de novo (não confia na prévia do
 * navegador) e grava cada linha num savepoint: um erro inesperado numa linha
 * não derruba as outras, a menos que a política seja "tudo ou nada".
 */
export async function importarProdutos(tx: Tx, orgId: string, linhas: LinhaEntrada[], politica: PoliticaImportacao): Promise<Relatorio> {
  const v = await validarImportacao(tx, orgId, linhas);
  const falhas: Relatorio["falhas"] = v.linhas.filter((l) => l.status === "erro").map((l) => ({ linha: l.linha, nome: l.nome, erros: l.erros }));
  if (politica.lote === "tudo" && falhas.length) throw new ImportacaoBloqueadaError(falhas);

  const ctx = await carregarContexto(tx, orgId);
  let criados = 0, atualizados = 0, ignorados = 0, categoriasCriadas = 0;

  const categoria = async (nome: string, pai?: { id: string; nome: string }) => {
    const chave = `${pai ? sem(pai.nome) + "/" : ""}${sem(nome)}`;
    const existente = ctx.categorias.get(chave);
    if (existente) return existente.id;
    const [r] = await tx.query<{ id: string }>("insert into categorias (org_id, nome, pai_id) values ($1, $2, $3) returning id", [orgId, nome.trim(), pai?.id ?? null]);
    ctx.categorias.set(chave, { id: r.id, paiId: pai?.id ?? null });
    categoriasCriadas++;
    return r.id;
  };

  for (let i = 0; i < v.linhas.length; i++) {
    const res = v.linhas[i];
    const c = v.convertidas[i];
    if (res.status === "erro") continue;
    if (res.status === "existente" && politica.existentes === "ignorar") {
      ignorados++;
      continue;
    }
    await tx.query("savepoint linha_importacao");
    try {
      const catId = c.categoria ? await categoria(c.categoria) : undefined;
      const subId = c.categoria && c.subcategoria ? await categoria(c.subcategoria, { id: catId!, nome: c.categoria }) : undefined;
      const fornecedorId = c.fornecedorCnpj ? ctx.fornecedores.get(c.fornecedorCnpj) : undefined;

      if (res.status === "existente" && res.existenteId) {
        // Atualiza só o que veio preenchido na planilha; o resto é mantido.
        const atual = await obterProduto(tx, orgId, res.existenteId);
        if (!atual) throw new Error("Produto não encontrado");
        const mesclado: DadosProdutoEntrada = { ...atual };
        for (const campo of c.presentes) {
          const k = CAMPO_PARA_DADO[campo];
          if (k) (mesclado as Record<string, unknown>)[k] = (c.dados as Record<string, unknown>)[k];
        }
        if (catId) { mesclado.categoriaId = catId; mesclado.subcategoriaId = subId; }
        if (fornecedorId) {
          mesclado.fornecedoresAlternativos = [...(atual.fornecedoresAlternativos ?? []), ...(atual.fornecedorPrincipalId ? [atual.fornecedorPrincipalId] : [])]
            .filter((f) => f !== fornecedorId);
          mesclado.fornecedorPrincipalId = fornecedorId;
        }
        await salvarProduto(tx, orgId, mesclado, res.existenteId);
        atualizados++;
      } else {
        await salvarProduto(tx, orgId, { ...c.dados, categoriaId: catId, subcategoriaId: subId, fornecedorPrincipalId: fornecedorId });
        criados++;
      }
      await tx.query("release savepoint linha_importacao");
    } catch (e) {
      await tx.query("rollback to savepoint linha_importacao");
      if (politica.lote === "tudo") throw e;
      const code = (e as { code?: string }).code;
      falhas.push({
        linha: res.linha, nome: res.nome,
        erros: [code === "23505" ? "Código já usado por outro produto" : code === "23514" ? "Valor fora do formato aceito" : (e as Error).message],
      });
    }
  }
  falhas.sort((a, b) => a.linha - b.linha);
  return { total: v.linhas.length, criados, atualizados, ignorados, falhas, categoriasCriadas };
}

/** Planilha-modelo (CSV com ; para o Excel em português). */
export function modeloCsv(): string {
  const cab = ["nome", "codigo_barras", "codigo_interno", "marca", "departamento", "categoria", "subcategoria", "unidade",
    "pesavel", "unidade_compra", "fator_compra", "custo", "preco_venda", "estoque_minimo", "estoque_maximo", "ncm", "cest",
    "origem", "fornecedor_cnpj", "controla_validade"];
  const ex = ["Arroz Tipo 1 5kg", "7891000315507", "ARZ-5", "Marca Exemplo", "Mercearia", "Grãos", "Arroz", "UN", "não",
    "FD", "6", "18,50", "27,90", "10", "60", "10063021", "", "0", "", "sim"];
  return "﻿" + [cab.join(";"), ex.join(";")].join("\r\n");
}

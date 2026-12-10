"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { comoUsuario, contexto, podeGerir } from "./contexto";
import type { Estado } from "./acoes";
import {
  alterarEmLote, AlteracaoLote, CategoriaEmUsoError, criarCategoria, DEPARTAMENTOS, removerCategoria, removerImagem,
  renomearCategoria, salvarImagem, salvarProduto, type DadosProdutoEntrada,
} from "@/domain/produtos";
import {
  importarProdutos, ImportacaoBloqueadaError, MAX_LINHAS, validarImportacao,
  type LinhaEntrada, type PoliticaImportacao, type Relatorio, type Validacao,
} from "@/domain/importacao";

const ROTULOS: Record<string, string> = {
  nome: "Nome", codigoInterno: "Código interno", codigoBarras: "Código de barras", codigosAdicionais: "Códigos adicionais",
  unidade: "Unidade", estoqueMaximo: "Estoque máximo", subcategoriaId: "Subcategoria", precoVenda: "Preço",
  ncm: "NCM", cest: "CEST", cfopVenda: "CFOP", cstIcms: "CST/CSOSN", fatorCompra: "Fator",
};

function erroAmigavel(e: unknown): Estado {
  if (e instanceof ZodError) {
    const campos: Record<string, string> = {};
    for (const i of e.issues) campos[String(i.path[0] ?? "geral")] = i.message;
    const lista = Object.entries(campos).map(([k, m]) => `${ROTULOS[k] ?? k}: ${m}`).slice(0, 3).join(" · ");
    return { erro: `Revise: ${lista}`, campos };
  }
  if (e instanceof CategoriaEmUsoError) return { erro: e.message };
  const err = e as { code?: string; message?: string };
  if (err.code === "23505") {
    if (/código de barras/.test(err.message ?? "")) return { erro: err.message!.replace(/^./, (c) => c.toUpperCase()) + "." };
    return { erro: "Código de barras, código interno ou nome de categoria já usado por outro cadastro." };
  }
  if (err.code === "23514") return { erro: /subcategoria|categoria/.test(err.message ?? "") ? "A subcategoria não pertence à categoria escolhida." : "Algum valor está fora do formato aceito." };
  if (err.code === "42501") return { erro: "Seu perfil não tem permissão para esta ação." };
  if (e instanceof Error && /^(Imagem|Produto não encontrado|Categoria não encontrada)/.test(e.message)) return { erro: e.message };
  console.error("[produtos] erro inesperado", err.code ?? "sem código");
  return { erro: "Não foi possível concluir. Tente novamente." };
}

const txt = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
};
const num = (fd: FormData, k: string) => {
  const v = txt(fd, k);
  if (v === undefined) return undefined;
  const n = Number(v.replace(/\s/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
};
const marcado = (fd: FormData, k: string) => fd.get(k) === "on";

/** Lê o formulário do cadastro nos tipos do domínio (a validação é do domínio). */
function dadosDoForm(fd: FormData): DadosProdutoEntrada {
  const dep = txt(fd, "departamento") ?? "mercearia";
  return {
    nome: txt(fd, "nome") ?? "",
    descricao: txt(fd, "descricao"),
    codigoInterno: txt(fd, "codigoInterno"),
    codigoBarras: txt(fd, "codigoBarras")?.replace(/\D/g, ""),
    codigosAdicionais: (txt(fd, "codigosAdicionais") ?? "").split(/[\s,;]+/).map((c) => c.replace(/\D/g, "")).filter(Boolean),
    marca: txt(fd, "marca"),
    fabricante: txt(fd, "fabricante"),
    departamento: (dep in DEPARTAMENTOS ? dep : "mercearia") as DadosProdutoEntrada["departamento"],
    categoriaId: txt(fd, "categoriaId"),
    subcategoriaId: txt(fd, "subcategoriaId"),
    unidade: (txt(fd, "unidade") ?? "UN") as DadosProdutoEntrada["unidade"],
    unidadeCompra: txt(fd, "unidadeCompra") as DadosProdutoEntrada["unidadeCompra"],
    fatorCompra: num(fd, "fatorCompra") ?? 1,
    embalagem: txt(fd, "embalagem"),
    pesoKg: num(fd, "pesoKg"),
    volumeL: num(fd, "volumeL"),
    pesavel: marcado(fd, "pesavel"),
    custoReferencia: num(fd, "custoReferencia"),
    precoVenda: num(fd, "precoVenda"),
    estoqueMinimo: num(fd, "estoqueMinimo"),
    estoqueMaximo: num(fd, "estoqueMaximo"),
    fornecedorPrincipalId: txt(fd, "fornecedorPrincipalId"),
    fornecedoresAlternativos: fd.getAll("fornecedoresAlternativos").filter((v): v is string => typeof v === "string" && v !== ""),
    ncm: txt(fd, "ncm")?.replace(/\D/g, ""),
    cest: txt(fd, "cest")?.replace(/\D/g, ""),
    origem: num(fd, "origem"),
    cfopVenda: txt(fd, "cfopVenda")?.replace(/\D/g, ""),
    cstIcms: txt(fd, "cstIcms")?.replace(/\D/g, ""),
    aliquotaIcms: num(fd, "aliquotaIcms"),
    obsFiscal: txt(fd, "obsFiscal"),
    controlaLote: marcado(fd, "controlaLote"),
    controlaValidade: marcado(fd, "controlaValidade"),
    ativo: marcado(fd, "ativo"),
  };
}

export async function salvarProdutoAcao(_: Estado, fd: FormData): Promise<Estado> {
  const c = await contexto();
  if (!podeGerir(c)) return { erro: "Só dono ou gerente cadastra e edita produtos." };
  const id = txt(fd, "id");
  const imagem = fd.get("imagem");
  let produtoId: string;
  try {
    produtoId = await comoUsuario(async (tx) => {
      const pid = await salvarProduto(tx, c.org.id, dadosDoForm(fd), id);
      if (fd.get("removerImagem") === "on") await removerImagem(tx, c.org.id, pid);
      if (imagem instanceof File && imagem.size > 0) {
        if (imagem.size > 1024 * 1024) throw new Error("Imagem maior que 1 MB");
        await salvarImagem(tx, c.org.id, pid, new Uint8Array(await imagem.arrayBuffer()));
      }
      return pid;
    });
  } catch (e) {
    return erroAmigavel(e);
  }
  revalidatePath("/", "layout");
  if (!id) redirect(`/produtos/${produtoId}?criado=1`);
  return { ok: true, mensagem: "Produto salvo." };
}

// -------------------------------------------------------------- categorias

export async function criarCategoriaAcao(_: Estado, fd: FormData): Promise<Estado> {
  const c = await contexto();
  if (!podeGerir(c)) return { erro: "Só dono ou gerente organiza categorias." };
  try {
    await comoUsuario((tx) => criarCategoria(tx, c.org.id, txt(fd, "nome") ?? "", txt(fd, "paiId")));
  } catch (e) {
    return erroAmigavel(e);
  }
  revalidatePath("/produtos", "layout");
  return { ok: true, mensagem: txt(fd, "paiId") ? "Subcategoria criada." : "Categoria criada." };
}

export async function renomearCategoriaAcao(id: string, nome: string): Promise<Estado> {
  const c = await contexto();
  try {
    await comoUsuario((tx) => renomearCategoria(tx, c.org.id, id, nome));
  } catch (e) {
    return erroAmigavel(e);
  }
  revalidatePath("/produtos", "layout");
  return { ok: true, mensagem: "Nome atualizado." };
}

export async function removerCategoriaAcao(id: string): Promise<Estado> {
  const c = await contexto();
  try {
    await comoUsuario((tx) => removerCategoria(tx, c.org.id, id));
  } catch (e) {
    return erroAmigavel(e);
  }
  revalidatePath("/produtos", "layout");
  return { ok: true, mensagem: "Categoria excluída." };
}

// -------------------------------------------------------------- em lote

export async function alterarEmLoteAcao(ids: string[], alteracao: AlteracaoLote): Promise<Estado> {
  const c = await contexto();
  if (!podeGerir(c)) return { erro: "Só dono ou gerente altera produtos em lote." };
  if (!Array.isArray(ids) || ids.length === 0) return { erro: "Selecione ao menos um produto." };
  try {
    const n = await comoUsuario((tx) => alterarEmLote(tx, c.org.id, ids, AlteracaoLote.parse(alteracao)));
    revalidatePath("/", "layout");
    return { ok: true, mensagem: `${n} produto(s) alterado(s).` };
  } catch (e) {
    return erroAmigavel(e);
  }
}

// -------------------------------------------------------------- importação

function linhasSeguras(linhas: unknown): LinhaEntrada[] {
  if (!Array.isArray(linhas)) throw new Error("Planilha inválida");
  if (linhas.length > MAX_LINHAS) throw new Error(`Máximo de ${MAX_LINHAS} linhas por importação`);
  return linhas.map((l) =>
    Object.fromEntries(Object.entries((l ?? {}) as Record<string, unknown>).map(([k, v]) => [k.slice(0, 40), String(v ?? "").slice(0, 2000)])),
  );
}

export async function validarImportacaoAcao(linhas: LinhaEntrada[]): Promise<{ erro?: string; validacao?: Validacao }> {
  const c = await contexto();
  if (!podeGerir(c)) return { erro: "Só dono ou gerente importa produtos." };
  try {
    const v = await comoUsuario((tx) => validarImportacao(tx, c.org.id, linhasSeguras(linhas)));
    return { validacao: { linhas: v.linhas, resumo: v.resumo } };
  } catch (e) {
    return { erro: e instanceof Error && /linhas|Planilha/.test(e.message) ? e.message : "Não foi possível validar a planilha." };
  }
}

export async function importarProdutosAcao(
  linhas: LinhaEntrada[], politica: PoliticaImportacao,
): Promise<{ erro?: string; relatorio?: Relatorio; bloqueio?: Relatorio["falhas"] }> {
  const c = await contexto();
  if (!podeGerir(c)) return { erro: "Só dono ou gerente importa produtos." };
  const p: PoliticaImportacao = {
    lote: politica?.lote === "tudo" ? "tudo" : "validos",
    existentes: politica?.existentes === "atualizar" ? "atualizar" : "ignorar",
  };
  try {
    const relatorio = await comoUsuario((tx) => importarProdutos(tx, c.org.id, linhasSeguras(linhas), p));
    revalidatePath("/", "layout");
    return { relatorio };
  } catch (e) {
    if (e instanceof ImportacaoBloqueadaError) return { erro: e.message, bloqueio: e.falhas };
    console.error("[importacao] erro", (e as { code?: string }).code ?? "sem código");
    return { erro: "A importação falhou e nada foi gravado. Tente de novo." };
  }
}

"use server";

import { createHash } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { DEV_COOKIE, loginLocalPermitido, supabaseConfigurado, supabaseServidor } from "./auth";
import { comoUsuario, contexto, FILIAL_COOKIE, ORG_COOKIE, podeGerir } from "./contexto";
import { getDb } from "./db";
import { criarFilial, criarOrganizacao } from "@/domain/organizacoes";
import { criarProduto, DEPARTAMENTOS, type Departamento } from "@/domain/produtos";
import { baixar, EstoqueInsuficienteError, registrarEntrada } from "@/domain/estoque";
import { DestinatarioDivergenteError, importarCompra, ItensSemCadastroError, NotaJaImportadaError } from "@/domain/nfe";
import { cancelarConvite, convidar, removerMembro } from "@/domain/equipe";
import { PREFS_COOKIE, normalizarPrefs, type Preferencias } from "@/lib/preferencias";

export type Estado = {
  ok?: boolean;
  erro?: string;
  mensagem?: string;
  campos?: Record<string, string>;
  pendentes?: { codigo: string; ean: string | null; descricao: string; unidade: string }[];
  xml?: string;
};

const ANO = 60 * 60 * 24 * 365;
const cookieOpts = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/" };

function texto(fd: FormData, k: string) {
  const v = fd.get(k);
  return typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
}
function numero(fd: FormData, k: string) {
  const v = texto(fd, k);
  if (v === undefined) return undefined;
  const num = Number(v.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(num) ? num : NaN;
}

const MENSAGENS_DOMINIO = [
  /^quantidade (inválida|deve ser maior que zero|aceita no máximo 3 casas decimais)$/,
  /^perda exige motivo$/,
  /^operador precisa de ao menos uma filial$/,
  /^XML (maior que 5 MB|com DOCTYPE não é aceito)$/,
  /^O arquivo não é uma NF-e válida$/,
  /^Chave (de acesso inválida|do protocolo diverge da chave da nota)$/,
  /^NF-e sem /,
  /^Item .+: soma dos lotes difere da quantidade da nota$/,
  /^Produto vinculado ao item .+ não pertence a esta organização$/,
  /^(convite não encontrado ou já aceito|membro não encontrado|Filial não encontrada)$/,
];

/** Converte erros técnicos em mensagens que o usuário entende. Nunca vaza SQL. */
function amigavel(e: unknown): Estado {
  if (e instanceof ZodError) {
    const campos: Record<string, string> = {};
    for (const i of e.issues) campos[String(i.path[0] ?? "geral")] = i.message;
    return { erro: "Revise os campos destacados.", campos };
  }
  // Erros do nosso domínio têm texto escrito para o usuário.
  if (e instanceof EstoqueInsuficienteError || e instanceof NotaJaImportadaError || e instanceof DestinatarioDivergenteError) {
    return { erro: e.message };
  }
  const code = (e as { code?: string }).code;
  const fixas: Record<string, string> = {
    "23505": "Já existe um registro com esses dados (código de barras, CNPJ, e-mail ou nota).",
    "42501": "Seu perfil não tem permissão para esta ação.",
    "23514": "Algum valor está fora do formato esperado.",
    "22P02": "Algum valor está fora do formato esperado.",
    "22023": "Revise os dados informados: quantidade, tipo ou motivo.",
    LM002: "Sua conta não tem licença ativa do Lunor Market. Adquira pelo Lunor Launcher ou fale com a Lunor.",
    LM003: "A organização precisa de ao menos um dono. Promova outra pessoa antes de sair.",
  };
  if (code && fixas[code]) return { erro: fixas[code] };
  // Mensagens de validação do domínio (lançadas por nós com texto em português).
  if (e instanceof Error && MENSAGENS_DOMINIO.some((r) => r.test(e.message))) return { erro: e.message };
  console.error("[acao] erro inesperado", code ?? "sem código");
  return { erro: "Não foi possível concluir. Tente novamente." };
}

// ------------------------------------------------------------------ sessão

export async function entrar(_: Estado, fd: FormData): Promise<Estado> {
  const email = texto(fd, "email")?.toLowerCase();
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { erro: "Informe um e-mail válido.", campos: { email: "E-mail inválido" } };

  if (supabaseConfigurado()) {
    const senha = texto(fd, "senha");
    if (!senha) return { erro: "Informe a senha.", campos: { senha: "Obrigatória" } };
    const sb = await supabaseServidor();
    const modo = texto(fd, "modo");
    if (modo === "cadastro" && senha.length < 8) return { erro: "A senha precisa ter ao menos 8 caracteres.", campos: { senha: "Mínimo de 8 caracteres" } };
    const { error } = modo === "cadastro"
      ? await sb.auth.signUp({ email, password: senha, options: { emailRedirectTo: `${await origem()}/auth/confirmar` } })
      : await sb.auth.signInWithPassword({ email, password: senha });
    if (error) return { erro: mensagemAuth(error, modo === "cadastro") };
    if (modo === "cadastro") return { ok: true, mensagem: "Conta criada. Confirme pelo link enviado ao seu e-mail." };
  } else if (loginLocalPermitido()) {
    // Desenvolvimento: identidade derivada do e-mail, sem senha. Desativado em produção.
    const h = createHash("sha256").update(`lunor-dev:${email}`).digest("hex");
    const id = `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
    (await cookies()).set(DEV_COOKIE, JSON.stringify({ id, email }), { ...cookieOpts, maxAge: 60 * 60 * 24 * 7 });
    // Banco local de desenvolvimento: licença de teste para poder criar a loja.
    await (await getDb()).transaction((tx) =>
      tx.query("insert into licencas (email, plano, observacao) values ($1, 'dev', 'login local') on conflict do nothing", [email]),
    );
  } else {
    return { erro: "Autenticação não configurada no servidor." };
  }
  redirect("/visao-geral");
}

/** Endereço público do site (para links enviados por e-mail). */
async function origem() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  return `${h.get("x-forwarded-proto") ?? "https"}://${host}`;
}

function mensagemAuth(error: { code?: string; status?: number }, cadastro: boolean) {
  if (error.code === "over_email_send_rate_limit" || error.status === 429) {
    return "Muitas tentativas de envio de e-mail. Aguarde alguns minutos e tente de novo.";
  }
  if (error.code === "email_not_confirmed") return "Confirme seu e-mail pelo link que enviamos antes de entrar.";
  if (error.code === "user_already_exists") return "Já existe uma conta com esse e-mail. Use Entrar ou recupere a senha.";
  if (error.code === "weak_password") return "Senha fraca. Use ao menos 8 caracteres, misturando letras e números.";
  return cadastro ? "Não foi possível criar a conta. Confira o e-mail e tente de novo." : "E-mail ou senha incorretos.";
}

export async function recuperarSenha(_: Estado, fd: FormData): Promise<Estado> {
  const email = texto(fd, "email")?.toLowerCase();
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { erro: "Informe um e-mail válido.", campos: { email: "E-mail inválido" } };
  if (!supabaseConfigurado()) return { erro: "Recuperação de senha disponível só no ambiente com login real." };
  const sb = await supabaseServidor();
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${await origem()}/auth/confirmar?proximo=/redefinir-senha` });
  if (error?.code === "over_email_send_rate_limit" || error?.status === 429) return { erro: mensagemAuth(error, false) };
  // Mesma resposta exista ou não a conta (não revela quais e-mails têm cadastro).
  return { ok: true, mensagem: "Se houver uma conta com esse e-mail, enviamos um link para criar uma nova senha." };
}

export async function redefinirSenha(_: Estado, fd: FormData): Promise<Estado> {
  const senha = texto(fd, "senha") ?? "";
  if (senha.length < 8) return { erro: "A senha precisa ter ao menos 8 caracteres.", campos: { senha: "Mínimo de 8 caracteres" } };
  if (senha !== texto(fd, "confirmacao")) return { erro: "As senhas não conferem.", campos: { confirmacao: "Diferente da senha" } };
  if (!supabaseConfigurado()) return { erro: "Disponível só no ambiente com login real." };
  const sb = await supabaseServidor();
  const { error } = await sb.auth.updateUser({ password: senha });
  if (error) return { erro: error.code === "same_password" ? "Use uma senha diferente da anterior." : "Link expirado. Peça um novo em Esqueci minha senha." };
  redirect("/visao-geral");
}

export async function sair() {
  if (supabaseConfigurado()) await (await supabaseServidor()).auth.signOut();
  const store = await cookies();
  store.delete(DEV_COOKIE);
  redirect("/login");
}

// -------------------------------------------------------------- onboarding

export async function criarEmpresa(_: Estado, fd: FormData): Promise<Estado> {
  let ids: { orgId: string; filialId: string };
  try {
    ids = await comoUsuario(async (tx) => {
      const orgId = await criarOrganizacao(tx, { nome: texto(fd, "nome") ?? "", cnpj: texto(fd, "cnpj")?.replace(/\D/g, "") });
      const filialId = await criarFilial(tx, {
        orgId, nome: texto(fd, "filial") ?? "Loja principal", uf: texto(fd, "uf")?.toUpperCase(),
      });
      return { orgId, filialId };
    });
  } catch (e) {
    return amigavel(e);
  }
  const store = await cookies();
  store.set(ORG_COOKIE, ids.orgId, { ...cookieOpts, maxAge: ANO });
  store.set(FILIAL_COOKIE, ids.filialId, { ...cookieOpts, maxAge: ANO });
  redirect("/visao-geral");
}

// ---------------------------------------------------- contexto e preferências

export async function trocarFilial(filialId: string) {
  const c = await contexto();
  if (!c.filiais.some((f) => f.id === filialId)) return; // só filiais que o RLS mostra
  (await cookies()).set(FILIAL_COOKIE, filialId, { ...cookieOpts, maxAge: ANO });
  revalidatePath("/", "layout");
}

export async function trocarOrganizacao(orgId: string) {
  const c = await contexto();
  if (!c.orgs.some((o) => o.id === orgId)) return;
  const store = await cookies();
  store.set(ORG_COOKIE, orgId, { ...cookieOpts, maxAge: ANO });
  store.delete(FILIAL_COOKIE);
  revalidatePath("/", "layout");
}

export async function salvarPreferencias(p: Partial<Preferencias>) {
  const store = await cookies();
  let atual: Preferencias;
  try {
    atual = normalizarPrefs(JSON.parse(store.get(PREFS_COOKIE)?.value ?? "{}"));
  } catch {
    atual = normalizarPrefs({});
  }
  const novo = normalizarPrefs({ ...atual, ...p });
  store.set(PREFS_COOKIE, JSON.stringify(novo), { sameSite: "lax", path: "/", maxAge: ANO });
  revalidatePath("/", "layout");
}

// ---------------------------------------------------------------- produtos

export async function novoProduto(_: Estado, fd: FormData): Promise<Estado> {
  const c = await contexto();
  try {
    const dep = texto(fd, "departamento") ?? "mercearia";
    await comoUsuario((tx) =>
      criarProduto(tx, {
        orgId: c.org.id,
        nome: texto(fd, "nome") ?? "",
        unidade: (texto(fd, "unidade") ?? "UN") as "UN",
        codigoBarras: texto(fd, "codigoBarras"),
        ncm: texto(fd, "ncm")?.replace(/\D/g, ""),
        cest: texto(fd, "cest")?.replace(/\D/g, ""),
        precoVenda: numero(fd, "precoVenda"),
        estoqueMinimo: numero(fd, "estoqueMinimo"),
        departamento: (dep in DEPARTAMENTOS ? dep : "mercearia") as Departamento,
        controlaValidade: fd.get("controlaValidade") === "on",
      }),
    );
  } catch (e) {
    return amigavel(e);
  }
  revalidatePath("/", "layout");
  return { ok: true, mensagem: "Produto cadastrado." };
}

export async function alterarPreco(_: Estado, fd: FormData): Promise<Estado> {
  const c = await contexto();
  if (!podeGerir(c)) return { erro: "Só dono ou gerente altera preços." };
  const id = texto(fd, "produtoId");
  const preco = numero(fd, "precoVenda");
  if (!id || preco === undefined || Number.isNaN(preco) || preco < 0) return { erro: "Informe um preço válido.", campos: { precoVenda: "Preço inválido" } };
  try {
    const r = await comoUsuario((tx) =>
      tx.query("update produtos set preco_venda = round($1::numeric, 2) where id = $2 and org_id = $3 returning id", [preco, id, c.org.id]),
    );
    if (!r.length) return { erro: "Produto não encontrado." };
  } catch (e) {
    return amigavel(e);
  }
  revalidatePath("/", "layout");
  return { ok: true, mensagem: "Preço atualizado." };
}

// ----------------------------------------------------------------- estoque

export async function entradaManual(_: Estado, fd: FormData): Promise<Estado> {
  const c = await contexto();
  if (!c.filial) return { erro: "Cadastre uma filial primeiro." };
  const filialId = c.filial.id;
  try {
    await comoUsuario((tx) =>
      registrarEntrada(tx, {
        orgId: c.org.id, filialId,
        produtoId: texto(fd, "produtoId") ?? "",
        quantidade: numero(fd, "quantidade") ?? 0,
        lote: texto(fd, "lote"),
        validade: texto(fd, "validade") ?? null,
        custoUnitario: numero(fd, "custoUnitario"),
        referencia: texto(fd, "referencia") ?? "entrada manual",
      }),
    );
  } catch (e) {
    return amigavel(e);
  }
  revalidatePath("/", "layout");
  return { ok: true, mensagem: "Entrada registrada." };
}

export async function registrarPerda(_: Estado, fd: FormData): Promise<Estado> {
  const c = await contexto();
  if (!c.filial) return { erro: "Cadastre uma filial primeiro." };
  const filialId = c.filial.id;
  try {
    await comoUsuario((tx) =>
      baixar(tx, {
        orgId: c.org.id, filialId,
        produtoId: texto(fd, "produtoId") ?? "",
        quantidade: numero(fd, "quantidade") ?? 0,
        tipo: "perda",
        motivo: texto(fd, "motivo"),
      }),
    );
  } catch (e) {
    return amigavel(e);
  }
  revalidatePath("/", "layout");
  return { ok: true, mensagem: "Perda registrada no livro de movimentações." };
}

// ----------------------------------------------------------------- compras

export async function importarNfe(_: Estado, fd: FormData): Promise<Estado> {
  const c = await contexto();
  if (!c.filial) return { erro: "Cadastre uma filial primeiro." };
  const filialId = c.filial.id;

  let xml = texto(fd, "xml");
  const arquivo = fd.get("arquivo");
  if (arquivo instanceof File && arquivo.size > 0) {
    if (arquivo.size > 5 * 1024 * 1024) return { erro: "Arquivo maior que 5 MB." };
    xml = await arquivo.text();
  }
  if (!xml) return { erro: "Selecione o arquivo XML da NF-e.", campos: { arquivo: "Obrigatório" } };

  const vinculos: Record<string, { produtoId: string; fator: number }> = {};
  for (const [k, v] of fd.entries()) {
    if (!k.startsWith("vinculo:") || typeof v !== "string" || !v) continue;
    const codigo = k.slice("vinculo:".length);
    const fator = Number(String(fd.get(`fator:${codigo}`) ?? "1").replace(",", "."));
    vinculos[codigo] = { produtoId: v, fator: Number.isFinite(fator) && fator > 0 ? fator : 1 };
  }

  try {
    const r = await comoUsuario((tx) => importarCompra(tx, { orgId: c.org.id, filialId, xml: xml!, vinculos }));
    revalidatePath("/", "layout");
    const aviso = r.semValidade.length ? ` ${r.semValidade.length} item(ns) sem validade informada na nota.` : "";
    return { ok: true, mensagem: `Nota importada: ${r.lotes} lote(s) lançados no estoque.${aviso}` };
  } catch (e) {
    if (e instanceof ItensSemCadastroError) {
      return { erro: "Vincule os itens abaixo a produtos cadastrados para concluir.", pendentes: e.itens, xml };
    }
    return { ...amigavel(e), xml };
  }
}

// ----------------------------------------------------------- configurações

export async function novaFilial(_: Estado, fd: FormData): Promise<Estado> {
  const c = await contexto();
  if (c.org.papel !== "dono") return { erro: "Só o dono cria filiais." };
  try {
    await comoUsuario((tx) =>
      criarFilial(tx, {
        orgId: c.org.id, nome: texto(fd, "nome") ?? "",
        cnpj: texto(fd, "cnpj")?.replace(/\D/g, ""), uf: texto(fd, "uf")?.toUpperCase(),
      }),
    );
  } catch (e) {
    return amigavel(e);
  }
  revalidatePath("/", "layout");
  return { ok: true, mensagem: "Filial criada." };
}

// ------------------------------------------------------------------- equipe

export async function convidarPessoa(_: Estado, fd: FormData): Promise<Estado> {
  const c = await contexto();
  if (c.org.papel !== "dono") return { erro: "Só o dono convida pessoas." };
  const filiais = fd.getAll("filiais").filter((v): v is string => typeof v === "string" && v !== "");
  try {
    await comoUsuario((tx) =>
      convidar(tx, {
        orgId: c.org.id, email: texto(fd, "email") ?? "",
        papel: (texto(fd, "papel") ?? "operador") as "operador", filiais,
      }),
    );
  } catch (e) {
    return amigavel(e);
  }
  revalidatePath("/configuracoes");
  return { ok: true, mensagem: "Convite registrado. A pessoa entra na organização ao acessar o Market com esse e-mail." };
}

export async function cancelarConvitePessoa(conviteId: string): Promise<Estado> {
  const c = await contexto();
  try {
    await comoUsuario((tx) => cancelarConvite(tx, c.org.id, conviteId));
  } catch (e) {
    return amigavel(e);
  }
  revalidatePath("/configuracoes");
  return { ok: true, mensagem: "Convite cancelado." };
}

export async function removerPessoa(userId: string): Promise<Estado> {
  const c = await contexto();
  if (c.org.papel !== "dono") return { erro: "Só o dono remove pessoas." };
  try {
    await comoUsuario((tx) => removerMembro(tx, c.org.id, userId));
  } catch (e) {
    return amigavel(e);
  }
  revalidatePath("/configuracoes");
  return { ok: true, mensagem: "Pessoa removida da organização." };
}

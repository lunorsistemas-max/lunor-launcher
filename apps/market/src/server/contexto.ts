import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { withUser } from "@/db/tenant";
import type { Tx } from "@/db/types";
import { getDb } from "./db";
import { exigirUsuario, type Usuario } from "./auth";

export type Papel = "dono" | "gerente" | "operador";
export type Filial = { id: string; nome: string; uf: string | null };
export type Organizacao = { id: string; nome: string; papel: Papel };

export type Contexto = {
  usuario: Usuario;
  orgs: Organizacao[];
  org: Organizacao;
  filiais: Filial[];
  filial: Filial | null;
};

export const ORG_COOKIE = "lm_org";
export const FILIAL_COOKIE = "lm_filial";

/** Executa consultas como o usuário logado (RLS ativo). */
export async function comoUsuario<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  const u = await exigirUsuario();
  return withUser(await getDb(), u.id, fn, u.email);
}

/** Organizações do usuário, sem exigir que exista alguma (usado no onboarding). */
export const minhasOrganizacoes = cache(async () =>
  comoUsuario(async (tx) => {
    // Convites pendentes para o e-mail do usuário viram participação agora.
    await tx.query("select app.aceitar_convites()");
    return tx.query<Organizacao>(
      `select o.id, o.nome, m.papel from organizacoes o
         join membros m on m.org_id = o.id and m.user_id = app.user_id()
        order by o.criado_em`,
    );
  }),
);

/** A conta tem licença para criar uma organização? */
export async function temLicenca(): Promise<boolean> {
  const [r] = await comoUsuario((tx) => tx.query<{ ok: boolean }>("select app.tem_licenca() as ok"));
  return Boolean(r?.ok);
}

/**
 * Usuário, organização e filial ativas. A escolha vem de cookies, mas é sempre
 * validada contra o que o RLS permite ver — um cookie adulterado não dá acesso.
 */
export const contexto = cache(async (): Promise<Contexto> => {
  const usuario = await exigirUsuario();
  const orgs = await minhasOrganizacoes();
  if (!orgs.length) redirect("/bem-vindo");

  const store = await cookies();
  const org = orgs.find((o) => o.id === store.get(ORG_COOKIE)?.value) ?? orgs[0];
  const filiais = await comoUsuario((tx) =>
    tx.query<Filial>("select id, nome, uf from filiais where org_id = $1 order by criado_em", [org.id]),
  );
  const filial = filiais.find((f) => f.id === store.get(FILIAL_COOKIE)?.value) ?? filiais[0] ?? null;
  return { usuario, orgs, org, filiais, filial };
});

export const podeGerir = (c: Contexto) => c.org.papel === "dono" || c.org.papel === "gerente";

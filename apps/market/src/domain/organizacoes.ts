import { z } from "zod";
import type { Tx } from "@/db/types";

const cnpj = z.string().regex(/^\d{14}$/, "CNPJ deve ter 14 dígitos");

const NovaOrganizacao = z.object({ nome: z.string().trim().min(1), cnpj: cnpj.optional() });

/** Cria a organização e torna o usuário atual o dono (atômico, no banco). */
export async function criarOrganizacao(tx: Tx, input: z.input<typeof NovaOrganizacao>): Promise<string> {
  const d = NovaOrganizacao.parse(input);
  const [r] = await tx.query<{ id: string }>("select app.criar_organizacao($1, $2) as id", [d.nome, d.cnpj ?? null]);
  return r.id;
}

const NovaFilial = z.object({
  orgId: z.uuid(),
  nome: z.string().trim().min(1),
  cnpj: cnpj.optional(),
  uf: z.string().regex(/^[A-Z]{2}$/, "UF inválida").optional(),
});

export async function criarFilial(tx: Tx, input: z.input<typeof NovaFilial>): Promise<string> {
  const d = NovaFilial.parse(input);
  const [r] = await tx.query<{ id: string }>(
    "insert into filiais (org_id, nome, cnpj, uf) values ($1, $2, $3, $4) returning id",
    [d.orgId, d.nome, d.cnpj ?? null, d.uf ?? null],
  );
  return r.id;
}

const NovoMembro = z.object({
  orgId: z.uuid(),
  userId: z.uuid(),
  papel: z.enum(["dono", "gerente", "operador"]),
  filiais: z.array(z.uuid()).default([]),
});

/** Adiciona um membro. Operadores precisam de ao menos uma filial. */
export async function adicionarMembro(tx: Tx, input: z.input<typeof NovoMembro>): Promise<void> {
  const d = NovoMembro.parse(input);
  if (d.papel === "operador" && d.filiais.length === 0) throw new Error("operador precisa de ao menos uma filial");
  await tx.query("insert into membros (org_id, user_id, papel) values ($1, $2, $3)", [d.orgId, d.userId, d.papel]);
  for (const filialId of d.filiais) {
    await tx.query("insert into membro_filiais (org_id, user_id, filial_id) values ($1, $2, $3)", [
      d.orgId, d.userId, filialId,
    ]);
  }
}

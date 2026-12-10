import { z } from "zod";
import type { Tx } from "@/db/types";

const Convite = z.object({
  orgId: z.uuid(),
  email: z.string().trim().toLowerCase().email("e-mail inválido"),
  papel: z.enum(["dono", "gerente", "operador"]),
  filiais: z.array(z.uuid()).default([]),
});

/**
 * Convida alguém pelo e-mail. A pessoa vira membro ao entrar no Market com
 * esse e-mail (app.aceitar_convites). Só o dono convida (RLS).
 */
export async function convidar(tx: Tx, input: z.input<typeof Convite>): Promise<string> {
  const d = Convite.parse(input);
  if (d.papel === "operador" && d.filiais.length === 0) throw new Error("operador precisa de ao menos uma filial");
  const [r] = await tx.query<{ id: string }>(
    `insert into convites (org_id, email, papel, filiais, criado_por)
     values ($1, $2, $3, $4::uuid[], app.user_id()) returning id`,
    [d.orgId, d.email, d.papel, `{${d.filiais.join(",")}}`],
  );
  return r.id;
}

export async function cancelarConvite(tx: Tx, orgId: string, conviteId: string) {
  const r = await tx.query("delete from convites where id = $1 and org_id = $2 returning id", [conviteId, orgId]);
  if (!r.length) throw new Error("convite não encontrado ou já aceito");
}

/** Remove um membro. O banco impede que a organização fique sem dono. */
export async function removerMembro(tx: Tx, orgId: string, userId: string) {
  const r = await tx.query("delete from membros where org_id = $1 and user_id = $2 returning user_id", [orgId, userId]);
  if (!r.length) throw new Error("membro não encontrado");
}

export async function convitesPendentes(tx: Tx, orgId: string) {
  return tx.query<{ id: string; email: string; papel: string; criado_em: string }>(
    `select id, email, papel, to_char(criado_em, 'YYYY-MM-DD') as criado_em
       from convites where org_id = $1 and aceito_em is null order by criado_em desc`,
    [orgId],
  );
}

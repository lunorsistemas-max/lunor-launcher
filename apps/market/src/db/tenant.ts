import type { Db, Tx } from "./types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Executa `fn` numa transação com o papel restrito `lunor_app` e o usuário
 * autenticado no contexto. A partir daqui, as políticas RLS isolam
 * organizações e filiais — inclusive se a camada de serviço errar um filtro.
 *
 * `userId` deve vir de uma sessão já verificada no servidor (nunca do cliente).
 */
export async function withUser<T>(db: Db, userId: string, fn: (tx: Tx) => Promise<T>, email?: string): Promise<T> {
  if (!UUID.test(userId)) throw new Error("userId inválido");
  return db.transaction(async (tx) => {
    await tx.query("set local role lunor_app");
    await tx.query("select set_config('app.user_id', $1, true), set_config('app.user_email', $2, true)", [
      userId,
      (email ?? "").toLowerCase(),
    ]);
    return fn(tx);
  });
}

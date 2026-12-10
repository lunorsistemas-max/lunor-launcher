import "server-only";
import postgres from "postgres";
import type { Db } from "./types";

/**
 * Conexão de produção (Supabase/Postgres). A URL vem de DATABASE_URL e nunca
 * é exposta ao navegador. O usuário da conexão precisa poder `SET ROLE lunor_app`.
 */
export function postgresDb(url = process.env.DATABASE_URL): Db {
  if (!url) throw new Error("DATABASE_URL não configurada");
  const sql = postgres(url, { prepare: false });
  return {
    async exec(text) {
      await sql.unsafe(text);
    },
    transaction(fn) {
      return sql.begin((t) =>
        fn({
          query: (text, params) =>
            t.unsafe(text, (params ?? []) as postgres.ParameterOrJSON<never>[]) as never,
        }),
      ) as never;
    },
  };
}

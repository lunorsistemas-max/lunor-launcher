import { PGlite } from "@electric-sql/pglite";
import type { Db } from "./types";

/** Banco Postgres em memória (WASM) — usado nos testes e no desenvolvimento offline. */
export function pgliteDb(pg = new PGlite()): Db & { pg: PGlite } {
  return {
    pg,
    async exec(sql) {
      await pg.exec(sql);
    },
    transaction(fn) {
      return pg.transaction((t) =>
        fn({
          async query(text, params) {
            // Sem parâmetros usa exec, que aceita vários comandos (migrações).
            if (!params?.length) {
              const res = await t.exec(text);
              return (res.at(-1)?.rows ?? []) as never[];
            }
            return (await t.query(text, params)).rows as never[];
          },
        }),
      );
    },
  };
}

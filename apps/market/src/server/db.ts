import "server-only";
import { mkdirSync } from "node:fs";
import path from "node:path";
import type { Db } from "@/db/types";
import { migrate } from "@/db/migrate";

declare global {
  var __lunorDb: Promise<Db> | undefined;
}

/**
 * Banco da aplicação.
 * - Com DATABASE_URL: Postgres/Supabase (produção).
 * - Sem DATABASE_URL e fora de produção: PGlite em disco (.data/pglite), para
 *   desenvolver sem depender de credenciais.
 */
export function getDb(): Promise<Db> {
  // Se a conexão falhar, não guarda a promessa rejeitada: a próxima requisição tenta de novo.
  globalThis.__lunorDb ??= criar().catch((e) => {
    globalThis.__lunorDb = undefined;
    throw e;
  });
  return globalThis.__lunorDb;
}

async function criar(): Promise<Db> {
  if (process.env.DATABASE_URL) {
    const { postgresDb } = await import("@/db/postgres");
    return postgresDb(process.env.DATABASE_URL);
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("DATABASE_URL é obrigatória em produção");
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { pgliteDb } = await import("@/db/pglite");
  const dir = path.join(process.cwd(), ".data", "pglite");
  mkdirSync(path.dirname(dir), { recursive: true });
  const db = pgliteDb(new PGlite(dir));
  await migrate(db);
  return db;
}

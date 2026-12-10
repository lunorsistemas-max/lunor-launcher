import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Db } from "./types";

const DIR = path.join(process.cwd(), "db", "migrations");

/** Aplica, em ordem, as migrações de db/migrations ainda não aplicadas. */
export async function migrate(db: Db): Promise<string[]> {
  await db.exec(
    "create table if not exists schema_migrations (nome text primary key, aplicada_em timestamptz not null default now())",
  );
  const arquivos = (await readdir(DIR)).filter((f) => f.endsWith(".sql")).sort();
  const aplicadas: string[] = [];
  for (const nome of arquivos) {
    const sql = await readFile(path.join(DIR, nome), "utf8");
    const novo = await db.transaction(async (tx) => {
      const ja = await tx.query("select 1 from schema_migrations where nome = $1", [nome]);
      if (ja.length) return false;
      await tx.query(sql);
      await tx.query("insert into schema_migrations (nome) values ($1)", [nome]);
      return true;
    });
    if (novo) aplicadas.push(nome);
  }
  return aplicadas;
}

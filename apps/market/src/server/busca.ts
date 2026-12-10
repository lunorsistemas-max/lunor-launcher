"use server";

import { contexto } from "./contexto";
import { buscar, type ResultadoBusca } from "./consultas";

/** Busca global (produtos, fornecedores, notas) — sempre filtrada pelo RLS do usuário. */
export async function buscarGlobal(termo: string): Promise<ResultadoBusca[]> {
  if (typeof termo !== "string" || termo.length > 80) return [];
  return buscar(await contexto(), termo);
}

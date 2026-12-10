import { contexto } from "@/server/contexto";
import { listarMovimentos } from "@/server/consultas";

const dataIso = /^\d{4}-\d{2}-\d{2}$/;

/** Exporta movimentações da filial ativa em CSV (separador ; para o Excel em pt-BR). */
export async function GET(req: Request) {
  const c = await contexto();
  if (!c.filial) return new Response("Sem filial", { status: 400 });
  const q = new URL(req.url).searchParams;
  const tipo = q.get("tipo");
  const de = q.get("de");
  const ate = q.get("ate");
  const movs = await listarMovimentos(c, {
    tipo: tipo && ["entrada", "saida", "perda", "ajuste"].includes(tipo) ? tipo : undefined,
    de: de && dataIso.test(de) ? de : undefined,
    ate: ate && dataIso.test(ate) ? ate : undefined,
    departamento: q.get("departamento") ?? undefined,
    limite: 10000,
  });

  // Evita injeção de fórmula no Excel (=, +, -, @ no início da célula).
  const cel = (v: unknown) => {
    let s = v === null || v === undefined ? "" : String(v);
    if (/^[=+\-@]/.test(s) && typeof v !== "number") s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const num = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 3, useGrouping: false });
  const linhas = [
    ["Data", "Tipo", "Produto", "Unidade", "Lote", "Quantidade", "Valor a custo", "Motivo", "Referência"].map(cel).join(";"),
    ...movs.map((m) => [cel(m.data), cel(m.tipo), cel(m.produto), cel(m.unidade), cel(m.lote), num(m.quantidade), num(m.valor), cel(m.motivo), cel(m.referencia)].join(";")),
  ];
  const nome = `movimentacoes-${c.filial.nome.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${new Date().toISOString().slice(0, 10)}.csv`;
  return new Response("﻿" + linhas.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nome}"`,
      "Cache-Control": "no-store",
    },
  });
}

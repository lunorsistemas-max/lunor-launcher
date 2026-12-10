/**
 * Quantidades de estoque com até 3 casas decimais (kg, L), tratadas como
 * inteiros de milésimos para não acumular erro de ponto flutuante.
 */
export function paraMilesimos(q: number | string): number {
  const n = typeof q === "string" ? Number(q) : q;
  if (!Number.isFinite(n)) throw new Error("quantidade inválida");
  const mil = Math.round(n * 1000);
  if (Math.abs(mil - n * 1000) > 1e-6) throw new Error("quantidade aceita no máximo 3 casas decimais");
  return mil;
}

export function deMilesimos(mil: number): string {
  const sinal = mil < 0 ? "-" : "";
  const abs = Math.abs(mil);
  return `${sinal}${Math.trunc(abs / 1000)}.${String(abs % 1000).padStart(3, "0")}`;
}

export function quantidadePositiva(q: number | string): number {
  const mil = paraMilesimos(q);
  if (mil <= 0) throw new Error("quantidade deve ser maior que zero");
  return mil;
}

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const num = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 });
const pct = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1, minimumFractionDigits: 1 });

export const moeda = (v: number | null | undefined) => (v === null || v === undefined ? "—" : brl.format(v));
export const numero = (v: number | null | undefined) => (v === null || v === undefined ? "—" : num.format(v));
export const percentual = (v: number | null | undefined) => (v === null || v === undefined ? "—" : `${pct.format(v)}%`);

/** AAAA-MM-DD → DD/MM/AAAA (sem passar por Date, evita erro de fuso). */
export function data(iso: string | null | undefined) {
  if (!iso) return "—";
  const [d, h] = iso.split(" ");
  const [a, m, dia] = d.split("-");
  return `${dia}/${m}/${a}${h ? ` ${h}` : ""}`;
}

export function mesCurto(aaaamm: string) {
  const nomes = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const [a, m] = aaaamm.split("-");
  return `${nomes[Number(m) - 1]}/${a.slice(2)}`;
}

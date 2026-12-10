import type { Metadata } from "next";
import { PaginaSetor, type ConfigSetor } from "../_setor";
import type { Busca } from "../_comum";

export const metadata: Metadata = { title: "Padaria" };

const cfg: ConfigSetor = {
  dep: "padaria",
  titulo: "Padaria",
  destaque: "do dia",
  descricao: "Pães e confeitaria: produção diária, validade de horas a poucos dias e sobra no fim do dia.",
  janela: 1,
  dica: "Sobras do dia lançadas como perda (“vencido”) mostram quanto produzir amanhã. A produção por receita entra quando a ficha técnica existir.",
  operacoes: [
    { nome: "Vencendo hoje e amanhã", descricao: "Validade do setor", href: "/estoque?aba=validade&departamento=padaria" },
    { nome: "Margem da padaria", descricao: "Custo × preço", href: "/precificacao?departamento=padaria" },
    { nome: "Perdas do setor", descricao: "Sobras e descartes", href: "/estoque?aba=movimentacoes&tipo=perda&departamento=padaria" },
  ],
};

export default async function Pagina({ searchParams }: { searchParams: Busca }) {
  return <PaginaSetor cfg={cfg} sp={await searchParams} />;
}

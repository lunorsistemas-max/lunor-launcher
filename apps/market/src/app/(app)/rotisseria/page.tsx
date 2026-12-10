import type { Metadata } from "next";
import { PaginaSetor, type ConfigSetor } from "../_setor";
import type { Busca } from "../_comum";

export const metadata: Metadata = { title: "Rotisseria" };

const cfg: ConfigSetor = {
  dep: "rotisseria",
  titulo: "Rotisseria",
  destaque: "pratos prontos",
  descricao: "Frango assado, marmitas e pratos prontos: validade de horas e descarte obrigatório.",
  janela: 1,
  dica: "Pratos prontos fora do prazo não podem ser reaproveitados. Lançar o descarte todo dia mostra a quantidade certa a produzir por turno.",
  operacoes: [
    { nome: "Vencendo hoje e amanhã", descricao: "Validade do setor", href: "/estoque?aba=validade&departamento=rotisseria" },
    { nome: "Margem dos pratos", descricao: "Custo × preço", href: "/precificacao?departamento=rotisseria" },
    { nome: "Descartes do setor", descricao: "Perdas registradas", href: "/estoque?aba=movimentacoes&tipo=perda&departamento=rotisseria" },
  ],
};

export default async function Pagina({ searchParams }: { searchParams: Busca }) {
  return <PaginaSetor cfg={cfg} sp={await searchParams} />;
}

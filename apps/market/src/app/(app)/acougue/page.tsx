import type { Metadata } from "next";
import { PaginaSetor, type ConfigSetor } from "../_setor";
import type { Busca } from "../_comum";

export const metadata: Metadata = { title: "Açougue" };

const cfg: ConfigSetor = {
  dep: "acougue",
  titulo: "Açougue",
  destaque: "carnes",
  descricao: "Carnes in natura e porcionadas: venda a granel, validade curta e quebra no porcionamento.",
  janela: 3,
  dica: "Registre aparas e quebras de porcionamento como perda com motivo “quebra”: é o que separa o rendimento real do esperado.",
  operacoes: [
    { nome: "Lotes vencendo em 3 dias", descricao: "Validade do setor", href: "/estoque?aba=validade&departamento=acougue" },
    { nome: "Margem das carnes", descricao: "Custo médio × preço por kg", href: "/precificacao?departamento=acougue" },
    { nome: "Movimentações do setor", descricao: "Entradas, saídas e perdas", href: "/estoque?aba=movimentacoes&departamento=acougue" },
  ],
};

export default async function Pagina({ searchParams }: { searchParams: Busca }) {
  return <PaginaSetor cfg={cfg} sp={await searchParams} />;
}

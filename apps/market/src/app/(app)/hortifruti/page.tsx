import type { Metadata } from "next";
import { PaginaSetor, type ConfigSetor } from "../_setor";
import type { Busca } from "../_comum";

export const metadata: Metadata = { title: "Hortifrúti" };

const cfg: ConfigSetor = {
  dep: "hortifruti",
  titulo: "Hortifrúti",
  destaque: "frescos",
  descricao: "Frutas, verduras e legumes: alto giro, muito a granel e a maior fonte de perda da loja.",
  janela: 3,
  dica: "Separe as perdas por “avaria” (manuseio) e “vencido” (giro baixo): cada uma pede uma ação diferente — exposição ou compra menor.",
  operacoes: [
    { nome: "Lotes vencendo em 3 dias", descricao: "Validade do setor", href: "/estoque?aba=validade&departamento=hortifruti" },
    { nome: "Sugestões de oferta", descricao: "Vender antes de perder", href: "/promocoes" },
    { nome: "Perdas do setor", descricao: "Avaria, vencido, quebra", href: "/estoque?aba=movimentacoes&tipo=perda&departamento=hortifruti" },
  ],
};

export default async function Pagina({ searchParams }: { searchParams: Busca }) {
  return <PaginaSetor cfg={cfg} sp={await searchParams} />;
}

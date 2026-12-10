import type { Metadata } from "next";
import Link from "next/link";
import { CabecalhoPagina, Card, CardTitulo, LinkBotao, Selo } from "@/components/ui/basicos";
import { FormLocal } from "@/components/estoque/forms";
import { contexto, podeGerir } from "@/server/contexto";
import { locais } from "@/server/consultas";
import { SemFilial } from "../../_comum";

export const metadata: Metadata = { title: "Locais de estoque" };

const TIPO: Record<string, string> = { loja: "Área de venda", deposito: "Depósito", camara_fria: "Câmara fria", outro: "Outro" };

export default async function Locais() {
  const c = await contexto();
  if (!c.filial) return (<><CabecalhoPagina titulo="Locais de estoque" /><SemFilial /></>);
  const lista = await locais(c);
  return (
    <>
      <CabecalhoPagina titulo="Locais de estoque" destaque={c.filial.nome}
        descricao="Onde a mercadoria fica: área de venda, depósito, câmara fria. Transferências entre locais ficam no livro."
        acoes={<LinkBotao href="/estoque">Voltar ao estoque</LinkBotao>} />
      {podeGerir(c) && (
        <Card className="mb-4">
          <CardTitulo titulo="Novo local" />
          <FormLocal />
        </Card>
      )}
      <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2 xl:grid-cols-3">
        {lista.map((l) => (
          <li key={l.id}>
            <Link href={`/estoque?aba=lotes&local=${l.id}`} className="vidro brilho block rounded-[18px] p-4 hover:bg-surface-3">
              <div className="flex items-start justify-between gap-2">
                <span className="font-semibold text-text">{l.nome}</span>
                <Selo tom={l.tipo === "loja" ? "marca" : "neutro"}>{TIPO[l.tipo] ?? l.tipo}</Selo>
              </div>
              <p className="mt-1 text-sm text-muted">{l.lotes} lote(s) com saldo</p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

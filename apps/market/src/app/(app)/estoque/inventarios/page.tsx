import type { Metadata } from "next";
import Link from "next/link";
import { ClipboardCheck } from "lucide-react";
import { CabecalhoPagina, EstadoVazio, LinkBotao, Selo } from "@/components/ui/basicos";
import { Modal } from "@/components/ui/modal";
import { FormAbrirInventario } from "@/components/estoque/forms";
import { ROTULO_STATUS } from "@/domain/inventario";
import { DEPARTAMENTOS } from "@/domain/produtos";
import { contexto, podeGerir } from "@/server/contexto";
import { categorias, inventarios } from "@/server/consultas";
import { data } from "@/lib/formato";
import { SemFilial } from "../../_comum";

export const metadata: Metadata = { title: "Inventários" };

const TOM = { contagem: "info", segunda_contagem: "info", revisao: "atencao", aprovado: "bom", cancelado: "neutro" } as const;

export default async function Inventarios() {
  const c = await contexto();
  if (!c.filial) return (<><CabecalhoPagina titulo="Inventários" /><SemFilial /></>);
  const [lista, cats] = await Promise.all([inventarios(c), categorias(c)]);
  const gerir = podeGerir(c);

  return (
    <>
      <CabecalhoPagina
        titulo="Inventários"
        destaque={c.filial.nome}
        descricao="Contagem geral ou rotativa, pelo celular. O estoque só muda quando um gerente aprova as diferenças."
        acoes={
          <>
            <LinkBotao href="/estoque">Voltar ao estoque</LinkBotao>
            {gerir && (
              <Modal gatilho="Abrir inventário" titulo="Abrir inventário" descricao={c.filial.nome} largura="max-w-xl">
                <FormAbrirInventario categorias={cats.filter((x) => !x.paiId).map((x) => ({ id: x.id, nome: x.nome }))} />
              </Modal>
            )}
          </>
        }
      />
      {lista.length === 0 ? (
        <EstadoVazio icone={ClipboardCheck} titulo="Nenhum inventário ainda"
          descricao={gerir ? "Comece por um rotativo de 30 itens: leva poucos minutos e já mostra onde o estoque está furado." : "Quando o gerente abrir um inventário, ele aparece aqui para você contar."} />
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2 xl:grid-cols-3">
          {lista.map((i) => (
            <li key={i.id}>
              <Link href={`/estoque/inventarios/${i.id}`} className="vidro brilho block rounded-[18px] p-4 transition-[background-color] hover:bg-surface-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-semibold text-text">Nº {i.numero} · {i.tipo === "geral" ? "Geral" : "Rotativo"}</span>
                  <Selo tom={TOM[i.status]}>{ROTULO_STATUS[i.status]}</Selo>
                </div>
                <p className="mt-1 text-sm text-muted">
                  {i.departamentos.length ? i.departamentos.map((d) => DEPARTAMENTOS[d as keyof typeof DEPARTAMENTOS] ?? d).join(", ") : "Todos os setores"}
                  {i.cega ? " · contagem cega" : ""}
                </p>
                <div className="mt-3 h-1.5 rounded-full bg-surface-3">
                  <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${i.itens ? (i.contados / i.itens) * 100 : 0}%` }} />
                </div>
                <p className="mt-1.5 text-xs text-subtle">{i.contados} de {i.itens} contados · aberto em {data(i.criadoEm)}{i.aprovadoEm ? ` · aprovado em ${data(i.aprovadoEm)}` : ""}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, Check, Circle, Store } from "lucide-react";
import { Card, CardTitulo, EstadoVazio, LinkBotao } from "@/components/ui/basicos";
import type { OpcaoProduto } from "@/components/formularios";
import type { Contexto } from "@/server/contexto";
import { listarProdutos } from "@/server/consultas";

export type Busca = Promise<Record<string, string | string[] | undefined>>;

export function p(sp: Record<string, string | string[] | undefined>, k: string) {
  const v = sp[k];
  return (Array.isArray(v) ? v[0] : v) || undefined;
}

export async function opcoesProdutos(c: Contexto): Promise<OpcaoProduto[]> {
  return (await listarProdutos(c, { apenasAtivos: true }, 5000)).map((x) => ({ id: x.id, nome: x.nome, unidade: x.unidade, saldo: x.saldo }));
}

export function SemFilial() {
  return (
    <EstadoVazio
      icone={Store}
      titulo="Nenhuma filial disponível"
      descricao="Seu usuário não tem acesso a nenhuma filial desta organização. Peça ao dono para liberar, ou crie uma em Configurações."
      acao={<LinkBotao href="/configuracoes?aba=filiais">Ir para filiais</LinkBotao>}
    />
  );
}

/** Lista de atalhos para operações do módulo (sempre links reais). */
export function Operacoes({ itens }: { itens: { nome: string; descricao: string; href: string }[] }) {
  return (
    <Card>
      <CardTitulo titulo="Operações" />
      <ul className="-mx-2 divide-y divide-border">
        {itens.map((i) => (
          <li key={i.href}>
            <Link href={i.href} className="group flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-surface-2">
              <span className="min-w-0 flex-1">
                <span className="block text-sm text-text">{i.nome}</span>
                <span className="block text-xs text-muted">{i.descricao}</span>
              </span>
              <ArrowRight aria-hidden className="size-4 text-subtle transition-transform group-hover:translate-x-0.5" />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Roteiro de um módulo em construção — honesto sobre o que existe e o que falta. */
export function Roteiro({ titulo = "O que este módulo vai fazer", itens }: { titulo?: string; itens: { texto: string; pronto?: boolean; nota?: string }[] }) {
  return (
    <Card>
      <CardTitulo titulo={titulo} />
      <ul className="space-y-2.5">
        {itens.map((i) => (
          <li key={i.texto} className="flex gap-2.5 text-sm">
            {i.pronto ? <Check aria-label="pronto" className="mt-0.5 size-4 shrink-0 text-success" /> : <Circle aria-label="pendente" className="mt-0.5 size-4 shrink-0 text-subtle" />}
            <span>
              <span className={i.pronto ? "text-text" : "text-muted"}>{i.texto}</span>
              {i.nota && <span className="block text-xs text-subtle">{i.nota}</span>}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function Grade2({ children }: { children: ReactNode }) {
  return <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">{children}</div>;
}

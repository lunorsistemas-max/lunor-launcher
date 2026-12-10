"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, useTransition, type ReactNode } from "react";
import {
  Building2, Check, ChevronDown, ChevronRight, ChevronsLeft, ChevronsRight, Keyboard, LogOut, Menu as MenuIcon,
  Search, Settings2, Store, X,
} from "lucide-react";
import { GRUPOS, MODULOS, moduloPorHref } from "@/lib/modulos";
import type { Preferencias } from "@/lib/preferencias";
import type { Notificacao } from "@/server/consultas";
import { sair, salvarPreferencias, trocarFilial, trocarOrganizacao } from "@/server/acoes";
import { cn } from "@/components/ui/basicos";
import { LogoMarket, SeloMarca } from "@/components/marca";
import { ItemMenu, Menu } from "@/components/ui/menu";
import { ToastProvider } from "@/components/ui/toast";
import { Paleta, AjudaAtalhos } from "./paleta";
import { CentralNotificacoes } from "./notificacoes";
import { DialogoPreferencias } from "./preferencias";

export type DadosShell = {
  email: string;
  papel: string;
  orgs: { id: string; nome: string }[];
  org: { id: string; nome: string };
  filiais: { id: string; nome: string; uf: string | null }[];
  filial: { id: string; nome: string; uf: string | null } | null;
};

const PAPEL = { dono: "Dono", gerente: "Gerente", operador: "Operador" } as Record<string, string>;

export function AppShell({
  dados, prefs, notificacoes, children,
}: { dados: DadosShell; prefs: Preferencias; notificacoes: Notificacao[]; children: ReactNode }) {
  const [recolhido, setRecolhido] = useState(prefs.menuRecolhido);
  const [gaveta, setGaveta] = useState(false);
  const [paleta, setPaleta] = useState(false);
  const [ajuda, setAjuda] = useState(false);
  const [preferencias, setPreferencias] = useState(false);
  const router = useRouter();
  const caminho = usePathname();

  const alternarMenu = useCallback(() => {
    setRecolhido((r) => {
      void salvarPreferencias({ menuRecolhido: !r });
      return !r;
    });
  }, []);

  // Fecha a gaveta móvel ao navegar.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- reação à mudança de rota
  useEffect(() => setGaveta(false), [caminho]);

  // Atalhos globais. Ignorados enquanto o usuário digita em um campo.
  useEffect(() => {
    let prefixoG = 0;
    const tecla = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaleta((p) => !p);
        return;
      }
      const alvo = e.target as HTMLElement;
      if (alvo.closest("input, textarea, select, [contenteditable=true]") || e.metaKey || e.ctrlKey || e.altKey) return;
      if (document.querySelector("dialog[open]")) return;
      if (e.key === "/") { e.preventDefault(); setPaleta(true); return; }
      if (e.key === "?") { e.preventDefault(); setAjuda(true); return; }
      if (e.key === "[") { e.preventDefault(); alternarMenu(); return; }
      if (e.key === "g") { prefixoG = Date.now(); return; }
      if (Date.now() - prefixoG < 1200) {
        const m = MODULOS.find((x) => x.atalho === e.key.toLowerCase());
        if (m) { e.preventDefault(); router.push(m.href); }
        prefixoG = 0;
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [router, alternarMenu]);

  return (
    <ToastProvider>
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-accent focus:px-3 focus:py-2 focus:text-accent-contrast">
        Pular para o conteúdo
      </a>
      <div className="flex min-h-screen lg:gap-3 lg:p-3">
        {/* Menu lateral (desktop): painel de vidro flutuante */}
        <aside
          aria-label="Menu principal"
          className={cn(
            "vidro-denso brilho sticky top-3 hidden h-[calc(100vh-1.5rem)] shrink-0 flex-col rounded-[24px] lg:flex",
            recolhido ? "w-[76px]" : "w-[260px]",
          )}
        >
          <Marca recolhido={recolhido} org={dados.org.nome} />
          <Navegacao recolhido={recolhido} />
          <button
            type="button"
            onClick={alternarMenu}
            aria-label={recolhido ? "Expandir menu" : "Recolher menu"}
            title="Recolher/expandir menu ( [ )"
            className={cn("m-2 flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-subtle hover:bg-surface-2 hover:text-text", recolhido && "justify-center")}
          >
            {recolhido ? <ChevronsRight className="size-4" /> : <><ChevronsLeft className="size-4" /> Recolher</>}
          </button>
        </aside>

        {/* Gaveta (celular/tablet) */}
        {gaveta && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
            <button aria-label="Fechar menu" className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setGaveta(false)} />
            <aside className="vidro-denso relative m-2 flex h-[calc(100%-1rem)] w-[min(20rem,85vw)] flex-col rounded-[24px]">
              <div className="flex items-center justify-between pr-2">
                <Marca recolhido={false} org={dados.org.nome} />
                <button aria-label="Fechar menu" onClick={() => setGaveta(false)} className="rounded-md p-2 text-subtle hover:text-text">
                  <X className="size-5" />
                </button>
              </div>
              <Navegacao recolhido={false} />
            </aside>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-40 px-2 pt-2 lg:top-3 lg:px-0 lg:pt-0">
            <div className="vidro-denso brilho flex h-14 items-center gap-2 rounded-[20px] px-3 sm:px-4">
              <button aria-label="Abrir menu" onClick={() => setGaveta(true)} className="-ml-1 rounded-md p-2 text-muted hover:text-text lg:hidden">
                <MenuIcon className="size-5" />
              </button>
              <SeletorLoja dados={dados} />
              <div className="flex-1" />
              <button
                type="button"
                onClick={() => setPaleta(true)}
                className="vidro-fino flex h-9 items-center gap-2 rounded-full px-3 text-sm text-subtle hover:text-text sm:w-72"
                aria-label="Busca global"
              >
                <Search className="size-4" />
                <span className="hidden flex-1 truncate whitespace-nowrap text-left sm:inline">Buscar produto, fornecedor, nota…</span>
                <kbd className="hidden rounded-md bg-surface-3 px-1.5 py-0.5 text-[11px] sm:inline">Ctrl K</kbd>
              </button>
              <CentralNotificacoes notificacoes={notificacoes} />
              <Menu
                rotulo="Conta e preferências"
                classeBotao="degrade-marca grid size-9 place-items-center rounded-full text-sm font-semibold text-white"
                botao={dados.email.slice(0, 1).toUpperCase()}
              >
                {(fechar) => (
                  <>
                    <div className="px-2.5 py-2">
                      <p className="truncate text-sm font-medium text-text">{dados.email}</p>
                      <p className="text-xs text-muted">{PAPEL[dados.papel] ?? dados.papel} · {dados.org.nome}</p>
                    </div>
                    <div className="my-1 h-px bg-border" />
                    <ItemMenu onClick={() => { fechar(); setPreferencias(true); }}><Settings2 className="size-4" /> Preferências de interface</ItemMenu>
                    <ItemMenu onClick={() => { fechar(); setAjuda(true); }}><Keyboard className="size-4" /> Atalhos de teclado</ItemMenu>
                    <ItemMenu onClick={() => { fechar(); router.push("/configuracoes"); }}><Building2 className="size-4" /> Organização e filiais</ItemMenu>
                    <div className="my-1 h-px bg-border" />
                    <ItemMenu perigo onClick={() => void sair()}><LogOut className="size-4" /> Sair</ItemMenu>
                  </>
                )}
              </Menu>
            </div>
            <div className="px-3 pt-2.5 sm:px-4"><Trilha /></div>
          </header>

          <main id="conteudo" tabIndex={-1} className="mx-auto w-full max-w-[1400px] flex-1 px-4 py-6 focus:outline-none sm:px-6 lg:px-3 lg:py-8">
            {children}
          </main>
        </div>
      </div>

      <Paleta aberta={paleta} aoFechar={() => setPaleta(false)} />
      <AjudaAtalhos aberta={ajuda} aoFechar={() => setAjuda(false)} />
      <DialogoPreferencias aberto={preferencias} aoFechar={() => setPreferencias(false)} prefs={prefs} />
    </ToastProvider>
  );
}

function Marca({ recolhido, org }: { recolhido: boolean; org: string }) {
  return (
    <Link href="/visao-geral" className={cn("flex h-[68px] shrink-0 items-center gap-3 px-4", recolhido && "justify-center px-0")} aria-label="Lunor Market — Visão geral">
      {recolhido ? (
        <SeloMarca tamanho={36} />
      ) : (
        <span className="min-w-0">
          <LogoMarket tamanho={13} className="text-text" />
          <span className="mt-1.5 block truncate text-xs text-subtle">{org}</span>
        </span>
      )}
    </Link>
  );
}

function Navegacao({ recolhido }: { recolhido: boolean }) {
  const caminho = usePathname();
  const params = useSearchParams();
  const atual = moduloPorHref(caminho);
  const [abertos, setAbertos] = useState<string[]>(atual?.sub ? [atual.id] : []);

  return (
    <nav aria-label="Módulos" className="flex-1 overflow-y-auto px-2 pb-4">
      {GRUPOS.map((g) => (
        <div key={g} className="mt-4 first:mt-2">
          {!recolhido && <p className="px-3 pb-1 text-xs text-subtle">{g}</p>}
          <ul className="space-y-0.5">
            {MODULOS.filter((m) => m.grupo === g).map((m) => {
              const ativo = atual?.id === m.id;
              const aberto = abertos.includes(m.id) && !recolhido;
              const Icone = m.icone;
              return (
                <li key={m.id}>
                  <div className="flex items-center">
                    <Link
                      href={m.href}
                      aria-current={ativo ? "page" : undefined}
                      title={recolhido ? m.nome : undefined}
                      className={cn(
                        "flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2 py-1.5 text-sm transition-colors",
                        ativo ? "bg-surface-3 text-text shadow-[inset_0_1px_0_var(--vidro-brilho)]" : "text-muted hover:bg-surface-2 hover:text-text",
                        recolhido && "justify-center px-0",
                      )}
                    >
                      {/* Item ativo ganha a placa chanfrada da marca. */}
                      <span className={cn("grid size-7 shrink-0 place-items-center", ativo && "chanfro degrade-marca text-white")}>
                        <Icone aria-hidden className="size-[17px]" />
                      </span>
                      {!recolhido && <span className="truncate">{m.nome}</span>}
                      {!recolhido && m.situacao === "planejado" && (
                        <span className="ml-auto size-1.5 shrink-0 rounded-full bg-subtle" title="Em construção" aria-label="em construção" />
                      )}
                    </Link>
                    {m.sub && !recolhido && (
                      <button
                        type="button"
                        aria-label={`${aberto ? "Recolher" : "Expandir"} ${m.nome}`}
                        aria-expanded={aberto}
                        onClick={() => setAbertos((a) => (a.includes(m.id) ? a.filter((x) => x !== m.id) : [...a, m.id]))}
                        className="rounded-lg p-1.5 text-subtle hover:bg-surface-2 hover:text-text"
                      >
                        {aberto ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                      </button>
                    )}
                  </div>
                  {aberto && m.sub && (
                    <ul className="mb-1 ml-[22px] mt-0.5 space-y-0.5 border-l border-border-strong pl-3">
                      {m.sub.map((s) => {
                        const subAtivo = ativo && hrefCombina(s.href, caminho, params);
                        return (
                          <li key={s.href}>
                            <Link
                              href={s.href}
                              aria-current={subAtivo ? "page" : undefined}
                              className={cn("block rounded-md px-2.5 py-1.5 text-[13px]", subAtivo ? "text-accent" : "text-muted hover:text-text")}
                            >
                              {s.nome}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function hrefCombina(href: string, caminho: string, params: URLSearchParams) {
  const [p, q] = href.split("?");
  if (p !== caminho) return false;
  const esperado = new URLSearchParams(q ?? "");
  const chaves = ["aba", "situacao"];
  return chaves.every((k) => (esperado.get(k) ?? "") === (params.get(k) ?? ""));
}

function Trilha() {
  const caminho = usePathname();
  const params = useSearchParams();
  const m = moduloPorHref(caminho);
  const sub = m?.sub?.find((s) => (s.href.includes("?") || s.href !== m.href) && hrefCombina(s.href, caminho, params));
  const itens = [{ nome: "Início", href: "/visao-geral" }, ...(m && m.id !== "visao-geral" ? [{ nome: m.nome, href: m.href }] : []), ...(sub ? [{ nome: sub.nome, href: sub.href }] : [])];
  return (
    <nav aria-label="Trilha de navegação">
      <ol className="flex items-center gap-1.5 text-xs text-subtle">
        {itens.map((i, idx) => (
          <li key={i.href + idx} className="flex items-center gap-1.5">
            {idx > 0 && <ChevronRight aria-hidden className="size-3" />}
            {idx === itens.length - 1 ? (
              <span aria-current="page" className="text-muted">{i.nome}</span>
            ) : (
              <Link href={i.href} className="hover:text-text">{i.nome}</Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

function SeletorLoja({ dados }: { dados: DadosShell }) {
  const [pendente, iniciar] = useTransition();
  const filial = dados.filial;
  const variasFiliais = dados.filiais.length > 1 || dados.orgs.length > 1;
  const rotulo = (
    <span className="flex min-w-0 items-center gap-2">
      <Store aria-hidden className="size-4 shrink-0 text-accent" />
      <span className="min-w-0 text-left leading-tight">
        <span className="block truncate text-sm font-medium text-text">{filial?.nome ?? "Sem filial"}</span>
        <span className="hidden truncate text-xs text-subtle sm:block">{dados.org.nome}{filial?.uf ? ` · ${filial.uf}` : ""}</span>
      </span>
      {variasFiliais && <ChevronDown aria-hidden className="size-4 shrink-0 text-subtle" />}
    </span>
  );

  if (!variasFiliais) {
    return <div className="flex min-w-0 items-center rounded-lg px-2 py-1" aria-label="Loja ativa">{rotulo}</div>;
  }
  return (
    <Menu
      rotulo="Trocar loja ativa"
      alinhar="esquerda"
      largura="w-72"
      classeBotao={cn("flex min-w-0 max-w-[55vw] items-center rounded-lg px-2 py-1 hover:bg-surface-2 sm:max-w-xs", pendente && "opacity-60")}
      botao={rotulo}
    >
      {(fechar) => (
        <>
          <p className="px-2.5 pb-1 pt-1.5 text-xs text-subtle">Filiais de {dados.org.nome}</p>
          {dados.filiais.map((f) => (
            <ItemMenu key={f.id} ativo={f.id === filial?.id} onClick={() => { fechar(); iniciar(() => trocarFilial(f.id)); }}>
              <Store className="size-4" />
              <span className="flex-1 truncate">{f.nome}</span>
              {f.uf && <span className="text-xs text-subtle">{f.uf}</span>}
              {f.id === filial?.id && <Check className="size-4" />}
            </ItemMenu>
          ))}
          {dados.orgs.length > 1 && (
            <>
              <div className="my-1 h-px bg-border" />
              <p className="px-2.5 pb-1 pt-1.5 text-xs text-subtle">Organizações</p>
              {dados.orgs.map((o) => (
                <ItemMenu key={o.id} ativo={o.id === dados.org.id} onClick={() => { fechar(); iniciar(() => trocarOrganizacao(o.id)); }}>
                  <Building2 className="size-4" /> <span className="flex-1 truncate">{o.nome}</span>
                  {o.id === dados.org.id && <Check className="size-4" />}
                </ItemMenu>
              ))}
            </>
          )}
        </>
      )}
    </Menu>
  );
}

import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { AlertTriangle, Inbox, type LucideIcon } from "lucide-react";
import { ROTULO_SITUACAO, type Situacao } from "@/lib/modulos";

export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

// ----------------------------------------------------------------- botões

type Variante = "primario" | "secundario" | "fantasma" | "perigo";
const VAR: Record<Variante, string> = {
  primario: "degrade-marca text-white font-medium hover:brightness-110",
  secundario: "vidro-fino text-text hover:bg-surface-3",
  fantasma: "text-muted hover:text-text hover:bg-surface-2",
  perigo: "bg-danger text-white font-medium shadow-[inset_0_1px_0_rgb(255_255_255/.3)] hover:brightness-110",
};
export const botao = (v: Variante = "secundario", extra?: string) =>
  cn(
    "inline-flex h-9 items-center justify-center gap-2 rounded-full px-4 text-sm transition-[filter,background-color,color] active:scale-[.98]",
    "disabled:pointer-events-none disabled:opacity-50 whitespace-nowrap",
    VAR[v],
    extra,
  );

export function LinkBotao({ variante = "secundario", className, ...p }: ComponentProps<typeof Link> & { variante?: Variante }) {
  return <Link {...p} className={botao(variante, className)} />;
}

// ------------------------------------------------------------------ cards

export function Card({ className, children, ...p }: ComponentProps<"section">) {
  return (
    <section
      {...p}
      className={cn("vidro brilho rounded-[18px]", className)}
      style={{ padding: "var(--card-p)", ...p.style }}
    >
      {children}
    </section>
  );
}

export function CardTitulo({ titulo, descricao, acao }: { titulo: string; descricao?: string; acao?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold text-text">{titulo}</h2>
        {descricao && <p className="mt-0.5 text-sm text-muted">{descricao}</p>}
      </div>
      {acao}
    </div>
  );
}

// ------------------------------------------------------------- indicadores

export function Indicador({
  rotulo, valor, detalhe, tom = "neutro", icone: Icone, href,
}: {
  rotulo: string; valor: ReactNode; detalhe?: ReactNode;
  tom?: "neutro" | "bom" | "atencao" | "critico"; icone?: LucideIcon; href?: string;
}) {
  const cor = { neutro: "text-text", bom: "text-success", atencao: "text-warning", critico: "text-danger" }[tom];
  const corpo = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm text-muted">{rotulo}</span>
        {Icone && (
          <span className="chanfro grid size-7 shrink-0 place-items-center bg-surface-3">
            <Icone aria-hidden className="size-3.5 text-accent" />
          </span>
        )}
      </div>
      <div className={cn("mt-1.5 text-[26px] font-semibold leading-tight tracking-[-0.02em] tabular-nums", cor)}>{valor}</div>
      {detalhe && <div className="mt-1 text-xs text-subtle">{detalhe}</div>}
    </>
  );
  const base = "vidro brilho block rounded-[18px] p-4";
  return href ? (
    <Link href={href} className={cn(base, "transition-[background-color] hover:bg-surface-3")}>{corpo}</Link>
  ) : (
    <div className={base}>{corpo}</div>
  );
}

export function GradeIndicadores({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>;
}

// ----------------------------------------------------------------- selos

type Tom = "neutro" | "bom" | "atencao" | "critico" | "info" | "marca";
const TOM: Record<Tom, string> = {
  neutro: "bg-surface-3 text-muted",
  bom: "bg-success/15 text-success",
  atencao: "bg-warning/15 text-warning",
  critico: "bg-danger/15 text-danger",
  info: "bg-info/15 text-info",
  marca: "bg-accent/15 text-accent",
};
export function Selo({ tom = "neutro", children, className }: { tom?: Tom; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", TOM[tom], className)}>
      {children}
    </span>
  );
}

export function SeloSituacao({ situacao }: { situacao: Situacao }) {
  const tom = situacao === "ativo" ? "bom" : situacao === "parcial" ? "atencao" : "neutro";
  return <Selo tom={tom}>{ROTULO_SITUACAO[situacao]}</Selo>;
}

// --------------------------------------------------------- cabeçalho de página

export function CabecalhoPagina({
  titulo, destaque, descricao, acoes, situacao,
}: { titulo: string; destaque?: string; descricao?: string; acoes?: ReactNode; situacao?: Situacao }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-[26px] font-semibold tracking-[-0.025em] text-text sm:text-[32px]">
            {titulo}
            {destaque && <span className="ml-2 font-serif text-[1.1em] font-normal italic text-accent">{destaque}</span>}
          </h1>
          {situacao && situacao !== "ativo" && <SeloSituacao situacao={situacao} />}
        </div>
        {descricao && <p className="mt-1 max-w-2xl text-sm text-muted">{descricao}</p>}
      </div>
      {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
    </header>
  );
}

// ---------------------------------------------------------------- estados

export function EstadoVazio({
  titulo, descricao, acao, icone: Icone = Inbox,
}: { titulo: string; descricao?: string; acao?: ReactNode; icone?: LucideIcon }) {
  return (
    <div className="vidro flex flex-col items-center justify-center rounded-[18px] px-6 py-12 text-center">
      <span className="chanfro mb-3 grid size-12 place-items-center bg-surface-3">
        <Icone aria-hidden className="size-5 text-accent" />
      </span>
      <p className="font-medium text-text">{titulo}</p>
      {descricao && <p className="mt-1 max-w-md text-sm text-muted">{descricao}</p>}
      {acao && <div className="mt-4">{acao}</div>}
    </div>
  );
}

export function EstadoErro({ titulo = "Algo deu errado", descricao, acao }: { titulo?: string; descricao?: string; acao?: ReactNode }) {
  return (
    <div role="alert" className="vidro flex items-start gap-3 rounded-[18px] !border-danger/40 p-4">
      <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0 text-danger" />
      <div className="min-w-0">
        <p className="font-medium text-text">{titulo}</p>
        {descricao && <p className="mt-0.5 text-sm text-muted">{descricao}</p>}
        {acao && <div className="mt-3">{acao}</div>}
      </div>
    </div>
  );
}

export function Aviso({ tom = "info", children }: { tom?: "info" | "atencao"; children: ReactNode }) {
  return (
    <div className={cn("rounded-2xl border px-4 py-3 text-sm backdrop-blur-md",
      tom === "info" ? "border-info/25 bg-info/10 text-text" : "border-warning/35 bg-warning/10 text-text")}>
      {children}
    </div>
  );
}

// ------------------------------------------------------------------- abas

export function Abas({ abas, ativa }: { abas: { id: string; nome: string; href: string; contador?: number }[]; ativa: string }) {
  return (
    <nav aria-label="Seções" className="vidro-fino mb-5 inline-flex max-w-full gap-1 overflow-x-auto rounded-full p-1">
      {abas.map((a) => (
        <Link
          key={a.id}
          href={a.href}
          aria-current={a.id === ativa ? "page" : undefined}
          className={cn(
            "flex shrink-0 items-center gap-2 rounded-full px-3.5 py-1.5 text-sm transition-colors",
            a.id === ativa ? "bg-surface-3 text-text shadow-[inset_0_1px_0_var(--vidro-brilho)]" : "text-muted hover:text-text",
          )}
        >
          {a.nome}
          {a.contador !== undefined && <span className="rounded bg-surface-3 px-1.5 text-xs tabular-nums text-muted">{a.contador}</span>}
        </Link>
      ))}
    </nav>
  );
}

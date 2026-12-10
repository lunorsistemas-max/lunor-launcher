"use client";

import { useActionState, useEffect, useId, useRef, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import type { Estado } from "@/server/acoes";
import { botao, cn } from "./basicos";
import { useFecharModal } from "./modal";
import { useToast } from "./toast";

const campoBase =
  "h-10 w-full rounded-xl border border-border-strong bg-[var(--campo-input)] px-3 text-sm text-text placeholder:text-subtle " +
  "focus:border-accent focus:outline-none aria-[invalid=true]:border-danger";

export function Campo({
  rotulo, nome, erro, ajuda, children, className,
}: { rotulo: string; nome: string; erro?: string; ajuda?: string; children: (id: string, props: { "aria-invalid"?: boolean; "aria-describedby"?: string }) => ReactNode; className?: string }) {
  const id = useId();
  const desc = erro ? `${id}-erro` : ajuda ? `${id}-ajuda` : undefined;
  return (
    <div className={cn("space-y-1.5", className)} data-campo={nome}>
      <label htmlFor={id} className="block text-sm font-medium text-text">{rotulo}</label>
      {children(id, { "aria-invalid": erro ? true : undefined, "aria-describedby": desc })}
      {erro ? (
        <p id={`${id}-erro`} className="text-xs text-danger">{erro}</p>
      ) : ajuda ? (
        <p id={`${id}-ajuda`} className="text-xs text-subtle">{ajuda}</p>
      ) : null}
    </div>
  );
}

export function Entrada({ rotulo, erro, ajuda, className, ...p }: ComponentProps<"input"> & { rotulo: string; name: string; erro?: string; ajuda?: string }) {
  return (
    <Campo rotulo={rotulo} nome={p.name} erro={erro} ajuda={ajuda} className={className}>
      {(id, a) => <input id={id} {...a} {...p} className={campoBase} />}
    </Campo>
  );
}

export function Selecao({
  rotulo, erro, ajuda, opcoes, className, ...p
}: ComponentProps<"select"> & { rotulo: string; name: string; erro?: string; ajuda?: string; opcoes: { valor: string; nome: string }[] }) {
  return (
    <Campo rotulo={rotulo} nome={p.name} erro={erro} ajuda={ajuda} className={className}>
      {(id, a) => (
        <select id={id} {...a} {...p} className={campoBase}>
          {opcoes.map((o) => <option key={o.valor} value={o.valor}>{o.nome}</option>)}
        </select>
      )}
    </Campo>
  );
}

export function Marcador({ rotulo, ...p }: ComponentProps<"input"> & { rotulo: string }) {
  return (
    <label className="flex items-center gap-2 text-sm text-text">
      <input type="checkbox" {...p} className="size-4 accent-[var(--accent-strong)]" />
      {rotulo}
    </label>
  );
}

export function Enviar({ children, variante = "primario", className }: { children: ReactNode; variante?: "primario" | "perigo" | "secundario"; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={botao(variante, className)}>
      {pending && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

/**
 * Formulário ligado a uma Server Action. Mostra erro geral e por campo,
 * avisa sucesso com toast, limpa os campos e fecha o modal (quando houver).
 */
export function FormAcao({
  acao, children, className, aoConcluir, manterAberto,
}: {
  acao: (s: Estado, fd: FormData) => Promise<Estado>;
  children: (estado: Estado) => ReactNode;
  className?: string;
  aoConcluir?: (e: Estado) => void;
  manterAberto?: boolean;
}) {
  const avisar = useToast();
  // O aviso sai junto com a resposta: se o formulário sumir da tela (ex.: a linha
  // deixou de bater com o filtro), a confirmação continua aparecendo.
  const [estado, executar] = useActionState(async (s: Estado, fd: FormData) => {
    const r = await acao(s, fd);
    if (r.ok) avisar("ok", r.mensagem ?? "Salvo.");
    return r;
  }, {});
  const form = useRef<HTMLFormElement>(null);
  const fechar = useFecharModal();
  const ultimo = useRef<Estado | null>(null);

  useEffect(() => {
    if (estado === ultimo.current) return;
    ultimo.current = estado;
    if (estado.ok) {
      form.current?.reset();
      aoConcluir?.(estado);
      if (!manterAberto) fechar();
    }
  }, [estado, fechar, aoConcluir, manterAberto]);

  return (
    <form ref={form} action={executar} className={cn("space-y-4", className)} noValidate>
      {estado.erro && (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-text">{estado.erro}</p>
      )}
      {children(estado)}
    </form>
  );
}

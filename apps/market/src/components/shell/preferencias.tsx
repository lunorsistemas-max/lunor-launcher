"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import type { Preferencias } from "@/lib/preferencias";
import { salvarPreferencias } from "@/server/acoes";
import { cn } from "@/components/ui/basicos";
import { useToast } from "@/components/ui/toast";

/** Aplica tema e densidade no <html> sem recarregar a página. */
function aplicarNoDocumento(p: Preferencias) {
  const html = document.documentElement;
  html.setAttribute("data-theme", p.tema);
  html.setAttribute("data-density", p.densidade);
}

export function FormPreferencias({ prefs, aoSalvar }: { prefs: Preferencias; aoSalvar?: () => void }) {
  const [p, setP] = useState(prefs);
  const [pendente, iniciar] = useTransition();
  const avisar = useToast();

  const aplicar = (novo: Preferencias) => {
    setP(novo);
    // Aplica na hora; o cookie garante o mesmo visual no próximo carregamento.
    aplicarNoDocumento(novo);
    iniciar(async () => {
      await salvarPreferencias(novo);
      avisar("ok", "Preferências salvas.");
      aoSalvar?.();
    });
  };

  const opcao = (ativo: boolean) =>
    cn("flex flex-1 flex-col items-center gap-1.5 rounded-lg border px-3 py-3 text-sm transition-colors",
      ativo ? "border-accent bg-accent/10 text-text" : "border-border text-muted hover:border-border-strong hover:text-text");

  return (
    <div className={cn("space-y-5", pendente && "opacity-80")}>
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-text">Tema</legend>
        <div className="flex gap-2">
          {([["escuro", "Escuro", Moon], ["claro", "Claro", Sun], ["sistema", "Sistema", Monitor]] as const).map(([v, nome, I]) => (
            <button key={v} type="button" aria-pressed={p.tema === v} onClick={() => aplicar({ ...p, tema: v })} className={opcao(p.tema === v)}>
              <I className="size-4" /> {nome}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-text">Densidade das tabelas</legend>
        <div className="flex gap-2">
          {([["confortavel", "Confortável"], ["compacta", "Compacta"]] as const).map(([v, nome]) => (
            <button key={v} type="button" aria-pressed={p.densidade === v} onClick={() => aplicar({ ...p, densidade: v })} className={opcao(p.densidade === v)}>
              {nome}
            </button>
          ))}
        </div>
      </fieldset>
      <label className="flex items-center justify-between gap-3 text-sm text-text">
        Iniciar com o menu lateral recolhido
        <input type="checkbox" checked={p.menuRecolhido} onChange={(e) => aplicar({ ...p, menuRecolhido: e.target.checked })} className="size-4 accent-[var(--accent-strong)]" />
      </label>
    </div>
  );
}

export function DialogoPreferencias({ aberto, aoFechar, prefs }: { aberto: boolean; aoFechar: () => void; prefs: Preferencias }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberto && !d.open) d.showModal();
    if (!aberto && d.open) d.close();
  }, [aberto]);
  return (
    <dialog ref={ref} onClose={aoFechar} aria-labelledby="prefs-titulo" className="m-auto w-[calc(100%-2rem)] max-w-md vidro-denso rounded-[24px] p-5 text-text">
      <h2 id="prefs-titulo" className="mb-4 font-semibold">Preferências de interface</h2>
      {aberto && <FormPreferencias prefs={prefs} />}
      <button onClick={() => ref.current?.close()} className="mt-5 w-full rounded-lg bg-surface-2 py-2 text-sm hover:bg-surface-3">Fechar</button>
    </dialog>
  );
}

"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "./basicos";

/**
 * Menu suspenso (dropdown) com teclado: Enter/Espaço abre, ↑↓ navega, Esc fecha
 * e devolve o foco ao botão; clique fora fecha.
 */
export function Menu({
  botao, rotulo, children, alinhar = "direita", largura = "w-64", classeBotao,
}: { botao: ReactNode; rotulo: string; children: (fechar: () => void) => ReactNode; alinhar?: "direita" | "esquerda"; largura?: string; classeBotao?: string }) {
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const gatilho = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => !raiz.current?.contains(e.target as Node) && setAberto(false);
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAberto(false);
        gatilho.current?.focus();
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const itens = [...(raiz.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
        if (!itens.length) return;
        e.preventDefault();
        const i = itens.indexOf(document.activeElement as HTMLElement);
        const prox = e.key === "ArrowDown" ? (i + 1) % itens.length : (i - 1 + itens.length) % itens.length;
        itens[prox].focus();
      }
    };
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", tecla);
    };
  }, [aberto]);

  return (
    <div ref={raiz} className="relative">
      <button
        ref={gatilho}
        type="button"
        aria-label={rotulo}
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-controls={id}
        onClick={() => setAberto((a) => !a)}
        className={classeBotao}
      >
        {botao}
      </button>
      {aberto && (
        <div
          id={id}
          role="menu"
          className={cn(
            "absolute top-full z-50 mt-2 max-h-[70vh] overflow-y-auto vidro-denso rounded-2xl p-1.5",
            alinhar === "direita" ? "right-0" : "left-0",
            largura,
          )}
        >
          {children(() => setAberto(false))}
        </div>
      )}
    </div>
  );
}

export function ItemMenu({ children, onClick, ativo, perigo }: { children: ReactNode; onClick?: () => void; ativo?: boolean; perigo?: boolean }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-surface-3 focus:bg-surface-3 focus:outline-none",
        ativo ? "text-accent" : perigo ? "text-danger" : "text-text",
      )}
    >
      {children}
    </button>
  );
}

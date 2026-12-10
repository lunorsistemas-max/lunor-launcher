"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { CheckCircle2, X, XCircle } from "lucide-react";
import { cn } from "./basicos";

type Toast = { id: number; tom: "ok" | "erro"; texto: string };
const Ctx = createContext<(tom: Toast["tom"], texto: string) => void>(() => {});

export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [lista, setLista] = useState<Toast[]>([]);
  const avisar = useCallback((tom: Toast["tom"], texto: string) => {
    const id = Date.now() + Math.random();
    setLista((l) => [...l.slice(-3), { id, tom, texto }]);
    setTimeout(() => setLista((l) => l.filter((t) => t.id !== id)), 5000);
  }, []);

  return (
    <Ctx value={avisar}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-20 z-[60] flex flex-col items-end gap-2 sm:bottom-6 sm:left-auto sm:right-6">
        {lista.map((t) => (
          <div
            key={t.id}
            role="status"
            className={cn(
              "pointer-events-auto flex w-full max-w-sm items-start gap-2.5 vidro-denso rounded-2xl p-3 text-sm",
              t.tom === "ok" ? "border-success/40" : "border-danger/50",
            )}
          >
            {t.tom === "ok" ? <CheckCircle2 className="mt-px size-4 shrink-0 text-success" /> : <XCircle className="mt-px size-4 shrink-0 text-danger" />}
            <span className="flex-1 text-text">{t.texto}</span>
            <button aria-label="Fechar aviso" onClick={() => setLista((l) => l.filter((x) => x.id !== t.id))} className="text-subtle hover:text-text">
              <X className="size-4" />
            </button>
          </div>
        ))}
      </div>
    </Ctx>
  );
}

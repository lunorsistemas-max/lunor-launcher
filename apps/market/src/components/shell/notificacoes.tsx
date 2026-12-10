"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bell, CheckCheck } from "lucide-react";
import type { Notificacao } from "@/server/consultas";
import { Menu } from "@/components/ui/menu";
import { cn } from "@/components/ui/basicos";

const CHAVE = "lm_notificacoes_lidas";

/**
 * Central de notificações. O conteúdo vem do servidor (estado atual dos dados);
 * o "lido" é preferência de quem está vendo, guardada neste navegador.
 */
export function CentralNotificacoes({ notificacoes }: { notificacoes: Notificacao[] }) {
  const [lidas, setLidas] = useState<string[]>([]);

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- leitura única do armazenamento local
      setLidas(JSON.parse(localStorage.getItem(CHAVE) ?? "[]"));
    } catch {
      /* armazenamento indisponível: tudo aparece como não lido */
    }
  }, []);

  const marcar = (ids: string[]) => {
    const novo = [...new Set([...lidas, ...ids])].slice(-200);
    setLidas(novo);
    try {
      localStorage.setItem(CHAVE, JSON.stringify(novo));
    } catch {
      /* ignora */
    }
  };

  const naoLidas = notificacoes.filter((n) => !lidas.includes(n.id)).length;

  return (
    <Menu
      rotulo={`Notificações${naoLidas ? `, ${naoLidas} não lidas` : ""}`}
      largura="w-[min(22rem,calc(100vw-2rem))]"
      classeBotao="relative grid size-9 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-text"
      botao={
        <>
          <Bell className="size-[18px]" />
          {naoLidas > 0 && (
            <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-magenta px-1 text-[10px] font-semibold leading-4 text-white">
              {naoLidas > 9 ? "9+" : naoLidas}
            </span>
          )}
        </>
      }
    >
      {(fechar) => (
        <div>
          <div className="flex items-center justify-between px-2.5 py-1.5">
            <p className="text-sm font-medium text-text">Notificações</p>
            {naoLidas > 0 && (
              <button onClick={() => marcar(notificacoes.map((n) => n.id))} className="inline-flex items-center gap-1 text-xs text-accent hover:underline">
                <CheckCheck className="size-3.5" /> Marcar todas como lidas
              </button>
            )}
          </div>
          {notificacoes.length === 0 ? (
            <p className="px-2.5 py-6 text-center text-sm text-muted">Nada pedindo atenção agora.</p>
          ) : (
            <ul className="space-y-0.5">
              {notificacoes.map((n) => {
                const lida = lidas.includes(n.id);
                return (
                  <li key={n.id}>
                    <Link
                      href={n.href}
                      role="menuitem"
                      onClick={() => { marcar([n.id]); fechar(); }}
                      className="flex gap-2.5 rounded-lg px-2.5 py-2 hover:bg-surface-3 focus:bg-surface-3 focus:outline-none"
                    >
                      <span
                        aria-hidden
                        className={cn("mt-1.5 size-2 shrink-0 rounded-full",
                          lida ? "bg-transparent" : n.nivel === "critico" ? "bg-danger" : n.nivel === "atencao" ? "bg-warning" : "bg-info")}
                      />
                      <span className="min-w-0">
                        <span className={cn("block text-sm", lida ? "text-muted" : "text-text")}>{n.titulo}</span>
                        <span className="block truncate text-xs text-subtle">{n.detalhe}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </Menu>
  );
}

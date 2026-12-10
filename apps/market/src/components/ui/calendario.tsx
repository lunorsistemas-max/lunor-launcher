"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "./basicos";

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const SEMANA = ["D", "S", "T", "Q", "Q", "S", "S"];

const iso = (a: number, m: number, d: number) => `${a}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const br = (v: string) => (v ? v.split("-").reverse().join("/") : "");

/**
 * Seletor de data com calendário. Envia AAAA-MM-DD num input oculto (`name`),
 * aceita digitação DD/MM/AAAA e navegação por setas no calendário.
 */
export function SeletorData({
  name, rotulo, valor: inicial = "", aoMudar, minimo, compacto,
}: { name: string; rotulo: string; valor?: string; aoMudar?: (v: string) => void; minimo?: string; compacto?: boolean }) {
  const [valor, setValor] = useState(inicial);
  const [texto, setTexto] = useState(br(inicial));
  const [aberto, setAberto] = useState(false);
  const base = valor || new Date().toISOString().slice(0, 10);
  const [vista, setVista] = useState({ a: Number(base.slice(0, 4)), m: Number(base.slice(5, 7)) - 1 });
  const raiz = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => !raiz.current?.contains(e.target as Node) && setAberto(false);
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, [aberto]);

  const definir = (v: string) => {
    setValor(v);
    setTexto(br(v));
    aoMudar?.(v);
  };

  const dias = useMemo(() => {
    const primeiro = new Date(Date.UTC(vista.a, vista.m, 1)).getUTCDay();
    const total = new Date(Date.UTC(vista.a, vista.m + 1, 0)).getUTCDate();
    return [...Array(primeiro).fill(null), ...Array.from({ length: total }, (_, i) => i + 1)] as (number | null)[];
  }, [vista]);

  const mudarMes = (d: number) =>
    setVista((v) => {
      const m = v.m + d;
      return { a: v.a + Math.floor(m / 12), m: ((m % 12) + 12) % 12 };
    });

  const hoje = new Date().toISOString().slice(0, 10);

  return (
    <div ref={raiz} className="relative">
      <label htmlFor={id} className={cn("mb-1.5 block text-sm font-medium text-text", compacto && "sr-only")}>{rotulo}</label>
      <div className="flex h-10 items-center rounded-xl border border-border-strong bg-[var(--campo-input)] focus-within:border-accent">
        <input
          id={id}
          value={texto}
          placeholder="dd/mm/aaaa"
          inputMode="numeric"
          aria-label={compacto ? rotulo : undefined}
          onChange={(e) => {
            setTexto(e.target.value);
            const m = e.target.value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
            if (m) definir(`${m[3]}-${m[2]}-${m[1]}`);
            if (!e.target.value) definir("");
          }}
          className="h-full w-full min-w-0 bg-transparent px-3 text-sm text-text placeholder:text-subtle focus:outline-none"
        />
        {valor && (
          <button type="button" aria-label="Limpar data" onClick={() => definir("")} className="px-1 text-subtle hover:text-text">
            <X className="size-4" />
          </button>
        )}
        <button type="button" aria-label="Abrir calendário" aria-expanded={aberto} onClick={() => setAberto((a) => !a)} className="px-2.5 text-subtle hover:text-text">
          <CalendarDays className="size-4" />
        </button>
      </div>
      <input type="hidden" name={name} value={valor} />
      {aberto && (
        <div role="dialog" aria-label={`Calendário: ${rotulo}`} className="absolute z-50 mt-2 w-72 vidro-denso rounded-2xl p-3">
          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label="Mês anterior" onClick={() => mudarMes(-1)} className="rounded-md p-1 hover:bg-surface-3"><ChevronLeft className="size-4" /></button>
            <span className="text-sm font-medium">{MESES[vista.m]} {vista.a}</span>
            <button type="button" aria-label="Próximo mês" onClick={() => mudarMes(1)} className="rounded-md p-1 hover:bg-surface-3"><ChevronRight className="size-4" /></button>
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center text-xs">
            {SEMANA.map((d, i) => <span key={i} className="py-1 text-subtle" aria-hidden>{d}</span>)}
            {dias.map((d, i) => {
              if (d === null) return <span key={`v${i}`} />;
              const v = iso(vista.a, vista.m, d);
              const bloqueado = minimo ? v < minimo : false;
              return (
                <button
                  key={v}
                  type="button"
                  disabled={bloqueado}
                  aria-pressed={v === valor}
                  aria-label={br(v)}
                  onClick={() => {
                    definir(v);
                    setAberto(false);
                  }}
                  className={cn(
                    "rounded-md py-1.5 tabular-nums hover:bg-surface-3 disabled:opacity-30",
                    v === valor && "bg-accent text-accent-contrast hover:bg-accent",
                    v === hoje && v !== valor && "ring-1 ring-accent/60",
                  )}
                >
                  {d}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex justify-between text-xs">
            <button type="button" onClick={() => { definir(hoje); setAberto(false); }} className="text-accent hover:underline">Hoje</button>
            <button type="button" onClick={() => setAberto(false)} className="text-muted hover:text-text">Fechar</button>
          </div>
        </div>
      )}
    </div>
  );
}

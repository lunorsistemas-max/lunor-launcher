import { cn } from "./basicos";

/*
 * Gráficos em SVG puro, renderizados no servidor. Cores por série vêm de
 * tokens (funcionam nos dois temas). Cada gráfico tem legenda e uma tabela
 * equivalente para leitores de tela.
 */

export type Serie = { nome: string; cor: string; valores: number[] };

export function Barras({
  rotulos, series, altura = 180, formatar = (v: number) => v.toLocaleString("pt-BR"), titulo,
}: {
  rotulos: string[]; series: Serie[]; altura?: number; formatar?: (v: number) => string; titulo: string;
}) {
  const max = Math.max(1, ...series.flatMap((s) => s.valores));
  const vazio = series.every((s) => s.valores.every((v) => v === 0));
  const largura = 100 / rotulos.length;
  const barra = (largura * 0.72) / series.length;

  return (
    <figure>
      <div className="relative" style={{ height: altura }}>
        <svg viewBox={`0 0 100 ${altura}`} preserveAspectRatio="none" className="h-full w-full" role="img" aria-label={titulo}>
          {[0.25, 0.5, 0.75, 1].map((f) => (
            <line key={f} x1="0" x2="100" y1={altura - altura * f * 0.92} y2={altura - altura * f * 0.92}
              stroke="var(--border)" strokeWidth="0.6" vectorEffect="non-scaling-stroke" />
          ))}
          {rotulos.map((r, i) =>
            series.map((s, j) => {
              const v = s.valores[i] ?? 0;
              const h = (v / max) * altura * 0.92;
              return (
                <rect key={`${r}-${s.nome}`} x={i * largura + largura * 0.14 + j * barra} y={altura - h}
                  width={barra * 0.9} height={Math.max(h, v > 0 ? 1.5 : 0)} rx="0.6" fill={s.cor}>
                  <title>{`${r} · ${s.nome}: ${formatar(v)}`}</title>
                </rect>
              );
            }),
          )}
        </svg>
        {vazio && (
          <div className="absolute inset-0 grid place-items-center text-sm text-subtle">Sem movimentação no período</div>
        )}
      </div>
      <div className="mt-2 grid text-center text-[11px] text-subtle tabular-nums" style={{ gridTemplateColumns: `repeat(${rotulos.length}, minmax(0, 1fr))` }}>
        {rotulos.map((r, i) => (
          // Com muitos períodos, no celular mostra um rótulo a cada três.
          <span key={r} className={cn("truncate", rotulos.length > 8 && i % 3 !== 0 && "invisible sm:visible")}>{r}</span>
        ))}
      </div>
      <figcaption className="mt-3 flex flex-wrap gap-4 text-xs text-muted">
        {series.map((s) => (
          <span key={s.nome} className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: s.cor }} />
            {s.nome}
          </span>
        ))}
      </figcaption>
      <table className="sr-only">
        <caption>{titulo}</caption>
        <thead><tr><th>Período</th>{series.map((s) => <th key={s.nome}>{s.nome}</th>)}</tr></thead>
        <tbody>
          {rotulos.map((r, i) => (
            <tr key={r}><td>{r}</td>{series.map((s) => <td key={s.nome}>{formatar(s.valores[i] ?? 0)}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** Lista de barras horizontais (ranking). */
export function Ranking({
  itens, formatar = (v: number) => v.toLocaleString("pt-BR"), cor = "var(--accent)",
}: { itens: { rotulo: string; valor: number; detalhe?: string }[]; formatar?: (v: number) => string; cor?: string }) {
  const max = Math.max(1, ...itens.map((i) => i.valor));
  return (
    <ul className="space-y-3">
      {itens.map((i) => (
        <li key={i.rotulo}>
          <div className="mb-1 flex justify-between gap-3 text-sm">
            <span className="truncate text-text">{i.rotulo}</span>
            <span className="shrink-0 tabular-nums text-muted">{formatar(i.valor)}{i.detalhe && ` · ${i.detalhe}`}</span>
          </div>
          <div className="h-1.5 rounded-full bg-surface-3">
            <div className="h-full rounded-full" style={{ width: `${(i.valor / max) * 100}%`, background: cor }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Barra de progresso com rótulo — usada em prontidão e completude de cadastro. */
export function Progresso({ rotulo, atual, total, tom = "var(--accent)" }: { rotulo: string; atual: number; total: number; tom?: string }) {
  const pct = total ? Math.round((atual / total) * 100) : 0;
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span className="text-text">{rotulo}</span>
        <span className="tabular-nums text-muted">{atual}/{total} · {pct}%</span>
      </div>
      <div className="h-2 rounded-full bg-surface-3" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={rotulo}>
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: tom }} />
      </div>
    </div>
  );
}

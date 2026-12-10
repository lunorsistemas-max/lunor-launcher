import { Selo } from "@/components/ui/basicos";
import type { Coluna } from "@/components/ui/tabela";
import type { LinhaLote, LinhaMovimento } from "@/server/consultas";
import { data, moeda, numero } from "@/lib/formato";

export function SeloDias({ dias, alerta = 7, critico = 3 }: { dias: number | null; alerta?: number; critico?: number }) {
  if (dias === null) return <Selo>sem validade</Selo>;
  if (dias < 0) return <Selo tom="critico">vencido há {-dias}d</Selo>;
  if (dias === 0) return <Selo tom="critico">vence hoje</Selo>;
  if (dias <= critico) return <Selo tom="critico">{dias}d</Selo>;
  if (dias <= alerta) return <Selo tom="atencao">{dias}d</Selo>;
  return <Selo tom="bom">{dias}d</Selo>;
}

export const colunasLote: Coluna<LinhaLote>[] = [
  { id: "produto", titulo: "Produto", valor: (l) => l.produto, celula: (l) => <span className="font-medium">{l.produto}</span> },
  { id: "lote", titulo: "Lote", valor: (l) => l.lote, celula: (l) => l.lote ?? "—", secundaria: true },
  { id: "validade", titulo: "Validade", valor: (l) => l.validade, celula: (l) => data(l.validade) },
  { id: "dias", titulo: "Prazo", valor: (l) => l.dias, celula: (l) => <SeloDias dias={l.dias} /> },
  { id: "qtd", titulo: "Saldo", alinhar: "direita", valor: (l) => l.quantidade, celula: (l) => `${numero(l.quantidade)} ${l.unidade}` },
  { id: "valor", titulo: "Valor a custo", alinhar: "direita", valor: (l) => l.quantidade * (l.custo ?? 0), celula: (l) => moeda(l.custo === null ? null : l.quantidade * l.custo), secundaria: true },
];

/** Visão completa do lote (módulo de estoque). */
export function colunasLoteCompleto(alerta: number, critico: number): Coluna<LinhaLote>[] {
  return [
    { id: "produto", titulo: "Produto", valor: (l) => l.produto, celula: (l) => (
      <span className="block min-w-0">
        <span className="block font-medium">{l.produto}</span>
        <span className="block text-xs text-subtle">{l.lote ? `Lote ${l.lote}` : "Sem lote"}{l.documento ? ` · doc. ${l.documento}` : ""}</span>
      </span>
    ) },
    { id: "local", titulo: "Local", valor: (l) => l.local, celula: (l) => <span>{l.local}{l.endereco ? <span className="block text-xs text-subtle">{l.endereco}</span> : null}</span>, secundaria: true },
    { id: "fornecedor", titulo: "Fornecedor", valor: (l) => l.fornecedor, celula: (l) => l.fornecedor ?? "—", secundaria: true },
    { id: "entrada", titulo: "Entrada", valor: (l) => l.entrada, celula: (l) => data(l.entrada), secundaria: true },
    { id: "fabricacao", titulo: "Fabricação", valor: (l) => l.fabricacao, celula: (l) => data(l.fabricacao), secundaria: true },
    { id: "validade", titulo: "Validade", valor: (l) => l.validade, celula: (l) => (
      <span className="flex flex-wrap items-center gap-1.5 tabular-nums">{data(l.validade)} <SeloDias dias={l.dias} alerta={alerta} critico={critico} /></span>
    ) },
    { id: "inicial", titulo: "Inicial", alinhar: "direita", valor: (l) => l.inicial, celula: (l) => numero(l.inicial), secundaria: true },
    { id: "qtd", titulo: "Disponível", alinhar: "direita", valor: (l) => l.quantidade - l.reservado, celula: (l) => (
      <span className="tabular-nums">
        {numero(l.quantidade - l.reservado)} {l.unidade}
        {l.reservado > 0 && <span className="block text-xs text-subtle">+{numero(l.reservado)} reservado</span>}
      </span>
    ) },
    { id: "custo", titulo: "Custo un.", alinhar: "direita", valor: (l) => l.custo, celula: (l) => moeda(l.custo), secundaria: true },
    { id: "valor", titulo: "Valor", alinhar: "direita", valor: (l) => l.quantidade * (l.custo ?? 0), celula: (l) => moeda(l.custo === null ? null : l.quantidade * l.custo) },
  ];
}

type Tom = "bom" | "info" | "critico" | "neutro" | "atencao";
export const TIPO: Record<string, { nome: string; tom: Tom }> = {
  entrada: { nome: "Entrada", tom: "bom" },
  saida: { nome: "Saída", tom: "info" },
  transferencia: { nome: "Transferência", tom: "info" },
  perda: { nome: "Perda", tom: "critico" },
  avaria: { nome: "Avaria", tom: "critico" },
  consumo: { nome: "Consumo interno", tom: "neutro" },
  devolucao: { nome: "Devolução", tom: "atencao" },
  reserva: { nome: "Reserva", tom: "neutro" },
  liberacao: { nome: "Liberação", tom: "neutro" },
  ajuste: { nome: "Ajuste", tom: "atencao" },
  inventario: { nome: "Inventário", tom: "atencao" },
};

export const colunasMov: Coluna<LinhaMovimento>[] = [
  { id: "data", titulo: "Data", valor: (l) => l.data, celula: (l) => <span className="tabular-nums">{data(l.data)}</span> },
  { id: "tipo", titulo: "Tipo", valor: (l) => l.tipo, celula: (l) => <Selo tom={TIPO[l.tipo]?.tom}>{TIPO[l.tipo]?.nome ?? l.tipo}</Selo> },
  { id: "produto", titulo: "Produto", valor: (l) => l.produto, celula: (l) => (
    <span className="block">{l.produto}{l.lote ? <span className="block text-xs text-subtle">Lote {l.lote}</span> : null}</span>
  ) },
  { id: "qtd", titulo: "Quantidade", alinhar: "direita", valor: (l) => l.quantidade, celula: (l) => (
    <span className="tabular-nums">{l.tipo === "reserva" || l.tipo === "liberacao" ? "" : l.quantidade > 0 ? "+" : ""}{numero(l.quantidade)} {l.unidade}</span>
  ) },
  { id: "fluxo", titulo: "Origem → destino", celula: (l) => <span className="text-muted">{l.origem} → {l.destino}</span>, secundaria: true },
  { id: "responsavel", titulo: "Responsável", valor: (l) => l.responsavel, celula: (l) => <span className="text-muted">{l.responsavel ?? "—"}</span>, secundaria: true },
  { id: "motivo", titulo: "Motivo / documento", celula: (l) => (
    <span className="text-muted">{[l.motivo, l.documento ? `doc. ${l.documento}` : null, !l.motivo && !l.documento ? l.referencia : null].filter(Boolean).join(" · ") || "—"}</span>
  ), secundaria: true },
];

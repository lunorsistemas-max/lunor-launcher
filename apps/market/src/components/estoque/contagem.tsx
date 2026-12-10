"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Camera, CameraOff, Check, Loader2, ScanLine } from "lucide-react";
import { contarAcao, type ResultadoContagem } from "@/server/acoes-estoque";
import { botao, cn, Selo } from "@/components/ui/basicos";
import { useToast } from "@/components/ui/toast";

export type ItemLista = { produtoId: string; nome: string; codigoBarras: string | null; unidade: string; contado: number | null };

type Detector = { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> };
type DetectorCtor = new (o: { formats: string[] }) => Detector;

/**
 * Contagem pelo celular: leitor de código de barras (teclado/bluetooth), câmera
 * (BarcodeDetector, quando o navegador tem) ou toque no item da lista.
 * A lista nunca mostra o saldo do sistema.
 */
export function Contagem({ inventarioId, itens, rodada }: { inventarioId: string; itens: ItemLista[]; rodada: 1 | 2 }) {
  const [codigo, setCodigo] = useState("");
  const [qtd, setQtd] = useState("1");
  const [somar, setSomar] = useState(true);
  const [ultimos, setUltimos] = useState<(ResultadoContagem & { em: number })[]>([]);
  const [pendente, iniciar] = useTransition();
  const [camera, setCamera] = useState<"desligada" | "ligada" | "indisponivel">("desligada");
  const [filtro, setFiltro] = useState<"faltam" | "todos">("faltam");
  const video = useRef<HTMLVideoElement>(null);
  const fluxo = useRef<MediaStream | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const avisar = useToast();

  const enviar = (codigoOuId: string) => {
    const quantidade = Number(qtd.replace(",", "."));
    if (!codigoOuId.trim()) return;
    if (!Number.isFinite(quantidade) || quantidade < 0) {
      avisar("erro", "Quantidade inválida.");
      return;
    }
    iniciar(async () => {
      const r = await contarAcao(inventarioId, codigoOuId.trim(), quantidade, somar);
      if (r.erro) {
        avisar("erro", r.erro);
        if ("vibrate" in navigator) navigator.vibrate?.([80, 60, 80]);
      } else {
        setUltimos((u) => [{ ...r, em: Date.now() }, ...u].slice(0, 5));
        if ("vibrate" in navigator) navigator.vibrate?.(40);
        setCodigo("");
        setQtd("1");
      }
      campo.current?.focus();
    });
  };

  const pararCamera = () => {
    fluxo.current?.getTracks().forEach((t) => t.stop());
    fluxo.current = null;
    setCamera("desligada");
  };

  const ligarCamera = async () => {
    const Ctor = (globalThis as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
    if (!Ctor || !navigator.mediaDevices?.getUserMedia) {
      setCamera("indisponivel");
      return;
    }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      fluxo.current = s;
      setCamera("ligada");
      requestAnimationFrame(() => {
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play();
        }
      });
    } catch {
      setCamera("indisponivel");
    }
  };

  // Leitura contínua enquanto a câmera estiver ligada; pausa 1,5 s após cada leitura.
  useEffect(() => {
    if (camera !== "ligada") return;
    const Ctor = (globalThis as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector!;
    const det = new Ctor({ formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "itf"] });
    let vivo = true;
    let espera = 0;
    const laco = async () => {
      if (!vivo) return;
      if (video.current && video.current.readyState >= 2 && Date.now() > espera) {
        try {
          const [r] = await det.detect(video.current);
          if (r?.rawValue) {
            espera = Date.now() + 1500;
            setCodigo(r.rawValue);
            enviar(r.rawValue);
          }
        } catch { /* quadro ilegível */ }
      }
      setTimeout(laco, 250);
    };
    void laco();
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- enviar lê o estado atual a cada chamada
  }, [camera]);

  useEffect(() => () => fluxo.current?.getTracks().forEach((t) => t.stop()), []);

  const faltam = itens.filter((i) => i.contado === null).length;
  const lista = filtro === "faltam" ? itens.filter((i) => i.contado === null) : itens;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
      <section className="vidro brilho rounded-[18px] p-4" aria-label="Registrar contagem">
        <form onSubmit={(e) => { e.preventDefault(); enviar(codigo); }} className="space-y-3">
          <label htmlFor="codigo" className="block text-sm font-medium text-text">Código de barras</label>
          <div className="flex gap-2">
            <input id="codigo" ref={campo} autoFocus inputMode="numeric" autoComplete="off" value={codigo}
              onChange={(e) => setCodigo(e.target.value)} placeholder="Bipe ou digite"
              className="h-12 min-w-0 flex-1 rounded-xl border border-border-strong bg-[var(--campo-input)] px-3 text-lg tabular-nums text-text focus:border-accent focus:outline-none" />
            <button type="button" onClick={camera === "ligada" ? pararCamera : ligarCamera} className={botao("secundario", "h-12 w-12 shrink-0 px-0")}
              aria-label={camera === "ligada" ? "Desligar câmera" : "Ler com a câmera"}>
              {camera === "ligada" ? <CameraOff className="size-5" /> : <Camera className="size-5" />}
            </button>
          </div>
          {camera === "ligada" && (
            <div className="relative overflow-hidden rounded-xl bg-black">
              <video ref={video} muted playsInline className="aspect-[4/3] w-full object-cover" />
              <ScanLine aria-hidden className="pointer-events-none absolute inset-0 m-auto size-24 text-white/70" />
            </div>
          )}
          {camera === "indisponivel" && (
            <p className="text-xs text-warning">Este navegador não lê código pela câmera (ou a permissão foi negada). Use um leitor bluetooth/USB ou digite o código.</p>
          )}
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
            <div>
              <label htmlFor="qtd" className="block text-sm font-medium text-text">Quantidade</label>
              <input id="qtd" inputMode="decimal" value={qtd} onChange={(e) => setQtd(e.target.value)}
                className="mt-1.5 h-12 w-full rounded-xl border border-border-strong bg-[var(--campo-input)] px-3 text-lg tabular-nums text-text focus:border-accent focus:outline-none" />
            </div>
            <button type="submit" disabled={pendente} className={botao("primario", "h-12")}>
              {pendente ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}Contar
            </button>
          </div>
          <fieldset className="flex gap-4 text-sm">
            <legend className="sr-only">Modo</legend>
            <label className="flex items-center gap-2"><input type="radio" name="modo" checked={somar} onChange={() => setSomar(true)} className="accent-[var(--accent-strong)]" />Somar ao já contado</label>
            <label className="flex items-center gap-2"><input type="radio" name="modo" checked={!somar} onChange={() => setSomar(false)} className="accent-[var(--accent-strong)]" />Substituir</label>
          </fieldset>
        </form>

        {ultimos.length > 0 && (
          <ul className="mt-4 space-y-1.5 border-t border-border pt-3" aria-live="polite">
            {ultimos.map((u) => (
              <li key={u.em} className="flex justify-between gap-3 text-sm">
                <span className="truncate text-text">{u.produto}</span>
                <span className="shrink-0 tabular-nums text-muted">total {u.total?.toLocaleString("pt-BR")} {u.unidade}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="vidro rounded-[18px] p-4" aria-label="Lista de contagem">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-text">{rodada === 2 ? "Segunda contagem" : "Itens a contar"} <span className="text-sm font-normal text-muted">· faltam {faltam} de {itens.length}</span></h2>
          <div className="vidro-fino inline-flex rounded-full p-1 text-sm">
            {(["faltam", "todos"] as const).map((f) => (
              <button key={f} type="button" onClick={() => setFiltro(f)} aria-pressed={filtro === f}
                className={cn("rounded-full px-3 py-1", filtro === f ? "bg-surface-3 text-text" : "text-muted")}>
                {f === "faltam" ? "Faltam" : "Todos"}
              </button>
            ))}
          </div>
        </div>
        {lista.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">Todos os itens desta rodada foram contados.</p>
        ) : (
          <ul className="-mx-1 max-h-[60vh] divide-y divide-border overflow-y-auto">
            {lista.map((i) => (
              <li key={i.produtoId}>
                <button type="button" onClick={() => enviar(i.produtoId)} disabled={pendente}
                  className="flex w-full items-center justify-between gap-3 px-1 py-2.5 text-left text-sm hover:bg-surface-2">
                  <span className="min-w-0">
                    <span className="block truncate text-text">{i.nome}</span>
                    <span className="block text-xs text-subtle">{i.codigoBarras ?? "sem código"} · {i.unidade}</span>
                  </span>
                  {i.contado === null ? <Selo>contar {qtd || "?"}</Selo> : <Selo tom="bom">{i.contado.toLocaleString("pt-BR")} {i.unidade}</Selo>}
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-subtle">Tocar no item registra a quantidade do campo ao lado. O saldo do sistema não aparece para quem conta.</p>
      </section>
    </div>
  );
}

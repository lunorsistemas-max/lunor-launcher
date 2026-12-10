import type { SVGProps } from "react";

/*
 * Logotipo Lunor redesenhado em SVG a partir da arte oficial: letras
 * geométricas com traço e chanfro de mesma largura (21/110 da altura),
 * chanfro apenas nos cantos externos. Grade: altura 110, largura 652.
 */
const LETRAS = [
  "M0,0H21V89H90V110H21L0,89Z", // l
  "M115,0H136V89H213V0H234V89L213,110H136L115,89Z", // u
  "M259,21L280,0H357L378,21V110H357V21H280V110H259Z", // n
  "M403,21L424,0H500L521,21V89L500,110H424L403,89ZM424,21V89H500V21Z", // o
  "M546,21L567,0H652V21H567V110H546Z", // r
];

export function LogoLunor({ title = "Lunor", ...p }: SVGProps<SVGSVGElement> & { title?: string }) {
  return (
    <svg viewBox="0 0 652 110" role="img" aria-label={title} fill="currentColor" fillRule="evenodd" {...p}>
      {LETRAS.map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

/** "lunor MARKET" — o MARKET em Geist fino, alinhado à altura das letras. */
export function LogoMarket({ className, tamanho = 18 }: { className?: string; tamanho?: number }) {
  return (
    <span className={className} style={{ display: "inline-flex", alignItems: "center", gap: tamanho * 0.42, lineHeight: 1 }} aria-label="Lunor Market" role="img">
      <LogoLunor aria-hidden title="" style={{ height: tamanho, width: "auto" }} />
      <span aria-hidden style={{ fontSize: tamanho * 1.38, fontWeight: 300, letterSpacing: "0.01em", lineHeight: 1, marginTop: tamanho * -0.04 }}>
        MARKET
      </span>
    </span>
  );
}

/** Ícone da marca: placa chanfrada no degradê Lunor com o "l". */
export function SeloMarca({ tamanho = 32 }: { tamanho?: number }) {
  return (
    <span
      aria-hidden
      className="chanfro grid shrink-0 place-items-center text-white"
      style={{
        width: tamanho, height: tamanho,
        background: "linear-gradient(135deg, #c901ff 0%, #4521ef 55%, #13007c 100%)",
        boxShadow: "inset 0 1px 0 rgb(255 255 255 / .35)",
      }}
    >
      <svg viewBox="0 0 90 110" style={{ height: tamanho * 0.44 }} fill="currentColor"><path d={LETRAS[0]} /></svg>
    </span>
  );
}

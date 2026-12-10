"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { botao, cn } from "./basicos";

const FecharCtx = createContext<() => void>(() => {});
/** Permite que um formulário dentro do modal o feche ao concluir. */
export const useFecharModal = () => useContext(FecharCtx);

/**
 * Modal acessível sobre <dialog> nativo: foco preso, Esc fecha, foco volta ao gatilho.
 * `abertoInicial` permite abrir pela URL (ex.: ?novo=1 vindo da busca global).
 */
export function Modal({
  gatilho, titulo, descricao, children, variante = "primario", largura = "max-w-lg", abertoInicial = false, icone,
}: {
  gatilho: ReactNode; titulo: string; descricao?: string; children: ReactNode;
  variante?: "primario" | "secundario" | "fantasma" | "perigo"; largura?: string; abertoInicial?: boolean; icone?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [aberto, setAberto] = useState(false);

  useEffect(() => {
    if (abertoInicial) {
      ref.current?.showModal();
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sincroniza com o <dialog> nativo aberto pela URL
      setAberto(true);
    }
  }, [abertoInicial]);

  const abrir = () => {
    ref.current?.showModal();
    setAberto(true);
  };
  const fechar = () => ref.current?.close();

  return (
    <>
      <button type="button" onClick={abrir} className={botao(variante)}>
        {icone}
        {gatilho}
      </button>
      <dialog
        ref={ref}
        onClose={(e) => {
          // React propaga onClose de diálogos aninhados (ex.: confirmação); só reage ao próprio.
          if (e.target === e.currentTarget) setAberto(false);
        }}
        aria-labelledby="modal-titulo"
        className={cn(
          "m-auto w-[calc(100%-2rem)] vidro-denso rounded-[24px] p-0 text-text",
          largura,
        )}
      >
        {aberto && (
          <FecharCtx value={fechar}>
            <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
              <div>
                <h2 id="modal-titulo" className="text-base font-semibold">{titulo}</h2>
                {descricao && <p className="mt-0.5 text-sm text-muted">{descricao}</p>}
              </div>
              <button type="button" onClick={fechar} aria-label="Fechar" className="rounded-md p-1 text-subtle hover:bg-surface-2 hover:text-text">
                <X className="size-5" />
              </button>
            </div>
            <div className="max-h-[75vh] overflow-y-auto px-5 py-4">{children}</div>
          </FecharCtx>
        )}
      </dialog>
    </>
  );
}

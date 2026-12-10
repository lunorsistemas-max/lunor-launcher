"use client";

import { useRef, useState, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { botao } from "./basicos";

/**
 * Confirmação para ações críticas. Envolve o botão de envio de um formulário:
 * o envio só acontece depois de o usuário confirmar no diálogo.
 */
export function ConfirmarEnvio({
  titulo, descricao, rotulo, confirmar = "Confirmar", children,
}: { titulo: string; descricao: ReactNode; rotulo: ReactNode; confirmar?: string; children?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const botaoRef = useRef<HTMLButtonElement>(null);
  const [aberto, setAberto] = useState(false);

  return (
    <>
      <button
        ref={botaoRef}
        type="button"
        className={botao("perigo")}
        onClick={(e) => {
          const form = e.currentTarget.form;
          if (form && !form.reportValidity()) return;
          ref.current?.showModal();
          setAberto(true);
        }}
      >
        {rotulo}
      </button>
      <dialog
        ref={ref}
        onClose={(e) => e.target === e.currentTarget && setAberto(false)}
        role="alertdialog"
        aria-labelledby="confirmar-titulo"
        className="m-auto w-[calc(100%-2rem)] max-w-md vidro-denso rounded-[24px] p-5 text-text"
      >
        {aberto && (
          <>
            <div className="flex gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-danger/15">
                <AlertTriangle className="size-5 text-danger" />
              </span>
              <div>
                <h2 id="confirmar-titulo" className="font-semibold">{titulo}</h2>
                <div className="mt-1 text-sm text-muted">{descricao}</div>
                {children}
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" autoFocus className={botao("secundario")} onClick={() => ref.current?.close()}>
                Cancelar
              </button>
              <button
                type="button"
                className={botao("perigo")}
                onClick={() => {
                  ref.current?.close();
                  botaoRef.current?.form?.requestSubmit();
                }}
              >
                {confirmar}
              </button>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}

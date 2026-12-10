"use client";

import { useEffect } from "react";
import { EstadoErro, botao } from "@/components/ui/basicos";

/** Erro inesperado dentro de um módulo: mantém o menu e oferece tentar de novo. */
export default function Erro({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <EstadoErro
      titulo="Não foi possível carregar esta página"
      descricao={`Os dados não foram alterados. Tente de novo; se continuar, informe o código ${error.digest ?? "sem código"} ao suporte Lunor.`}
      acao={<button onClick={reset} className={botao("secundario")}>Tentar de novo</button>}
    />
  );
}

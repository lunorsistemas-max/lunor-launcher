import type { Metadata } from "next";
import { FormRecuperar, TelaAcesso } from "@/components/acesso";

export const metadata: Metadata = { title: "Recuperar senha" };

export default function Recuperar() {
  return (
    <TelaAcesso titulo="Recuperar" destaque="acesso" descricao="Enviamos um link para você criar uma nova senha.">
      <FormRecuperar />
    </TelaAcesso>
  );
}

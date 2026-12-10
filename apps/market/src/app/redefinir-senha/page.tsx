import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FormNovaSenha, TelaAcesso } from "@/components/acesso";
import { usuarioAtual } from "@/server/auth";

export const metadata: Metadata = { title: "Nova senha" };

/** Só abre com a sessão criada pelo link de recuperação enviado por e-mail. */
export default async function RedefinirSenha() {
  if (!(await usuarioAtual())) redirect("/login?erro=link");
  return (
    <TelaAcesso titulo="Crie uma nova" destaque="senha" descricao="Depois de salvar, você entra direto no Market.">
      <FormNovaSenha />
    </TelaAcesso>
  );
}

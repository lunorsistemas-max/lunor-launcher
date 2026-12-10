import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FormLogin, TelaAcesso } from "@/components/acesso";
import { loginLocalPermitido, supabaseConfigurado, usuarioAtual } from "@/server/auth";

export const metadata: Metadata = { title: "Entrar" };

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { erro } = await searchParams;
  if (await usuarioAtual()) redirect("/visao-geral");
  const modo = supabaseConfigurado() ? "supabase" : loginLocalPermitido() ? "local" : null;
  return (
    <TelaAcesso titulo="Entrar no" destaque="Market" descricao="Acesse a operação da sua loja.">
      {modo ? (
        <FormLogin modo={modo} erroLink={erro === "link"} />
      ) : (
        <p role="alert" className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-sm">
          Autenticação não configurada. Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.
        </p>
      )}
    </TelaAcesso>
  );
}

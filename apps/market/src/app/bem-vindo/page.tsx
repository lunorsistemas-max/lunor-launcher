import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FormEmpresa, TelaAcesso } from "@/components/acesso";
import { sair } from "@/server/acoes";
import { exigirUsuario } from "@/server/auth";
import { minhasOrganizacoes, temLicenca } from "@/server/contexto";

export const metadata: Metadata = { title: "Bem-vindo" };

export default async function BemVindo() {
  const u = await exigirUsuario();
  if ((await minhasOrganizacoes()).length) redirect("/visao-geral");
  if (!(await temLicenca())) {
    return (
      <TelaAcesso titulo="Falta a" destaque="licença" descricao={`A conta ${u.email} ainda não tem licença ativa do Lunor Market.`}>
        <div className="space-y-4 text-sm text-muted">
          <p>Para criar seu mercado, adquira o Lunor Market pelo Lunor Launcher ou fale com a Lunor em lunor.sistemas@gmail.com.</p>
          <p>Se você foi convidado por um mercado, peça ao dono para confirmar o convite com este mesmo e-mail e entre de novo.</p>
          <form action={sair}><button className="text-accent hover:underline">Sair e entrar com outra conta</button></form>
        </div>
      </TelaAcesso>
    );
  }
  return (
    <TelaAcesso titulo="Vamos montar sua" destaque="loja" descricao="Crie a organização e a primeira filial. Você poderá adicionar outras depois.">
      <FormEmpresa />
    </TelaAcesso>
  );
}

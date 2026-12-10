import { EstadoVazio, LinkBotao } from "@/components/ui/basicos";
import { SearchX } from "lucide-react";

export default function NaoEncontrado() {
  return (
    <main className="grid min-h-screen place-items-center px-4">
      <EstadoVazio
        icone={SearchX}
        titulo="Página não encontrada"
        descricao="O endereço não existe ou foi movido."
        acao={<LinkBotao href="/visao-geral" variante="primario">Ir para a visão geral</LinkBotao>}
      />
    </main>
  );
}

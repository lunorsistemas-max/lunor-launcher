import type { Metadata } from "next";
import { Heart } from "lucide-react";
import { Aviso, CabecalhoPagina, EstadoVazio, GradeIndicadores, Indicador } from "@/components/ui/basicos";
import { Grade2, Roteiro } from "../_comum";

export const metadata: Metadata = { title: "Clientes e Fidelidade" };

export default function Clientes() {
  return (
    <>
      <CabecalhoPagina
        titulo="Clientes"
        destaque="e fidelidade"
        situacao="planejado"
        descricao="Cadastro de clientes, programa de pontos e campanhas. Ainda não há dados de clientes no sistema."
      />
      <GradeIndicadores>
        <Indicador rotulo="Clientes cadastrados" valor="0" />
        <Indicador rotulo="Participantes do clube" valor="0" />
        <Indicador rotulo="Pontos em circulação" valor="0" />
        <Indicador rotulo="Recompra (30 dias)" valor="—" detalhe="depende do PDV" />
      </GradeIndicadores>
      <Grade2>
        <EstadoVazio
          icone={Heart}
          titulo="Nenhum cliente cadastrado"
          descricao="O cadastro de clientes chega junto com o PDV: a identificação acontece no caixa (CPF na nota ou telefone), que é onde a fidelidade gera valor."
        />
        <div className="space-y-6">
          <Roteiro itens={[
            { texto: "Cadastro de cliente com consentimento (LGPD)" },
            { texto: "Identificação no caixa por CPF ou telefone", nota: "Depende do PDV" },
            { texto: "Clube de pontos e preço exclusivo para membros" },
            { texto: "Histórico de compras e frequência" },
            { texto: "Campanhas segmentadas (WhatsApp/e-mail) com opt-out" },
          ]} />
          <Aviso tom="atencao">Dados de clientes são dados pessoais: o módulo nascerá com consentimento registrado, finalidade clara e exclusão a pedido do titular.</Aviso>
        </div>
      </Grade2>
    </>
  );
}

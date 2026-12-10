import type { Metadata } from "next";
import { Aviso, CabecalhoPagina, LinkBotao } from "@/components/ui/basicos";
import { Importador } from "@/components/produtos/importador";
import { contexto, podeGerir } from "@/server/contexto";

export const metadata: Metadata = { title: "Importar produtos" };

export default async function ImportarProdutos() {
  const c = await contexto();
  return (
    <>
      <CabecalhoPagina
        titulo="Importar produtos"
        descricao="Traga o catálogo de uma planilha: o sistema reconhece as colunas, mostra os erros antes de gravar e entrega um relatório no final."
        acoes={<LinkBotao href="/produtos">Voltar ao catálogo</LinkBotao>}
      />
      {podeGerir(c) ? <Importador /> : <Aviso tom="atencao">Só dono ou gerente importa produtos.</Aviso>}
    </>
  );
}

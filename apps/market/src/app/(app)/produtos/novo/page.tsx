import type { Metadata } from "next";
import { Aviso, CabecalhoPagina, LinkBotao } from "@/components/ui/basicos";
import { FormProduto } from "@/components/produtos/form-produto";
import { contexto, podeGerir } from "@/server/contexto";
import { categorias, opcoesFornecedores } from "@/server/consultas";

export const metadata: Metadata = { title: "Novo produto" };

export default async function NovoProduto() {
  const c = await contexto();
  if (!podeGerir(c)) return (<><CabecalhoPagina titulo="Novo produto" /><Aviso tom="atencao">Só dono ou gerente cadastra produtos.</Aviso></>);
  const [cats, forn] = await Promise.all([categorias(c), opcoesFornecedores(c)]);
  return (
    <>
      <CabecalhoPagina titulo="Novo produto" descricao="Só o nome e a unidade são obrigatórios. O resto pode ser completado depois."
        acoes={<LinkBotao href="/produtos/importar">Importar planilha</LinkBotao>} />
      <FormProduto categorias={cats} fornecedores={forn} />
    </>
  );
}

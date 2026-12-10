import type { Metadata } from "next";
import { Aviso, CabecalhoPagina, LinkBotao } from "@/components/ui/basicos";
import { EditorCategorias } from "@/components/produtos/categorias";
import { contexto, podeGerir } from "@/server/contexto";
import { categorias } from "@/server/consultas";

export const metadata: Metadata = { title: "Categorias" };

export default async function Categorias() {
  const c = await contexto();
  const cats = await categorias(c);
  return (
    <>
      <CabecalhoPagina titulo="Categorias" descricao="Organize o catálogo em categorias e subcategorias. O departamento (açougue, padaria…) continua definindo o setor."
        acoes={<LinkBotao href="/produtos">Catálogo</LinkBotao>} />
      {!podeGerir(c) && <div className="mb-4"><Aviso>Seu perfil pode consultar; só dono ou gerente altera.</Aviso></div>}
      <EditorCategorias categorias={cats} podeEditar={podeGerir(c)} />
    </>
  );
}

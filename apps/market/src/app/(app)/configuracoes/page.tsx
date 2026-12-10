import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Store, Users } from "lucide-react";
import { Abas, CabecalhoPagina, Card, CardTitulo, EstadoVazio, Selo } from "@/components/ui/basicos";
import { Tabela } from "@/components/ui/tabela";
import { Modal } from "@/components/ui/modal";
import { FormNovaFilial } from "@/components/formularios";
import { AcaoEquipe, FormConvite } from "@/components/equipe";
import { FormPreferencias } from "@/components/shell/preferencias";
import { contexto } from "@/server/contexto";
import { dadosOrganizacao } from "@/server/consultas";
import { lerPrefs, PREFS_COOKIE } from "@/lib/preferencias";
import { data } from "@/lib/formato";
import { p, type Busca } from "../_comum";

export const metadata: Metadata = { title: "Configurações" };

const PAPEL = { dono: "Dono", gerente: "Gerente", operador: "Operador" } as Record<string, string>;
const PERMISSOES: [string, string, string, string][] = [
  ["Ver estoque, validade e relatórios", "✓", "✓", "só filiais liberadas"],
  ["Lançar entrada e registrar perda", "✓", "✓", "só filiais liberadas"],
  ["Cadastrar produto e alterar preço", "✓", "✓", "—"],
  ["Importar NF-e de compra", "✓", "✓", "—"],
  ["Criar filial e gerenciar usuários", "✓", "—", "—"],
];

export default async function Configuracoes({ searchParams }: { searchParams: Busca }) {
  const sp = await searchParams;
  const c = await contexto();
  const aba = p(sp, "aba") ?? "organizacao";
  const d = await dadosOrganizacao(c);
  const prefs = lerPrefs((await cookies()).get(PREFS_COOKIE)?.value);
  const dono = c.org.papel === "dono";

  return (
    <>
      <CabecalhoPagina
        titulo="Configurações"
        descricao={`${c.org.nome} · seu perfil: ${PAPEL[c.org.papel]}`}
        acoes={aba === "filiais" && dono && <Modal gatilho="Nova filial" titulo="Criar filial"><FormNovaFilial /></Modal>}
      />
      <Abas ativa={aba} abas={[
        { id: "organizacao", nome: "Organização", href: "/configuracoes" },
        { id: "filiais", nome: "Filiais", href: "/configuracoes?aba=filiais", contador: d.filiais.length },
        { id: "usuarios", nome: "Usuários", href: "/configuracoes?aba=usuarios", contador: d.membros.length },
        { id: "preferencias", nome: "Preferências", href: "/configuracoes?aba=preferencias" },
      ]} />

      {aba === "organizacao" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardTitulo titulo="Dados da organização" />
            <dl className="divide-y divide-border text-sm">
              {[
                ["Nome", d.org.nome],
                ["CNPJ", d.org.cnpj ?? "não informado"],
                ["Criada em", data(d.org.criado)],
                ["Filiais", String(d.filiais.length)],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-muted">{k}</dt><dd className="text-right text-text">{v}</dd></div>
              ))}
            </dl>
          </Card>
          <Card>
            <CardTitulo titulo="Segurança dos dados" />
            <ul className="space-y-2 text-sm text-muted">
              <li>Cada organização só enxerga os próprios dados — a regra está no banco, não só na tela.</li>
              <li>Operadores veem apenas as filiais liberadas para eles.</li>
              <li>O livro de movimentações de estoque não aceita edição nem exclusão.</li>
            </ul>
          </Card>
        </div>
      )}

      {aba === "filiais" && (
        <Tabela legenda="Filiais" linhas={d.filiais} chave={(f) => f.id} params={sp} caminho="/configuracoes"
          colunas={[
            { id: "nome", titulo: "Filial", valor: (f) => f.nome, celula: (f) => <span className="font-medium">{f.nome}{f.id === c.filial?.id && <Selo tom="marca" className="ml-2">ativa</Selo>}</span> },
            { id: "uf", titulo: "UF", valor: (f) => f.uf, celula: (f) => f.uf ?? "—" },
            { id: "cnpj", titulo: "CNPJ", celula: (f) => f.cnpj ?? <span className="text-subtle">não informado</span> },
          ]}
          vazio={<EstadoVazio icone={Store} titulo="Nenhuma filial" />} />
      )}

      {aba === "usuarios" && (
        <div className="space-y-6">
          {dono && (
            <Card>
              <CardTitulo titulo="Convidar pessoa" descricao="O convite vale para o e-mail informado; a pessoa entra na organização ao acessar o Market" />
              <FormConvite filiais={d.filiais} />
            </Card>
          )}
          <Tabela legenda="Usuários" linhas={d.membros} chave={(m) => m.user_id} params={sp} caminho="/configuracoes"
            colunas={[
              { id: "usuario", titulo: "Usuário", celula: (m) => <span className="font-mono text-xs">{m.user_id === c.usuario.id ? `${c.usuario.email} (você)` : `${m.user_id.slice(0, 8)}…`}</span> },
              { id: "papel", titulo: "Papel", valor: (m) => m.papel, celula: (m) => <Selo tom={m.papel === "dono" ? "marca" : "neutro"}>{PAPEL[m.papel]}</Selo> },
              { id: "filiais", titulo: "Filiais", celula: (m) => m.papel === "operador" ? m.filiais ?? "nenhuma" : "todas" },
              ...(dono ? [{ id: "acao", titulo: "", alinhar: "direita" as const, celula: (m: (typeof d.membros)[number]) => (
                <AcaoEquipe tipo="remover" id={m.user_id} rotulo={m.user_id === c.usuario.id ? "Sair" : "Remover"}
                  pergunta={m.user_id === c.usuario.id ? "Sair desta organização?" : "Remover esta pessoa da organização? Ela perde o acesso na hora."} />
              ) }] : []),
            ]}
            vazio={<EstadoVazio icone={Users} titulo="Nenhum usuário" />} />
          {dono && d.convites.length > 0 && (
            <Card>
              <CardTitulo titulo="Convites pendentes" descricao="Ainda não acessaram o Market" />
              <ul className="divide-y divide-border text-sm">
                {d.convites.map((cv) => (
                  <li key={cv.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0 truncate text-text">{cv.email} <span className="text-subtle">· {PAPEL[cv.papel]} · desde {data(cv.criado_em)}</span></span>
                    <AcaoEquipe tipo="cancelar" id={cv.id} rotulo="Cancelar" pergunta={`Cancelar o convite de ${cv.email}?`} />
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card>
            <CardTitulo titulo="O que cada papel pode fazer" descricao="Aplicado pelo banco de dados em cada operação" />
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-sm">
                <thead className="text-left text-xs text-muted"><tr><th className="py-2 font-medium">Permissão</th><th className="font-medium">Dono</th><th className="font-medium">Gerente</th><th className="font-medium">Operador</th></tr></thead>
                <tbody>{PERMISSOES.map((r) => <tr key={r[0]} className="border-t border-border">{r.map((x, i) => <td key={i} className={i ? "py-2 text-muted" : "py-2 text-text"}>{x}</td>)}</tr>)}</tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {aba === "preferencias" && (
        <Card className="max-w-lg">
          <CardTitulo titulo="Preferências de interface" descricao="Valem para este navegador" />
          <FormPreferencias prefs={prefs} />
        </Card>
      )}
    </>
  );
}

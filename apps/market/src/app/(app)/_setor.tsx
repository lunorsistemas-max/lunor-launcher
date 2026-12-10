import { CalendarClock, Package, Scale, Trash2 } from "lucide-react";
import { Aviso, CabecalhoPagina, Card, CardTitulo, EstadoVazio, GradeIndicadores, Indicador, LinkBotao } from "@/components/ui/basicos";
import { Tabela } from "@/components/ui/tabela";
import { Ranking } from "@/components/ui/graficos";
import { Modal } from "@/components/ui/modal";
import { FormEntrada, FormNovoProduto, FormPerda } from "@/components/formularios";
import type { Departamento } from "@/domain/produtos";
import { contexto, podeGerir } from "@/server/contexto";
import { indicadores, listarLotes, listarProdutos, perdasPorMotivo, somarDias } from "@/server/consultas";
import { moeda } from "@/lib/formato";
import { Grade2, Operacoes, SemFilial } from "./_comum";
import { colunasLote } from "./_estoque";

export type ConfigSetor = {
  dep: Departamento;
  titulo: string;
  destaque: string;
  descricao: string;
  /** Janela de alerta de validade, em dias — curta para perecíveis. */
  janela: number;
  dica: string;
  operacoes: { nome: string; descricao: string; href: string }[];
};

/**
 * Página de setor perecível. Os números vêm dos produtos do departamento:
 * estoque, validade na janela do setor, perdas e o que é vendido a granel.
 */
export async function PaginaSetor({ cfg, sp }: { cfg: ConfigSetor; sp: Record<string, string | string[] | undefined> }) {
  const c = await contexto();
  if (!c.filial) return (<><CabecalhoPagina titulo={cfg.titulo} /><SemFilial /></>);

  const ate = somarDias(cfg.janela);
  const [produtos, ind, lotes, alerta, perdas] = await Promise.all([
    listarProdutos(c, { departamento: cfg.dep, apenasAtivos: true }, 5000),
    indicadores(c, cfg.dep),
    listarLotes(c, { departamento: cfg.dep }),
    listarLotes(c, { departamento: cfg.dep, ate }),
    perdasPorMotivo(c, 30, cfg.dep),
  ]);
  const ativos = produtos;
  const valor = lotes.reduce((s, l) => s + l.quantidade * (l.custo ?? 0), 0);
  const granel = ind.granel;
  const perdaTotal = perdas.reduce((s, x) => s + x.valor, 0);
  const opcoes = ativos.map((x) => ({ id: x.id, nome: x.nome, unidade: x.unidade, saldo: x.saldo }));

  return (
    <>
      <CabecalhoPagina
        titulo={cfg.titulo}
        destaque={cfg.destaque}
        descricao={cfg.descricao}
        acoes={
          <>
            {opcoes.length > 0 && <Modal gatilho="Registrar perda" titulo={`Perda — ${cfg.titulo}`} variante="secundario"><FormPerda produtos={opcoes} /></Modal>}
            {opcoes.length > 0 && <Modal gatilho="Lançar entrada" titulo={`Entrada — ${cfg.titulo}`}><FormEntrada produtos={opcoes} /></Modal>}
            {podeGerir(c) && <Modal gatilho="Novo produto" titulo={`Novo produto — ${cfg.titulo}`} variante={opcoes.length ? "secundario" : "primario"}><FormNovoProduto departamento={cfg.dep} /></Modal>}
          </>
        }
      />
      <GradeIndicadores>
        <Indicador rotulo="Produtos do setor" valor={ind.ativos} detalhe={`${granel} vendidos a granel (kg)`} icone={Package} href={`/produtos?departamento=${cfg.dep}`} />
        <Indicador rotulo="Estoque a custo" valor={moeda(valor)} icone={Scale} />
        <Indicador rotulo={`Vencendo em ${cfg.janela} dia(s)`} valor={alerta.length} detalhe="lotes, incluindo vencidos" tom={alerta.some((l) => (l.dias ?? 0) < 0) ? "critico" : alerta.length ? "atencao" : "bom"} icone={CalendarClock} />
        <Indicador rotulo="Perdas (30 dias)" valor={moeda(perdaTotal)} detalhe={`${perdas.reduce((s, x) => s + x.qtd, 0)} registro(s)`} tom={perdaTotal ? "atencao" : "neutro"} icone={Trash2} />
      </GradeIndicadores>

      {ativos.length === 0 ? (
        <div className="mt-6">
          <EstadoVazio
            icone={Package}
            titulo={`Nenhum produto em ${cfg.titulo}`}
            descricao={`Cadastre os produtos com o departamento “${cfg.titulo}” para acompanhar estoque, validade e perdas do setor.`}
            acao={<LinkBotao href={`/produtos?novo=1`} variante="primario">Cadastrar produto</LinkBotao>}
          />
        </div>
      ) : (
        <Grade2>
          <Card>
            <CardTitulo titulo="Lotes do setor" descricao="Ordem de validade — o que vence primeiro sai primeiro" />
            <Tabela legenda={`Lotes — ${cfg.titulo}`} linhas={lotes} colunas={colunasLote} chave={(l) => l.id} params={sp} caminho={`/${cfg.dep}`}
              vazio={<EstadoVazio titulo="Nenhum lote com saldo" descricao="Lance uma entrada para começar." />} />
          </Card>
          <div className="space-y-6">
            <Card>
              <CardTitulo titulo="Perdas por motivo" descricao="Últimos 30 dias, a custo" />
              {perdas.length ? <Ranking itens={perdas.map((x) => ({ rotulo: x.motivo, valor: x.valor, detalhe: `${x.qtd}x` }))} formatar={moeda} cor="var(--magenta)" />
                : <p className="py-4 text-center text-sm text-muted">Nenhuma perda registrada no período.</p>}
            </Card>
            <Operacoes itens={cfg.operacoes} />
            <Aviso>{cfg.dica}</Aviso>
          </div>
        </Grade2>
      )}
    </>
  );
}

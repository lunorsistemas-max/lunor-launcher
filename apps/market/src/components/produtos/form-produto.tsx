"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ImageUp } from "lucide-react";
import { salvarProdutoAcao } from "@/server/acoes-produtos";
import { DEPARTAMENTOS, ORIGENS, UNIDADES, UNIDADES_COMPRA, type DetalheProduto } from "@/domain/produtos";
import type { Categoria } from "@/domain/produtos";
import { Campo, Entrada, Enviar, FormAcao, Marcador, Selecao } from "@/components/ui/form";
import { cn } from "@/components/ui/basicos";
import { moeda, percentual } from "@/lib/formato";

type Fornecedor = { id: string; nome: string; cnpj: string };

const br = (n: number | undefined | null, casas = 2) =>
  n === undefined || n === null ? "" : n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: Math.max(casas, 3), useGrouping: false });
const lerNum = (v: string) => {
  const t = v.trim().replace(/\s/g, "");
  if (!t) return null;
  const n = Number(t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t);
  return Number.isFinite(n) ? n : null;
};

function Secao({ titulo, descricao, children }: { titulo: string; descricao?: string; children: ReactNode }) {
  return (
    <fieldset className="vidro brilho rounded-[18px] p-5">
      <legend className="sr-only">{titulo}</legend>
      <div className="mb-4">
        <h2 className="text-[15px] font-semibold text-text">{titulo}</h2>
        {descricao && <p className="mt-0.5 text-sm text-muted">{descricao}</p>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </fieldset>
  );
}

export function FormProduto({
  produto, categorias, fornecedores, custoMedio,
}: { produto?: DetalheProduto; categorias: Categoria[]; fornecedores: Fornecedor[]; custoMedio?: number | null }) {
  const p = produto;
  const [categoriaId, setCategoriaId] = useState(p?.categoriaId ?? "");
  const [unidade, setUnidade] = useState<string>(p?.unidade ?? "UN");
  const [pesavel, setPesavel] = useState(p?.pesavel ?? false);
  const [custoTxt, setCustoTxt] = useState(br(p?.custoReferencia, 2));
  const [precoTxt, setPrecoTxt] = useState(br(p?.precoVenda, 2));
  const [principal, setPrincipal] = useState(p?.fornecedorPrincipalId ?? "");
  const [preview, setPreview] = useState<string | null>(null);

  const subcategorias = useMemo(() => categorias.filter((c) => c.paiId && c.paiId === categoriaId), [categorias, categoriaId]);
  const raiz = categorias.filter((c) => !c.paiId);

  // Custo usado nas contas: médio dos lotes em estoque; sem lote, o custo de referência.
  const custoRef = lerNum(custoTxt);
  const custo = custoMedio ?? custoRef;
  const preco = lerNum(precoTxt);
  const margem = preco && custo !== null && custo !== undefined ? ((preco - custo) / preco) * 100 : null;
  const markup = preco && custo ? ((preco - custo) / custo) * 100 : null;

  const aplicarMargem = (m: number) => custo && m < 100 && setPrecoTxt(br(Math.round((custo / (1 - m / 100)) * 100) / 100));
  const aplicarMarkup = (mk: number) => custo && setPrecoTxt(br(Math.round(custo * (1 + mk / 100) * 100) / 100));

  return (
    <FormAcao acao={salvarProdutoAcao} manterAberto className="space-y-5">
      {(e) => {
        const err = e.campos ?? {};
        return (
          <>
            {p && <input type="hidden" name="id" value={p.id} />}

            <Secao titulo="Identificação" descricao="Como o produto é encontrado no caixa, na busca e nas notas">
              <Entrada rotulo="Nome do produto" name="nome" required maxLength={120} defaultValue={p?.nome} erro={err.nome} className="sm:col-span-2" placeholder="Ex.: Arroz tipo 1 5 kg" />
              <Entrada rotulo="Código interno" name="codigoInterno" defaultValue={p?.codigoInterno} erro={err.codigoInterno} ajuda="Seu código (SKU), único" maxLength={30} />
              <Entrada rotulo="Código de barras (EAN/GTIN)" name="codigoBarras" inputMode="numeric" defaultValue={p?.codigoBarras} erro={err.codigoBarras} ajuda="8, 12, 13 ou 14 dígitos" />
              <Campo rotulo="Códigos de barras adicionais" nome="codigosAdicionais" erro={err.codigosAdicionais} ajuda="Um por linha (ex.: caixa e unidade)">
                {(id, a) => (
                  <textarea id={id} name="codigosAdicionais" rows={2} {...a} defaultValue={p?.codigosAdicionais.join("\n")}
                    className="w-full rounded-xl border border-border-strong bg-[var(--campo-input)] px-3 py-2 text-sm text-text focus:border-accent focus:outline-none" />
                )}
              </Campo>
              <Entrada rotulo="Marca" name="marca" defaultValue={p?.marca} maxLength={80} />
              <Entrada rotulo="Fabricante" name="fabricante" defaultValue={p?.fabricante} maxLength={120} />
              <Campo rotulo="Descrição" nome="descricao" className="sm:col-span-2" erro={err.descricao}>
                {(id, a) => (
                  <textarea id={id} name="descricao" rows={3} maxLength={2000} {...a} defaultValue={p?.descricao}
                    className="w-full rounded-xl border border-border-strong bg-[var(--campo-input)] px-3 py-2 text-sm text-text focus:border-accent focus:outline-none" />
                )}
              </Campo>
              <div className="space-y-2">
                <span className="block text-sm font-medium text-text">Imagem</span>
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-border-strong p-3 hover:border-accent">
                  <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg bg-surface-3">
                    {preview ? (
                      // eslint-disable-next-line @next/next/no-img-element -- prévia local do arquivo escolhido
                      <img src={preview} alt="Prévia" className="size-full object-cover" />
                    ) : p?.temImagem ? (
                      // eslint-disable-next-line @next/next/no-img-element -- imagem servida pela rota protegida
                      <img src={`/produtos/${p.id}/imagem`} alt={p.nome} className="size-full object-cover" />
                    ) : (
                      <ImageUp className="size-5 text-subtle" />
                    )}
                  </span>
                  <span className="text-xs text-muted">JPG, PNG ou WEBP até 1 MB</span>
                  <input type="file" name="imagem" accept="image/jpeg,image/png,image/webp" className="sr-only"
                    onChange={(ev) => {
                      const f = ev.target.files?.[0];
                      setPreview(f ? URL.createObjectURL(f) : null);
                    }} />
                </label>
                {p?.temImagem && <Marcador rotulo="Remover imagem atual" name="removerImagem" />}
              </div>
            </Secao>

            <Secao titulo="Classificação" descricao="Departamento define o setor (açougue, padaria…); categoria e subcategoria organizam o catálogo">
              <Selecao rotulo="Departamento" name="departamento" defaultValue={p?.departamento ?? "mercearia"}
                opcoes={Object.entries(DEPARTAMENTOS).map(([valor, nome]) => ({ valor, nome }))} />
              <Selecao rotulo="Categoria" name="categoriaId" value={categoriaId} onChange={(ev) => setCategoriaId(ev.target.value)} erro={err.categoriaId}
                opcoes={[{ valor: "", nome: raiz.length ? "Sem categoria" : "Nenhuma categoria criada" }, ...raiz.map((c) => ({ valor: c.id, nome: c.nome }))]} />
              <Selecao key={categoriaId} rotulo="Subcategoria" name="subcategoriaId" defaultValue={p?.categoriaId === categoriaId ? p?.subcategoriaId ?? "" : ""}
                erro={err.subcategoriaId} disabled={!subcategorias.length}
                opcoes={[{ valor: "", nome: subcategorias.length ? "Sem subcategoria" : "—" }, ...subcategorias.map((c) => ({ valor: c.id, nome: c.nome }))]} />
            </Secao>

            <Secao titulo="Unidades e embalagem" descricao="Como você vende e como você compra">
              <Selecao rotulo="Unidade de venda" name="unidade" value={unidade} onChange={(ev) => setUnidade(ev.target.value)} erro={err.unidade}
                opcoes={UNIDADES.map((u) => ({ valor: u, nome: u }))} />
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-sm text-text">
                  <input type="checkbox" name="pesavel" checked={pesavel} className="size-4 accent-[var(--accent-strong)]"
                    onChange={(ev) => { setPesavel(ev.target.checked); if (ev.target.checked && unidade !== "KG" && unidade !== "G") setUnidade("KG"); }} />
                  Pesável (vendido na balança)
                </label>
              </div>
              <Entrada rotulo="Embalagem" name="embalagem" defaultValue={p?.embalagem} placeholder="Ex.: Fardo com 6" maxLength={60} />
              <Selecao rotulo="Unidade de compra" name="unidadeCompra" defaultValue={p?.unidadeCompra ?? ""}
                opcoes={[{ valor: "", nome: "Igual à de venda" }, ...UNIDADES_COMPRA.map((u) => ({ valor: u, nome: u }))]} />
              <Entrada rotulo="Fator de conversão" name="fatorCompra" inputMode="decimal" defaultValue={br(p?.fatorCompra ?? 1, 0)} erro={err.fatorCompra}
                ajuda="Unidades de venda em 1 unidade de compra (fardo com 6 = 6)" />
              <div className="grid grid-cols-2 gap-3">
                <Entrada rotulo="Peso (kg)" name="pesoKg" inputMode="decimal" defaultValue={br(p?.pesoKg, 3)} erro={err.pesoKg} />
                <Entrada rotulo="Volume (L)" name="volumeL" inputMode="decimal" defaultValue={br(p?.volumeL, 3)} erro={err.volumeL} />
              </div>
            </Secao>

            <Secao titulo="Custo e preço" descricao={custoMedio !== undefined && custoMedio !== null
              ? `Margem calculada sobre o custo médio dos lotes em estoque (${moeda(custoMedio)})`
              : "Sem lotes em estoque: margem calculada sobre o custo de aquisição informado"}>
              <Campo rotulo="Custo de aquisição (R$)" nome="custoReferencia" erro={err.custoReferencia} ajuda="Usado enquanto não houver lote com custo">
                {(id, a) => <input id={id} name="custoReferencia" inputMode="decimal" value={custoTxt} onChange={(ev) => setCustoTxt(ev.target.value)} {...a}
                  className="h-10 w-full rounded-xl border border-border-strong bg-[var(--campo-input)] px-3 text-sm text-text focus:border-accent focus:outline-none aria-[invalid=true]:border-danger" />}
              </Campo>
              <Campo rotulo="Preço de venda (R$)" nome="precoVenda" erro={err.precoVenda} ajuda="Sem preço, o item não vai ao PDV">
                {(id, a) => <input id={id} name="precoVenda" inputMode="decimal" value={precoTxt} onChange={(ev) => setPrecoTxt(ev.target.value)} {...a}
                  className="h-10 w-full rounded-xl border border-border-strong bg-[var(--campo-input)] px-3 text-sm text-text focus:border-accent focus:outline-none aria-[invalid=true]:border-danger" />}
              </Campo>
              <div className="grid grid-cols-2 gap-3 rounded-xl bg-surface-2 p-3" aria-live="polite">
                <div>
                  <p className="text-xs text-muted">Margem</p>
                  <p className={cn("text-lg font-semibold tabular-nums", margem !== null && margem < 0 ? "text-danger" : "text-text")}>{percentual(margem)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted">Markup</p>
                  <p className="text-lg font-semibold tabular-nums text-text">{percentual(markup)}</p>
                </div>
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <p className="mb-2 text-xs text-muted">Calcular o preço a partir de:</p>
                <div className="flex flex-wrap items-center gap-2">
                  <CalcPreco rotulo="Margem desejada (%)" desabilitado={!custo} aoAplicar={aplicarMargem} />
                  <CalcPreco rotulo="Markup desejado (%)" desabilitado={!custo} aoAplicar={aplicarMarkup} />
                </div>
              </div>
            </Secao>

            <Secao titulo="Estoque" descricao="Limites geram alertas de reposição e de excesso">
              <Entrada rotulo="Estoque mínimo" name="estoqueMinimo" inputMode="decimal" defaultValue={br(p?.estoqueMinimo, 0)} erro={err.estoqueMinimo} />
              <Entrada rotulo="Estoque máximo" name="estoqueMaximo" inputMode="decimal" defaultValue={br(p?.estoqueMaximo, 0)} erro={err.estoqueMaximo} />
              <div className="flex flex-col justify-end gap-2 pb-1">
                <Marcador rotulo="Controla validade (perecível)" name="controlaValidade" defaultChecked={p?.controlaValidade ?? true} />
                <Marcador rotulo="Controla lote" name="controlaLote" defaultChecked={p?.controlaLote ?? false} />
              </div>
            </Secao>

            <Secao titulo="Fornecedores" descricao={fornecedores.length ? "O principal aparece primeiro nas compras" : "Os fornecedores entram automaticamente ao importar uma NF-e"}>
              <Selecao rotulo="Fornecedor principal" name="fornecedorPrincipalId" value={principal} onChange={(ev) => setPrincipal(ev.target.value)}
                opcoes={[{ valor: "", nome: fornecedores.length ? "Nenhum" : "Nenhum fornecedor cadastrado" }, ...fornecedores.map((f) => ({ valor: f.id, nome: f.nome }))]} />
              {fornecedores.length > 1 && (
                <fieldset className="sm:col-span-2">
                  <legend className="mb-2 text-sm font-medium text-text">Fornecedores alternativos</legend>
                  <div className="grid max-h-40 gap-2 overflow-y-auto sm:grid-cols-2">
                    {fornecedores.filter((f) => f.id !== principal).map((f) => (
                      <label key={f.id} className="flex items-center gap-2 text-sm text-text">
                        <input type="checkbox" name="fornecedoresAlternativos" value={f.id} defaultChecked={p?.fornecedoresAlternativos.includes(f.id)} className="size-4 accent-[var(--accent-strong)]" />
                        <span className="truncate">{f.nome}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
            </Secao>

            <Secao titulo="Fiscal" descricao="Valide com o contador: as regras variam por estado">
              <Entrada rotulo="NCM" name="ncm" inputMode="numeric" maxLength={10} defaultValue={p?.ncm} erro={err.ncm} ajuda="8 dígitos" />
              <Entrada rotulo="CEST" name="cest" inputMode="numeric" maxLength={9} defaultValue={p?.cest} erro={err.cest} ajuda="Quando houver substituição tributária" />
              <Selecao rotulo="Origem da mercadoria" name="origem" defaultValue={p?.origem === undefined ? "" : String(p.origem)}
                opcoes={[{ valor: "", nome: "Não informada" }, ...Object.entries(ORIGENS).map(([valor, nome]) => ({ valor, nome }))]} />
              <Entrada rotulo="CFOP de venda" name="cfopVenda" inputMode="numeric" maxLength={4} defaultValue={p?.cfopVenda} erro={err.cfopVenda} placeholder="5102" />
              <Entrada rotulo="CST / CSOSN" name="cstIcms" inputMode="numeric" maxLength={3} defaultValue={p?.cstIcms} erro={err.cstIcms} />
              <Entrada rotulo="Alíquota de ICMS (%)" name="aliquotaIcms" inputMode="decimal" defaultValue={br(p?.aliquotaIcms, 2)} erro={err.aliquotaIcms} />
              <Campo rotulo="Observações fiscais" nome="obsFiscal" className="sm:col-span-2 lg:col-span-3">
                {(id, a) => <textarea id={id} name="obsFiscal" rows={2} maxLength={500} {...a} defaultValue={p?.obsFiscal}
                  className="w-full rounded-xl border border-border-strong bg-[var(--campo-input)] px-3 py-2 text-sm text-text focus:border-accent focus:outline-none" />}
              </Campo>
            </Secao>

            <div className="vidro-denso sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-[18px] px-4 py-3">
              <Marcador rotulo="Produto ativo (disponível para venda, compras e estoque)" name="ativo" defaultChecked={p?.ativo ?? true} />
              <Enviar>{p ? "Salvar alterações" : "Cadastrar produto"}</Enviar>
            </div>
          </>
        );
      }}
    </FormAcao>
  );
}

function CalcPreco({ rotulo, desabilitado, aoAplicar }: { rotulo: string; desabilitado: boolean; aoAplicar: (v: number) => void }) {
  const [v, setV] = useState("");
  return (
    <span className="inline-flex items-center gap-1.5">
      <label className="sr-only" htmlFor={rotulo}>{rotulo}</label>
      <input id={rotulo} value={v} onChange={(ev) => setV(ev.target.value)} placeholder={rotulo} inputMode="decimal" disabled={desabilitado}
        className="h-9 w-44 rounded-lg border border-border-strong bg-[var(--campo-input)] px-3 text-sm text-text disabled:opacity-50 focus:border-accent focus:outline-none" />
      <button type="button" disabled={desabilitado || lerNum(v) === null}
        onClick={() => { const n = lerNum(v); if (n !== null) aoAplicar(n); }}
        className="h-9 rounded-full bg-surface-3 px-3 text-sm text-text disabled:opacity-40 hover:bg-surface-2">
        Aplicar
      </button>
    </span>
  );
}

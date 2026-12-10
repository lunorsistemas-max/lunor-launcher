import { XMLParser } from "fast-xml-parser";
import { z } from "zod";
import type { Tx } from "@/db/types";
import { gtinValido } from "./produtos";
import { registrarEntrada } from "./estoque";

/** Valida a chave de acesso (44 dígitos, DV módulo 11). */
export function chaveNfeValida(chave: string): boolean {
  if (!/^\d{44}$/.test(chave)) return false;
  let soma = 0;
  let peso = 2;
  for (let i = 42; i >= 0; i--) {
    soma += Number(chave[i]) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  const resto = soma % 11;
  return (resto < 2 ? 0 : 11 - resto) === Number(chave[43]);
}

export type ItemNfe = {
  codigo: string;
  ean: string | null;
  descricao: string;
  ncm: string | null;
  cest: string | null;
  unidade: string;
  quantidade: string;
  valorUnitario: string;
  rastro: { lote: string; quantidade: string; validade: string | null }[];
};

export type NotaFiscal = {
  chave: string;
  numero: string;
  serie: string;
  emitidaEm: string;
  valorTotal: string;
  emitente: { cnpj: string; nome: string };
  /** CNPJ (ou CPF) de quem recebeu a nota. */
  destinatario: string | null;
  itens: ItemNfe[];
};

const TAMANHO_MAXIMO = 5 * 1024 * 1024;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  parseTagValue: false, // mantém tudo como texto: zeros à esquerda e decimais intactos
  processEntities: false,
  isArray: (nome) => nome === "det" || nome === "rastro",
});

type No = Record<string, unknown>;
const txt = (v: unknown): string | null => (v === undefined || v === null || v === "" ? null : String(v).trim());
const obrig = (v: unknown, campo: string): string => {
  const t = txt(v);
  if (t === null) throw new Error(`NF-e sem o campo ${campo}`);
  return t;
};

/** Lê o XML de uma NF-e (modelo 55, nfeProc ou NFe). Não grava nada. */
export function parseNfe(xml: string): NotaFiscal {
  if (xml.length > TAMANHO_MAXIMO) throw new Error("XML maior que 5 MB");
  if (/<!DOCTYPE/i.test(xml)) throw new Error("XML com DOCTYPE não é aceito");

  const raiz = parser.parse(xml) as No;
  const proc = raiz.nfeProc as No | undefined;
  const nfe = (proc?.NFe ?? raiz.NFe) as No | undefined;
  const inf = nfe?.infNFe as No | undefined;
  if (!inf) throw new Error("O arquivo não é uma NF-e válida");

  const chave = obrig(inf["@_Id"], "Id").replace(/^NFe/, "");
  if (!chaveNfeValida(chave)) throw new Error("Chave de acesso inválida");
  const chProt = txt(((proc?.protNFe as No)?.infProt as No)?.chNFe);
  if (chProt && chProt !== chave) throw new Error("Chave do protocolo diverge da chave da nota");

  const ide = inf.ide as No;
  const emit = inf.emit as No;
  const dest = inf.dest as No | undefined;
  const det = (inf.det as No[] | undefined) ?? [];
  if (!det.length) throw new Error("NF-e sem itens");

  const itens: ItemNfe[] = det.map((d, i) => {
    const p = d.prod as No;
    const ean = txt(p.cEAN);
    return {
      codigo: obrig(p.cProd, `cProd (item ${i + 1})`),
      ean: ean && gtinValido(ean) ? ean : null,
      descricao: obrig(p.xProd, `xProd (item ${i + 1})`),
      ncm: txt(p.NCM),
      cest: txt(p.CEST),
      unidade: obrig(p.uCom, `uCom (item ${i + 1})`),
      quantidade: obrig(p.qCom, `qCom (item ${i + 1})`),
      valorUnitario: obrig(p.vUnCom, `vUnCom (item ${i + 1})`),
      rastro: ((p.rastro as No[] | undefined) ?? []).map((r) => ({
        lote: obrig(r.nLote, "nLote"),
        quantidade: obrig(r.qLote, "qLote"),
        validade: txt(r.dVal),
      })),
    };
  });

  return {
    chave,
    numero: obrig(ide?.nNF, "nNF"),
    serie: obrig(ide?.serie, "serie"),
    emitidaEm: obrig(ide?.dhEmi ?? ide?.dEmi, "dhEmi"),
    valorTotal: obrig(((inf.total as No)?.ICMSTot as No)?.vNF, "vNF"),
    emitente: { cnpj: obrig(emit?.CNPJ, "CNPJ do emitente"), nome: obrig(emit?.xNome, "xNome do emitente") },
    destinatario: txt(dest?.CNPJ) ?? txt(dest?.CPF),
    itens,
  };
}

export class ItensSemCadastroError extends Error {
  constructor(public itens: Pick<ItemNfe, "codigo" | "ean" | "descricao" | "unidade">[]) {
    super(`${itens.length} item(ns) da nota sem produto vinculado`);
  }
}

export class DestinatarioDivergenteError extends Error {
  constructor(public destinatario: string, public filial: string) {
    super(`Esta NF-e foi emitida para o CNPJ ${destinatario}, que não é o CNPJ desta filial (${filial}).`);
  }
}

export class NotaJaImportadaError extends Error {
  constructor(public chave: string) {
    super(`A NF-e ${chave} já foi importada`);
  }
}

const Vinculo = z.object({ produtoId: z.uuid(), fator: z.number().positive().default(1) });

const Importacao = z.object({
  orgId: z.uuid(),
  filialId: z.uuid(),
  xml: z.string(),
  /** Código do produto no fornecedor -> nosso produto (e fator de conversão). */
  vinculos: z.record(z.string(), Vinculo).default({}),
});

/**
 * Importa uma NF-e de compra: fornecedor, compra, lotes (com lote/validade do
 * grupo rastro quando houver) e movimentações de entrada. Tudo ou nada.
 * Itens são casados por: vínculo informado → vínculo aprendido → código de barras.
 */
export async function importarCompra(tx: Tx, input: z.input<typeof Importacao>) {
  const d = Importacao.parse(input);
  const nota = parseNfe(d.xml);

  // A nota precisa ter sido emitida para esta filial (quando a filial tem CNPJ cadastrado).
  const [filial] = await tx.query<{ cnpj: string | null }>("select cnpj from filiais where id = $1 and org_id = $2", [d.filialId, d.orgId]);
  if (!filial) throw new Error("Filial não encontrada");
  if (filial.cnpj && nota.destinatario !== filial.cnpj) {
    throw new DestinatarioDivergenteError(nota.destinatario ?? "não informado", filial.cnpj);
  }

  const ja = await tx.query("select 1 from compras where org_id = $1 and chave_nfe = $2", [d.orgId, nota.chave]);
  if (ja.length) throw new NotaJaImportadaError(nota.chave);

  let [forn] = await tx.query<{ id: string }>(
    "select id from fornecedores where org_id = $1 and cnpj = $2",
    [d.orgId, nota.emitente.cnpj],
  );
  if (!forn) {
    [forn] = await tx.query<{ id: string }>(
      "insert into fornecedores (org_id, cnpj, nome) values ($1, $2, $3) returning id",
      [d.orgId, nota.emitente.cnpj, nota.emitente.nome],
    );
  }

  // Resolve cada item para um produto da organização.
  const resolvidos: { item: ItemNfe; produtoId: string; fator: string; controlaValidade: boolean; aprender: boolean }[] = [];
  const faltando: ItemNfe[] = [];
  for (const item of nota.itens) {
    let alvo: { produtoId: string; fator: string; aprender: boolean } | null = null;
    const informado = d.vinculos[item.codigo];
    if (informado) {
      alvo = { produtoId: informado.produtoId, fator: String(informado.fator), aprender: true };
    } else {
      const [aprendido] = await tx.query<{ produto_id: string; fator: string }>(
        "select produto_id, fator::text from produto_codigos_fornecedor where fornecedor_id = $1 and codigo = $2",
        [forn.id, item.codigo],
      );
      if (aprendido) alvo = { produtoId: aprendido.produto_id, fator: aprendido.fator, aprender: false };
      else if (item.ean) {
        const [porEan] = await tx.query<{ id: string }>(
          `select p.id from produtos p
            where p.org_id = $1 and p.ativo
              and (p.codigo_barras = $2 or exists (select 1 from produto_codigos pc where pc.org_id = p.org_id and pc.produto_id = p.id and pc.codigo = $2))
            limit 1`,
          [d.orgId, item.ean],
        );
        if (porEan) alvo = { produtoId: porEan.id, fator: "1", aprender: true };
      }
    }
    if (!alvo) {
      faltando.push(item);
      continue;
    }
    const [prod] = await tx.query<{ controla_validade: boolean }>(
      "select controla_validade from produtos where id = $1 and org_id = $2",
      [alvo.produtoId, d.orgId],
    );
    if (!prod) throw new Error(`Produto vinculado ao item ${item.codigo} não pertence a esta organização`);
    resolvidos.push({ item, ...alvo, controlaValidade: prod.controla_validade });
  }
  if (faltando.length) {
    throw new ItensSemCadastroError(
      faltando.map(({ codigo, ean, descricao, unidade }) => ({ codigo, ean, descricao, unidade })),
    );
  }

  let compra: { id: string };
  try {
    [compra] = await tx.query<{ id: string }>(
      `insert into compras (org_id, filial_id, fornecedor_id, chave_nfe, numero, serie, emitida_em, valor_total, user_id)
       values ($1, $2, $3, $4, $5, $6, $7, $8, app.user_id()) returning id`,
      [d.orgId, d.filialId, forn.id, nota.chave, nota.numero, nota.serie, nota.emitidaEm, nota.valorTotal],
    );
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new NotaJaImportadaError(nota.chave);
    throw e;
  }

  let lotes = 0;
  const semValidade: { codigo: string; descricao: string }[] = [];
  for (const r of resolvidos) {
    const [conv] = await tx.query<{ custo: string }>(
      "select round($1::numeric / $2::numeric, 4)::text as custo",
      [r.item.valorUnitario, r.fator],
    );
    const partes = r.item.rastro.length
      ? r.item.rastro
      : [{ lote: null as string | null, quantidade: r.item.quantidade, validade: null as string | null }];

    if (r.item.rastro.length) {
      const [{ ok }] = await tx.query<{ ok: boolean }>(
        "select (select sum(q::numeric) from unnest($1::text[]) q) = $2::numeric as ok",
        [r.item.rastro.map((x) => x.quantidade), r.item.quantidade],
      );
      if (!ok) throw new Error(`Item ${r.item.codigo}: soma dos lotes difere da quantidade da nota`);
    }
    if (r.controlaValidade && partes.some((p) => !p.validade)) {
      semValidade.push({ codigo: r.item.codigo, descricao: r.item.descricao });
    }

    for (const parte of partes) {
      const [{ q }] = await tx.query<{ q: string }>(
        "select round($1::numeric * $2::numeric, 3)::text as q",
        [parte.quantidade, r.fator],
      );
      await registrarEntrada(tx, {
        orgId: d.orgId,
        filialId: d.filialId,
        produtoId: r.produtoId,
        quantidade: q,
        lote: parte.lote ?? undefined,
        validade: parte.validade,
        custoUnitario: conv.custo,
        compraId: compra.id,
        referencia: `NF-e ${nota.numero}/${nota.serie}`,
      });
      lotes++;
    }

    if (r.aprender) {
      await tx.query(
        `insert into produto_codigos_fornecedor (org_id, fornecedor_id, codigo, produto_id, fator)
         values ($1, $2, $3, $4, $5) on conflict (fornecedor_id, codigo) do nothing`,
        [d.orgId, forn.id, r.item.codigo, r.produtoId, r.fator],
      );
    }
  }

  return { compraId: compra.id, fornecedorId: forn.id, lotes, semValidade };
}

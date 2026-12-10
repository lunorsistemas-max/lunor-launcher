"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ZodError } from "zod";
import { comoUsuario, contexto, podeGerir } from "./contexto";
import type { Estado } from "./acoes";
import {
  ajustar, baixar, criarLocal, EstoqueInsuficienteError, liberarReserva, registrarEntrada, reservar, salvarConfig, transferir,
} from "@/domain/estoque";
import {
  abrirInventario, aprovarInventario, avancarInventario, cancelarInventario, marcarAjuste, registrarContagem,
} from "@/domain/inventario";
import { buscarPorCodigo } from "@/domain/produtos";

const MENSAGENS: [RegExp, string][] = [
  [/^sem acesso a esta filial$/, "Você não tem acesso a esta loja."],
  [/^só dono ou gerente/, "Seu perfil não tem permissão para esta ação."],
  [/^(esta movimentação exige motivo|devolução exige motivo|ajuste exige motivo)$/, "Informe o motivo."],
  [/^quantidade inválida$/, "Quantidade inválida (maior que zero, até 3 casas)."],
  [/^local de (destino|origem) inválido$/, "Escolha um local válido."],
  [/^origem e destino são o mesmo local$/, "Origem e destino são o mesmo local."],
  [/^inventário não está em contagem$/, "Este inventário não está mais em contagem."],
  [/^produto fora da lista deste inventário$/, "Este produto não faz parte deste inventário."],
  [/^produto não encontrado$/, "Produto não encontrado ou inativo."],
  [/^o inventário não pode avançar desta etapa$/, "O inventário não pode avançar desta etapa."],
  [/^o inventário precisa estar em revisão para aprovar$/, "O inventário precisa estar em revisão para aprovar."],
  [/^ajustes só na revisão$/, "Os ajustes só podem ser marcados na revisão."],
  [/^Inventário não pode ser cancelado nesta etapa$/, "Este inventário não pode mais ser cancelado."],
  [/^o prazo crítico deve ser menor ou igual ao de alerta$/, "O prazo crítico deve ser menor ou igual ao de alerta."],
];

function erro(e: unknown): Estado {
  if (e instanceof EstoqueInsuficienteError) return { erro: e.message };
  if (e instanceof ZodError) {
    const campos: Record<string, string> = {};
    for (const i of e.issues) campos[String(i.path[0] ?? "geral")] = i.message;
    return { erro: "Revise os campos destacados.", campos };
  }
  const err = e as { code?: string; message?: string };
  if (err.code === "23505") return { erro: "Já existe um local com esse nome nesta loja." };
  if (err.code === "23514") return { erro: "Algum valor está fora do formato aceito." };
  const m = MENSAGENS.find(([r]) => r.test(err.message ?? ""));
  if (m) return { erro: m[1] };
  if (err.code === "42501") return { erro: "Seu perfil não tem permissão para esta ação." };
  console.error("[estoque] erro inesperado", err.code ?? "sem código");
  return { erro: "Não foi possível concluir. Tente novamente." };
}

const t = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" && v.trim() !== "" ? v.trim() : undefined;
};
const num = (fd: FormData, k: string) => {
  const v = t(fd, k);
  if (v === undefined) return undefined;
  const n = Number(v.includes(",") ? v.replace(/\./g, "").replace(",", ".") : v);
  return Number.isFinite(n) ? n : NaN;
};

type TipoMovimentacao =
  | "entrada" | "saida" | "transferencia" | "ajuste" | "perda" | "avaria" | "devolucao_cliente" | "devolucao_fornecedor"
  | "consumo" | "reserva" | "liberacao";

/** Uma ação para todas as movimentações manuais; o domínio valida cada tipo. */
export async function registrarMovimentacao(_: Estado, fd: FormData): Promise<Estado> {
  const c = await contexto();
  if (!c.filial) return { erro: "Cadastre uma filial primeiro." };
  const base = { orgId: c.org.id, filialId: c.filial.id, produtoId: t(fd, "produtoId") ?? "" };
  const tipo = t(fd, "tipo") as TipoMovimentacao | undefined;
  const quantidade = num(fd, "quantidade") ?? 0;
  const motivo = t(fd, "motivo");
  const documento = t(fd, "documento");
  const localId = t(fd, "localId");
  if (!base.produtoId) return { erro: "Escolha o produto.", campos: { produtoId: "Obrigatório" } };
  try {
    await comoUsuario(async (tx) => {
      switch (tipo) {
        case "entrada":
        case "devolucao_cliente":
          await registrarEntrada(tx, {
            ...base, quantidade, tipo: tipo === "entrada" ? "entrada" : "devolucao", motivo, documento, localId,
            lote: t(fd, "lote"), validade: t(fd, "validade") ?? null, fabricacao: t(fd, "fabricacao") ?? null,
            custoUnitario: num(fd, "custoUnitario"), fornecedorId: t(fd, "fornecedorId"), endereco: t(fd, "endereco"),
            referencia: tipo === "entrada" ? "entrada manual" : "devolução de cliente",
          });
          break;
        case "saida": case "perda": case "avaria": case "consumo": case "devolucao_fornecedor":
          await baixar(tx, {
            ...base, quantidade, tipo: tipo === "devolucao_fornecedor" ? "devolucao" : tipo, motivo, documento, localId,
            loteId: t(fd, "loteId"),
          });
          break;
        case "transferencia": {
          const [filialDestinoId, localDestinoId] = (t(fd, "destino") ?? "|").split("|");
          if (!localDestinoId) throw new Error("local de destino inválido");
          await transferir(tx, { ...base, quantidade, localOrigemId: localId, filialDestinoId, localDestinoId, motivo, documento });
          break;
        }
        case "ajuste": {
          const sentido = t(fd, "sentido") === "falta" ? -1 : 1;
          await ajustar(tx, { ...base, delta: sentido * quantidade, motivo: motivo ?? "", referencia: documento, localId });
          break;
        }
        case "reserva":
          await reservar(tx, { ...base, quantidade, motivo, documento });
          break;
        case "liberacao":
          await liberarReserva(tx, { ...base, quantidade, motivo, documento });
          break;
        default:
          throw new Error("tipo inválido");
      }
    });
  } catch (e) {
    if ((e as Error).message === "tipo inválido") return { erro: "Escolha o tipo de movimentação." };
    return erro(e);
  }
  revalidatePath("/", "layout");
  return { ok: true, mensagem: "Movimentação registrada no livro de estoque." };
}

export async function criarLocalAcao(_: Estado, fd: FormData): Promise<Estado> {
  const c = await contexto();
  if (!c.filial) return { erro: "Cadastre uma filial primeiro." };
  if (!podeGerir(c)) return { erro: "Só dono ou gerente cria locais." };
  const filialId = c.filial.id;
  try {
    await comoUsuario((tx) => criarLocal(tx, c.org.id, filialId, t(fd, "nome") ?? "", t(fd, "tipo") ?? "deposito"));
  } catch (e) {
    return erro(e);
  }
  revalidatePath("/estoque", "layout");
  return { ok: true, mensagem: "Local criado." };
}

export async function salvarConfigAcao(_: Estado, fd: FormData): Promise<Estado> {
  const c = await contexto();
  if (!podeGerir(c)) return { erro: "Só dono ou gerente configura alertas." };
  try {
    await comoUsuario((tx) =>
      salvarConfig(tx, c.org.id, { diasAlerta: num(fd, "diasAlerta") ?? 7, diasCritico: num(fd, "diasCritico") ?? 3, diasParado: num(fd, "diasParado") ?? 60 }),
    );
  } catch (e) {
    return erro(e);
  }
  revalidatePath("/", "layout");
  return { ok: true, mensagem: "Alertas atualizados." };
}

// -------------------------------------------------------------- inventário

export async function abrirInventarioAcao(_: Estado, fd: FormData): Promise<Estado> {
  const c = await contexto();
  if (!c.filial) return { erro: "Cadastre uma filial primeiro." };
  if (!podeGerir(c)) return { erro: "Só dono ou gerente abre inventário." };
  const filialId = c.filial.id;
  let id: string;
  try {
    id = await comoUsuario((tx) =>
      abrirInventario(tx, {
        orgId: c.org.id, filialId,
        tipo: t(fd, "tipo") === "rotativo" ? "rotativo" : "geral",
        departamentos: fd.getAll("departamentos").filter((v): v is string => typeof v === "string") as never,
        categorias: fd.getAll("categorias").filter((v): v is string => typeof v === "string" && v !== ""),
        cega: fd.get("cega") === "on",
        segundaContagem: fd.get("segundaContagem") === "on",
        limite: num(fd, "limite") ?? 30,
        observacao: t(fd, "observacao"),
      }),
    );
  } catch (e) {
    return erro(e);
  }
  revalidatePath("/estoque", "layout");
  redirect(`/estoque/inventarios/${id}`);
}

export type ResultadoContagem = { erro?: string; produto?: string; unidade?: string; total?: number; produtoId?: string };

/** Conta um item pelo código lido (câmera/leitor) ou pelo id do produto. */
export async function contarAcao(inventarioId: string, codigoOuId: string, quantidade: number, somar: boolean): Promise<ResultadoContagem> {
  const c = await contexto();
  try {
    return await comoUsuario(async (tx) => {
      let produtoId = /^[0-9a-f-]{36}$/i.test(codigoOuId) ? codigoOuId : null;
      let nome = "", unidade = "";
      if (!produtoId) {
        const p = await buscarPorCodigo(tx, c.org.id, codigoOuId);
        if (!p) throw new Error("produto não encontrado");
        produtoId = p.id;
        nome = p.nome;
        unidade = p.unidade;
      }
      const total = await registrarContagem(tx, inventarioId, produtoId, quantidade, somar);
      if (!nome) {
        const [p] = await tx.query<{ nome: string; unidade: string }>("select nome, unidade from produtos where id = $1", [produtoId]);
        nome = p?.nome ?? "";
        unidade = p?.unidade ?? "";
      }
      return { produto: nome, unidade, total, produtoId };
    });
  } catch (e) {
    return { erro: erro(e).erro };
  } finally {
    revalidatePath(`/estoque/inventarios/${inventarioId}`);
  }
}

async function acaoInventario(inventarioId: string, fn: (tx: Parameters<Parameters<typeof comoUsuario>[0]>[0]) => Promise<string>): Promise<Estado> {
  try {
    const mensagem = await comoUsuario(fn);
    revalidatePath("/", "layout");
    return { ok: true, mensagem };
  } catch (e) {
    return erro(e);
  } finally {
    revalidatePath(`/estoque/inventarios/${inventarioId}`);
  }
}

export async function avancarInventarioAcao(id: string) {
  return acaoInventario(id, async (tx) => {
    const s = await avancarInventario(tx, id);
    return s === "segunda_contagem" ? "Itens divergentes liberados para a segunda contagem." : "Contagem encerrada. Revise e aprove os ajustes.";
  });
}

export async function marcarAjusteAcao(id: string, produtoId: string, ajustar: boolean) {
  return acaoInventario(id, async (tx) => {
    await marcarAjuste(tx, id, produtoId, ajustar);
    return ajustar ? "Ajuste incluído." : "Ajuste excluído da aprovação.";
  });
}

export async function aprovarInventarioAcao(id: string, zerarNaoContados: boolean) {
  return acaoInventario(id, async (tx) => {
    const n = await aprovarInventario(tx, id, zerarNaoContados);
    return n ? `Inventário aprovado: ${n} produto(s) ajustado(s) no estoque.` : "Inventário aprovado sem diferenças a ajustar.";
  });
}

export async function cancelarInventarioAcao(id: string) {
  return acaoInventario(id, async (tx) => {
    await cancelarInventario(tx, id);
    return "Inventário cancelado. O estoque não foi alterado.";
  });
}

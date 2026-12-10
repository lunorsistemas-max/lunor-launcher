import { getDb } from "@/server/db";

/**
 * Verificação de saúde: confirma que o servidor conecta no banco e consegue
 * assumir o papel restrito. Não expõe dados nem mensagens internas.
 */
export async function GET() {
  const inicio = Date.now();
  try {
    const db = await getDb();
    await db.transaction(async (tx) => {
      await tx.query("set local role lunor_app");
      await tx.query("select 1 from organizacoes limit 1");
    });
    return Response.json({ ok: true, banco: "ok", ms: Date.now() - inicio }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    const codigo = (e as { code?: string }).code ?? "desconhecido";
    console.error("[saude] falha no banco:", codigo);
    return Response.json({ ok: false, banco: "erro", codigo }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

import { comoUsuario, contexto } from "@/server/contexto";

/** Serve a imagem do produto só para quem pertence à organização (RLS). */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response(null, { status: 404 });
  const c = await contexto();
  const [img] = await comoUsuario((tx) =>
    tx.query<{ mime: string; dados: Uint8Array }>("select mime, dados from produto_imagens where produto_id = $1 and org_id = $2", [id, c.org.id]),
  );
  if (!img) return new Response(null, { status: 404 });
  return new Response(Buffer.from(img.dados), {
    headers: {
      "Content-Type": img.mime,
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}

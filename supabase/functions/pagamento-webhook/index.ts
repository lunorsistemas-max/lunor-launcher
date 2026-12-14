// COM-003: recebe eventos de pagamento (Pix/cartão/boleto) e concilia a fatura.
// Autenticação: assinatura HMAC-SHA256 do corpo no cabeçalho "x-assinatura",
// com o segredo PAGAMENTO_WEBHOOK_SEGREDO (definido no painel do Supabase).
// Corpo esperado (o adaptador do gateway converte para este formato):
// { "provedor": "pix", "evento_id": "...", "tipo": "pago", "referencia": "<id ou referência da fatura>", "valor_centavos": 49999 }
import { createClient } from "jsr:@supabase/supabase-js@2";

const enc = new TextEncoder();
async function hmac(segredo: string, corpo: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const s = new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(corpo)));
  return [...s].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function iguais(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("use POST", { status: 405 });
  const segredo = Deno.env.get("PAGAMENTO_WEBHOOK_SEGREDO");
  if (!segredo) return new Response("webhook não configurado", { status: 503 });
  const corpo = await req.text();
  if (corpo.length > 64_000) return new Response("corpo grande demais", { status: 413 });
  const assinatura = (req.headers.get("x-assinatura") || "").toLowerCase();
  if (!iguais(assinatura, await hmac(segredo, corpo))) return new Response("assinatura inválida", { status: 401 });
  let e: Record<string, unknown>;
  try { e = JSON.parse(corpo); } catch { return new Response("json inválido", { status: 400 }); }
  const { provedor, evento_id, tipo, referencia, valor_centavos } = e as Record<string, string | number>;
  if (!provedor || !evento_id || !tipo || !referencia || !Number.isInteger(valor_centavos)) return new Response("campos obrigatórios ausentes", { status: 400 });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data, error } = await sb.rpc("pagamento_registrar_evento", {
    p_provedor: String(provedor), p_evento_id: String(evento_id), p_tipo: String(tipo),
    p_referencia: String(referencia), p_valor_centavos: valor_centavos, p_payload: e,
  });
  if (error) return new Response("erro ao registrar", { status: 500 });
  return Response.json({ resultado: data });
});

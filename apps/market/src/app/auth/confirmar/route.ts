import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { supabaseServidor } from "@/server/auth";

/** Só caminhos internos (evita redirecionamento para sites de terceiros). */
function destinoSeguro(v: string | null) {
  return v && v.startsWith("/") && !v.startsWith("//") && !v.includes("\\") ? v : "/visao-geral";
}

/**
 * Retorno dos links enviados por e-mail (confirmação de conta e nova senha).
 * Aceita o fluxo PKCE (?code=) e o de token (?token_hash=&type=).
 */
export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  const proximo = destinoSeguro(url.searchParams.get("proximo"));
  const sb = await supabaseServidor();

  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const tipo = url.searchParams.get("type") as EmailOtpType | null;

  const { error } = code
    ? await sb.auth.exchangeCodeForSession(code)
    : tokenHash && tipo
      ? await sb.auth.verifyOtp({ token_hash: tokenHash, type: tipo })
      : { error: new Error("link sem código") };

  const destino = error ? "/login?erro=link" : tipo === "recovery" ? "/redefinir-senha" : proximo;
  return NextResponse.redirect(new URL(destino, url.origin));
}

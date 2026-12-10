import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createServerClient } from "@supabase/ssr";

export type Usuario = { id: string; email: string };

export const DEV_COOKIE = "lm_dev_user";

export function supabaseConfigurado() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}

/** Login local só existe em desenvolvimento e quando o Supabase não está configurado. */
export function loginLocalPermitido() {
  return !supabaseConfigurado() && process.env.NODE_ENV !== "production";
}

export async function supabaseServidor() {
  const store = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => store.getAll(),
        setAll: (lista) => {
          try {
            lista.forEach(({ name, value, options }) => store.set(name, value, options));
          } catch {
            // Chamado de Server Component: o proxy renova a sessão.
          }
        },
      },
    },
  );
}

/** Usuário autenticado, verificado no servidor (uma vez por requisição). */
export const usuarioAtual = cache(async (): Promise<Usuario | null> => {
  if (supabaseConfigurado()) {
    const sb = await supabaseServidor();
    const { data } = await sb.auth.getUser(); // valida o token no Supabase Auth
    return data.user ? { id: data.user.id, email: data.user.email ?? "" } : null;
  }
  if (!loginLocalPermitido()) return null;
  const bruto = (await cookies()).get(DEV_COOKIE)?.value;
  if (!bruto) return null;
  try {
    const u = JSON.parse(bruto) as Usuario;
    return /^[0-9a-f-]{36}$/i.test(u.id) ? u : null;
  } catch {
    return null;
  }
});

export async function exigirUsuario(): Promise<Usuario> {
  const u = await usuarioAtual();
  if (!u) redirect("/login");
  return u;
}

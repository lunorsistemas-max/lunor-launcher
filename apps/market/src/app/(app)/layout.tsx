import { cookies } from "next/headers";
import { AppShell } from "@/components/shell/app-shell";
import { contexto } from "@/server/contexto";
import { notificacoes } from "@/server/consultas";
import { lerPrefs, PREFS_COOKIE } from "@/lib/preferencias";

export default async function LayoutApp({ children }: LayoutProps<"/">) {
  const c = await contexto();
  const [avisos, store] = await Promise.all([notificacoes(c), cookies()]);
  return (
    <AppShell
      prefs={lerPrefs(store.get(PREFS_COOKIE)?.value)}
      notificacoes={avisos}
      dados={{
        email: c.usuario.email,
        papel: c.org.papel,
        orgs: c.orgs.map((o) => ({ id: o.id, nome: o.nome })),
        org: { id: c.org.id, nome: c.org.nome },
        filiais: c.filiais,
        filial: c.filial,
      }}
    >
      {children}
    </AppShell>
  );
}

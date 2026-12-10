export const PREFS_COOKIE = "lm_prefs";

export type Preferencias = {
  tema: "escuro" | "claro" | "sistema";
  densidade: "confortavel" | "compacta";
  menuRecolhido: boolean;
};

export function normalizarPrefs(p: Partial<Record<keyof Preferencias, unknown>>): Preferencias {
  return {
    tema: p.tema === "claro" || p.tema === "sistema" ? p.tema : "escuro",
    densidade: p.densidade === "compacta" ? "compacta" : "confortavel",
    menuRecolhido: p.menuRecolhido === true,
  };
}

export function lerPrefs(bruto: string | undefined): Preferencias {
  try {
    return normalizarPrefs(JSON.parse(bruto ?? "{}"));
  } catch {
    return normalizarPrefs({});
  }
}

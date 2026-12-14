# Código unificado da Lunor

Decisão do Gabriel em 10/12/2026: todo o código da Lunor fica **neste repositório**,
e toda versão sai **daqui**, sem precisar abrir o Launcher para publicar.

## Onde fica cada coisa

| Pasta | O que é |
|---|---|
| `cmd/`, `internal/`, `web/` | Lunor Launcher (Go, Windows e Mac) |
| `apps/rms` | Lunor RMS (inclui o modo Pier 8 em `marcas/pier8.json`) |
| `apps/equality` | Lunor Equality |
| `apps/<id>` | Próximos apps (Finance, Market, Properties, Logistics) |
| `modelo-app/` | Base obrigatória de todo app novo |
| `publicar/` | Script que empacota, cifra e publica (`.lcx`) |
| `.github/workflows/publicar-apps.yml` | Publicação automática |

## Versões

Todas zeradas em **3.0.0** em 10/12/2026. Daqui em diante:
- correção: `3.0.1`, `3.0.2`…
- função nova: `3.1.0`, `3.2.0`…

A versão de cada app fica em `apps/<id>/lunor.json`. Mudou a versão e juntou na `main` → sai a atualização.

## Como uma atualização sai

1. Mudança em `apps/<id>` + versão nova em `apps/<id>/lunor.json`, num branch.
2. PR: o GitHub abre o pacote que está no ar e lista o que muda (nada é publicado).
3. Juntou na `main`: backup do pacote atual em `apps/backups/`, publica o novo `<id>.lcx` e atualiza `apps.versao` no Supabase.
4. O Launcher vê a versão nova e atualiza o app.

Único segredo necessário: `SUPABASE_SERVICE_ROLE_KEY` (Settings → Secrets and variables → Actions).
A chave de cada app já está na tabela `chaves` do Supabase; ela nunca entra no código.

## Origem do código (10/12/2026)

- `apps/rms`: artifact "Prévia Pier 8 RMS" (01/12), sem o trecho que simulava o login da prévia.
- `apps/equality`: `Lunor Equality.html` 1.2.0 enviado pelo Gabriel.
- Antes de publicar, rodar "Run workflow" e conferir que cada app sai **idêntico** ao que está no ar.
  Se aparecer diferença, ela é investigada antes, nunca publicada às cegas.

## Builds antigos do Launcher (não distribuir)

| sha256 (início) | O que é |
|---|---|
| `873034` | 1.5.0 |
| `bfec9c` | 1.8.0 + Logistics |
| `523f51` | 1.8.0 + Logistics, com nome errado de "2.0.0" |
| `4be15c` / `bca31c` | 1.9.0 Windows / Mac |
| `ad908c` | "2.0.0-win" sem LEIA-ME, origem desconhecida |
| `b6e527` | 2.0.0 (Properties 4.0 + Logistics): candidato a base do 3.0.0 |

## Apps fora do canal .lcx (10/12/2026)
| App | Origem exata | Canal |
|---|---|---|
| `apps/market` | código-fonte do deploy de produção Vercel `dpl_4wmF8ux88EXSnEvCKYNFu2YEczQ9` (projeto lunor-market) | `vercel` (publica pela Vercel, não pelo workflow) |
| `apps/properties` | página extraída byte a byte do Launcher 2.0.0 real (sha256 b6e527…) | `launcher-embutido` |
| `apps/logistics` | build Vite idêntico (15/15 arquivos) ao embutido no Launcher 2.0.0 | `launcher-embutido` |
| `apps/nexus` | protótipo Lunor Nexus (CRM de seguros e crédito), mesma página de `web/apps/launcher/nexus/`, com Manrope local em `_comum/fontes` | `launcher-embutido` |

O campo `canal` no `lunor.json` faz o `publicar.mjs` ignorar esses apps.

## Versões oficiais (13/12/2026)
Fonte da verdade: `lunor.json` de cada app e `Versao` em `internal/config/config.go`.
Os números antigos (Properties 4.0/4.1, Logistics 1.0.0/1.8.0, painel 1.9.0) são históricos.

| Item | Versão |
|---|---|
| Lunor Launcher | 3.0.2 (3.0.1 = PR do Properties 4.1) |
| Finance | 3.1.0 |
| Properties, Logistics, RMS, Equality, Market, Nexus | 3.0.0 |

# Lunor Launcher — fonte única e imutável

> **Regra-mãe (decisão do Gabriel, 2026-11-23):**
> Este repositório, **`lunorsistemas-max/lunor-launcher`**, é o **arquivo mãe**: a
> **única** fonte oficial do Lunor Launcher. Existiam várias pastas com launchers
> em versões diferentes espalhadas — elas estão **obsoletas**.
>
> - **Nunca** criar outro projeto, pasta ou "nova versão" do launcher fora daqui.
> - **Só se atualiza este repositório.** Toda mudança entra aqui (branch → PR),
>   e o build sai sempre deste código (`scripts/build.sh`).
> - O que muda com o tempo (apps, versões, liberações, planos, Market, etc.) vem
>   do **Supabase**, não de cópias do launcher. O launcher é genérico e lê do banco.
> - Releases do launcher são publicados pela tabela `launcher` + bucket `launcher`
>   (um `.exe`/binário por versão, com `so`, `sha256` e `assinatura`), consumidos
>   pelo auto-update. Não distribuir cópias soltas por fora.

Esta regra está registrada em 4 lugares: **memória (este arquivo)**, **GitHub
(este repositório)**, **Supabase (`config.launcher_fonte_oficial`)** e **Lunor OS
(painel, em decisões)**.

## Estrutura
- `cmd/launcher` — entrada do programa (Go, sem CGO; compila Windows e Mac).
- `internal/` — servidor local, Supabase, cripto `.lcx`, cofre por SO, update assinado, browser.
- `web/apps/` — front-end embutido (telas). `_extraido/` é referência histórica.
- `docs/` — auditoria, assinatura/release.
- `scripts/build.sh` — build oficial (Windows + Mac).

## Processo
- Branch novo para mudanças, nunca commit direto no `main`; abrir PR.
- Nada de segredos no código. Chave privada de assinatura (ed25519) fica **offline** com o Gabriel.
- Rodar `go test ./...` e `go vet ./...` antes de entregar.

## Código unificado (10/12/2026)
Todos os apps também moram aqui, em `apps/<id>`; app novo nasce de `modelo-app/`.
Versões zeradas em 3.0.0. Publicação só pelo workflow `publicar-apps` (ver `docs/UNIFICACAO.md`).
Antes de publicar um app, comparar com o pacote no ar (`publicar.mjs verificar`).

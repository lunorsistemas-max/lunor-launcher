# Lunor Launcher

**Fonte única e imutável do Lunor Launcher.** Este repositório é o *arquivo mãe*:
toda mudança do launcher acontece **aqui**, e nenhuma outra pasta/cópia/versão do
launcher deve ser criada ou distribuída por fora. Detalhes e regras em
[`CLAUDE.md`](CLAUDE.md).

O launcher (Go, Windows + Mac) reúne os sistemas Lunor — Finance, RMS, Equality e
Market — num só lugar: login (Supabase), instalação e abertura dos sistemas,
auto-atualização dos apps e do próprio launcher (assinada), e checkout.

## Build
```bash
./scripts/build.sh      # gera dist/ (Windows .exe + binário do Mac)
```

## Documentação
- [`docs/AUDITORIA.md`](docs/AUDITORIA.md) — auditoria de segurança e status.
- [`docs/ASSINATURA-E-RELEASE.md`](docs/ASSINATURA-E-RELEASE.md) — assinatura, releases e auto-update.
- [`CLAUDE.md`](CLAUDE.md) — regra-mãe, estrutura e processo.

# Matriz de compatibilidade — Lunor Launcher 3.8.6

| Item | Suporte declarado | Base | Testado em máquina real? |
|---|---|---|---|
| Windows 10 64-bit (22H2) | Sim | Go 1.24 exige Windows 10+ | Não |
| Windows 11 64-bit | Sim | idem | Não |
| Windows 7/8/8.1 | **Não** | Go 1.21+ não roda | — |
| Windows 32-bit / ARM64 | **Não** (ARM64 só via emulação x64, não testado) | build só amd64 | Não |
| macOS (Apple Silicon e Intel) | Build existe | `scripts/build.sh` | Não |
| Navegador da janela | Edge/Chrome instalado (modo app) | `internal/browser` | Não |
| Internet | Necessária para login, instalar e atualizar; apps embutidos abrem offline | — | Não |
| Disco | ~30 MB do Launcher + apps + backups | — | Não |

Apps embutidos: Properties 4.1.0, Logistics 3.0.0, Nexus 3.0.0 (versionados à parte do Launcher).

# SBOM — Lunor Launcher 3.8.6

Gerado em 19/12/2026 a partir do código-fonte (não do binário).

## Go (binário)
- Toolchain: Go 1.24 (`go.mod`), CGO_ENABLED=0.
- Dependências externas de módulo: **nenhuma** (`go list -m all` lista só o próprio módulo). Apenas biblioteca padrão.

## Recursos web embutidos (`web/apps`)
| Componente | Arquivo | Versão detectada | Licença |
|---|---|---|---|
| supabase-js | launcher/vendor/supabase.js | 2.65.0 (strings internas) | MIT |
| three.js | launcher/three.min.js | não detectada no arquivo | MIT |
| Tesseract.js + tesseract-core (WASM) | logistics/ocr/* | não detectada no arquivo | Apache-2.0 |
| PDF.js | logistics/assets/pdf-*.js | não detectada no arquivo | Apache-2.0 |
| qrcode | launcher/qrcode.min.js | não detectada | MIT |
| Fontes Geist / Geist Mono | _comum/fontes | — | SIL OFL 1.1 |
| Instrument Serif | _comum/fontes | — | SIL OFL 1.1 |

## Pendências
- Versões "não detectadas" precisam ser fixadas pelo `package.json` de cada app em `apps/<id>` e conferidas contra CVEs (npm audit / osv-scanner).
- Gerar CycloneDX formal no pipeline de release.

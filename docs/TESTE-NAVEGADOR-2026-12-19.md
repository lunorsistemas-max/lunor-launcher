# Teste automatizado no navegador — apps embutidos (19/12/2026)

Ambiente: Chromium (Playwright) em Linux, servidor estático com os arquivos de `web/apps`. **Não é Windows** e não passa pelo servidor Go (rota `_segredo` dá 404 esperado).

| App | Carga (1366/1024 px) | Heap JS | Erros de console | Rolagem horizontal | lang | Imagens sem alt | Botões sem nome | Campos sem rótulo | Foco visível em 15 Tabs |
|---|---|---|---|---|---|---|---|---|---|
| Properties 4.1.0 | 276 / 89 ms | 10 MB | só `_segredo` 404 | não | pt-BR | 0 | 0 | 0 | 15/15 |
| Logistics 3.0.0 | 133 / 156 ms | 18–22 MB | 0 | não | pt-BR | 0 | 0 | 0 | 15/15 |
| Nexus 3.0.0 | 68 / 51 ms | 10 MB | 0 | não | pt-BR | 0 | 0 | 0 | 15/15 |

Os três renderizam completos (capturas conferidas). Movimento reduzido ativado no teste sem quebra.
Falta: repetir no Windows 10/11 com WebView/Edge, leitores de tela reais (NVDA), DPI 125–200%.

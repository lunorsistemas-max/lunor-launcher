# Logistics — lote do audit independente

O código-fonte do Logistics não está neste repositório: só o build (Vite) em `web/apps/launcher/logistics` e `apps/logistics`.
Por isso não dá para mudar a lógica com segurança. Verifiquei no build que as funções do lote já existem:
medidas estimadas marcadas para conferência (LOG-001), validador de carga com regras próprias (002), limites por eixo (003),
ordem de descarregamento sem remanejar (004), comprovantes (006), custo e margem por viagem (007), validades de motorista/veículo (009),
manifesto e cubagem (011), modo offline com sincronização (012), hash SHA-256 e integridade (013), rotas (014), backup (015), indicadores (016).
LOG-008 e LOG-010 foram verificados só pela presença de cadastro e eventos.

Novo neste lote: o kit comum de interface (`lunor-ui.js`) entrou no Logistics, com `integridade.json` recalculado. Paleta neutra mantida.
Pendência: trazer o código-fonte do Logistics para `apps/logistics/src` para permitir mudanças reais.

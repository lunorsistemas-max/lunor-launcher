# Telas — camada comum de interface (UX-001 a UX-010)

Arquivo único `web/apps/_comum/lunor-ui.js`, copiado para cada app (launcher, finance, rms, equality, properties).
Logistics recebe junto do lote Logistics (pacote com `integridade.json`). Market é Next.js e fica para o lote Market.

| Item | O que foi feito |
|---|---|
| UX-001 | Tokens `--lu-*` (espaço, raio, foco, perigo/ok/aviso, sombra) |
| UX-002 | Atalhos iguais em todos os apps: `?` preferências/atalhos, `Alt+L` volta ao Launcher, `Esc` fecha |
| UX-003 | Foco visível padronizado e link "Pular para o conteúdo" |
| UX-004 | Faixa de offline/online em todos os apps |
| UX-005 | Confirmação acessível para Excluir/Apagar/Remover/Estornar… e `[data-confirmar]`; `[data-sem-confirmar]` desliga |
| UX-006 | Erros de formulário em pt-BR, campo marcado `aria-invalid`, foco no primeiro erro |
| UX-007 | Tabelas: cabeçalho fixo, ordenação por coluna (texto, número BR, data BR), filtro a partir de 15 linhas |
| UX-008 | KPIs `[data-kpi-tendencia]` com seta e texto acessível |
| UX-009 | Movimento respeita "reduzir movimento" do sistema e a preferência do usuário |
| UX-010 | Preferências por pessoa e por app: tamanho do texto, alto contraste, menos animação |

Teste: `tests/apps.test.mjs` → "UX: kit comum…".

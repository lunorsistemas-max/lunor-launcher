# Finance — lote do audit independente

Novo neste lote:
- FIN-006: contestação do parecer (`/api/analises/:id/contestacao`): exige descrição, reabre a análise em revisão humana, nova decisão responde a contestação; tudo na trilha de auditoria. Tela na aba Decisão.
- FIN-008: cartão "Limites de uso" na aba Decisão: apoio à análise, não concede crédito, não substitui política/compliance/obrigações regulatórias; score indicativo e sem bureaus nesta versão.

Já existiam (verificados no código):
- FIN-001: cada número do parecer tem fonte F### com documento e período.
- FIN-003: cruzamentos entre balanço, NF-e e extratos com divergências antes do score; confiança e pendências.
- FIN-004 / FIN-010: score por dimensão com peso, contribuição e faixa; versões de código, política, plano de contas e benchmarks gravadas em cada evento (`VERSOES`) e tela Governança.
- FIN-009: análises horizontal e vertical entre períodos.
- FIN-011: Carteira com reanálise prevista e Alertas.
Parciais:
- FIN-007: documentos ficam cifrados no aparelho; controle por analista depende de backend multiusuário.
- FIN-013: benchmarks setoriais ainda são "referência inicial" (0.1.0); precisa fonte setorial licenciada.

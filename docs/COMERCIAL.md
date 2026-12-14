# Comercial no sistema (COM-002 a COM-010)

Tudo no Supabase principal (migrações `comercial_*`), lido pelo Launcher.

| Peça | O que faz |
|---|---|
| `assinaturas` + `assinatura_historico` | ciclo de vida: pendente → (trial) → ativa → inadimplente → suspensa/cancelada, com histórico de cada mudança |
| `faturas` | cobrança por assinatura (abertura, vencimento, pagamento, cancelamento) |
| `pagamento_eventos` + `pagamento_registrar_evento` | conciliação idempotente: o mesmo evento do gateway nunca baixa duas vezes |
| Edge Function `pagamento-webhook` | recebe o gateway com assinatura HMAC (`x-assinatura`); fica em 503 até o segredo `PAGAMENTO_WEBHOOK_SEGREDO` ser cadastrado |
| `fatura_confirmar_pagamento` | baixa manual pelo admin (Pix recebido direto na conta) |
| `comercial_tem_acesso(app)` | **única regra de acesso**: liberação manual OU assinatura vigente (própria ou da conta de que a pessoa é membro). Usada pelo Launcher (Go), pela chave dos pacotes e pelo download no Storage |
| `comercial_rotina()` (pg_cron, todo dia 06:17 UTC) | marca vencidas, encerra teste, gera renovação 5 dias antes, cancela no fim do período, suspende após a carência |
| `assinatura_trocar_plano` | upgrade/downgrade; upgrade gera fatura da diferença proporcional |
| `assinatura_suspender` | suspensão sem apagar dados (só corta o acesso; reativa ao pagar) |
| `conta_membros` + `minha_conta()` | painel do cliente no Launcher: plano, faturas, usuários (Menu da conta → Minha conta) |

## Decisões que ficam com o Gabriel (sem número inventado)
- `planos.trial_dias`: vazio = sem período de teste.
- `planos.max_usuarios`: vazio = sem limite.
- `comercial_config.carencia_dias`: vazio = nunca suspende sozinho (só manual).
- Gateway (Pix automático/cartão/boleto): cadastrar o segredo do webhook e o adaptador do provedor escolhido.

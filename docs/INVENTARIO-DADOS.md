# Inventário de dados pessoais (base para LGPD) — RASCUNHO

| Dado | Onde | Finalidade | Base legal provável | Retenção hoje |
|---|---|---|---|---|
| E-mail e senha (hash) | Supabase Auth | Login | Execução de contrato | Enquanto a conta existir |
| Assinaturas, faturas, pagamentos | Supabase (`assinaturas`, `faturas`, `pagamento_eventos`) | Cobrança | Contrato / obrigação legal | Não definida |
| Telemetria (app, evento, versão, duração) | Supabase `telemetria` | Qualidade | Legítimo interesse (com opt-out `telemetria_optout`) | 180 dias (`telemetria_limpar`) |
| Trilha de auditoria | Supabase `trilha_auditoria` | Segurança | Legítimo interesse | Não definida |
| Dados de clientes do RMS (pedidos, clientes) | Supabase `rms_*` + máquina | Operação do restaurante (Lunor é operadora) | Do controlador (cliente) | Não definida |
| Dados de Finance, Equality, Properties, Logistics, Nexus | Só na máquina do cliente | Operação | Do controlador | Até o cliente apagar |
| Resumo da base do Properties | Enviado à Anthropic quando o cliente põe a própria chave | Assistente | Consentimento (aviso na tela) | Política da Anthropic |

Pendente (jurídico): aviso de privacidade, DPA, lista de suboperadores (Supabase, Anthropic, hospedagem), canal do encarregado, prazos de retenção.

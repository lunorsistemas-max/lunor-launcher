# Base comum (CORE) — como cada requisito foi atendido

| Req. | Onde está |
|---|---|
| CORE-001 Multiempresa | Conta = dono + `conta_membros` (Launcher); RMS já separa tudo por `empresa_id` com `banco_membros`. Acesso dos membros herda a assinatura do dono (`comercial_tem_acesso`). |
| CORE-002 Papéis e ações | `conta_membros.papel` (admin, gestor, usuário, leitura) e `conta_membros.apps` (quais sistemas cada pessoa usa); RMS mantém papéis por cargo; Finance usa `pode()`. |
| CORE-004 Backup automático | `internal/backup`: todo dia, AES-256-GCM, 7 cópias, chave no cofre do SO, caches de fora. |
| CORE-005 Restauração testada | `backup.Restaurar` atômica + teste automático (perde dado → restaura → confere); Minha conta → Backups → Restaurar. |
| CORE-010 Ambientes | `scripts/build.sh` com `LUNOR_AMBIENTE` + URL/chave do projeto de homologação; produção é o padrão; `/api/estado` informa o ambiente. **Falta o Gabriel criar o projeto de homologação no Supabase** (limite do plano grátis). |
| CORE-013 Monitoramento | `monitor_alvos` + pg_cron a cada 10 min (`monitor_disparar`/`monitor_coletar`); 3 falhas seguidas abrem um risco no Lunor OS e fecham sozinho quando volta. |
| CORE-014 Observabilidade | `~/Lunor/logs/launcher.log` em JSON por linha, rotação 5 MB × 3, sem token/e-mail/senha; trilha de auditoria no banco. |
| CORE-015 Desempenho | Teste com metas (carregar < 4 s, interativo < 6 s) para todos os apps. |
| CORE-017 Onboarding | Primeiros passos (4 telas) no primeiro login; reabre pela Ajuda. |
| CORE-018 Ajuda | Botão “?” com perguntas frequentes e atalhos. |
| CORE-020 Notificações | Tabela `notificacoes` + rotina diária (fatura vencendo/vencida, fim de teste) + sino com contador no Launcher. |
| CORE-021 Integrações | Webhook com HMAC, corpo limitado, idempotência por `evento_id` (`pagamento-webhook`). |
| CORE-022 Recursos por plano | `planos.recursos` + `recursos_cliente` (exceção) + `recurso_ativo(chave)`. |
| CORE-024 Fuso, moeda, idioma | Datas em `timestamptz` (UTC) e exibidas em pt-BR; valores em centavos inteiros e exibidos em R$; regras de dia usam America/Sao_Paulo. |
| CORE-025 Personalização | `conta_marca` (nome, cor, logo da empresa no Launcher), favoritos, preferências por app. |
| CORE-026 Telemetria | `telemetria_registrar`: só app/evento/versão/duração, usuário em hash, sem e-mail/IP, opt-out na Ajuda, apaga após 180 dias. |

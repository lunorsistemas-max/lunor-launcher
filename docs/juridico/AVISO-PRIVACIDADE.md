# Aviso de Privacidade — Lunor (RASCUNHO para revisão jurídica)

**Controladora:** Lunor (razão social, CNPJ e endereço a preencher). **Encarregado (DPO):** nome e e-mail a preencher.

## Dados que tratamos
- **Conta:** e-mail, senha (guardada só como hash), data de criação.
- **Cobrança:** plano, assinaturas, faturas e eventos de pagamento.
- **Uso (telemetria):** app aberto, evento, versão e duração, ligados a um identificador irreversível (hash). Você pode desligar (opt-out) e os registros são apagados após 180 dias.
- **Segurança:** trilha de auditoria de ações administrativas.
- **Dados dos seus negócios:** Finance, Equality, Properties, Logistics e Nexus guardam os dados **só no seu computador**. O RMS sincroniza pedidos e cardápio com nossos servidores para funcionar on-line; nesses dados você é o controlador e a Lunor é operadora.

## Para que usamos
Prestar o serviço contratado, cobrar, dar suporte, garantir segurança e melhorar os sistemas.

## Com quem compartilhamos (suboperadores)
- **Supabase** (banco de dados e login) — servidores nos EUA (projeto `us-east-2`).
- **Anthropic** — só se você colocar a sua própria chave no assistente do Properties; um resumo da sua base é enviado a cada pergunta, com aviso na tela.
- Meio de pagamento (a definir).

## Transferência internacional
Ocorre para os EUA (Supabase e, se ativado por você, Anthropic), com base nas garantias contratuais desses fornecedores (art. 33 da LGPD).

## Seus direitos
Confirmar, acessar, corrigir, portar, anonimizar ou excluir seus dados e revogar consentimento. Peça pelo e-mail do encarregado; respondemos em até 15 dias.

## Retenção
Conta: enquanto ativa + 5 anos para obrigações fiscais da cobrança. Telemetria: 180 dias. Dados locais: até você apagar (Ajustes → Apagar tudo, ou removendo a pasta `%LOCALAPPDATA%\Lunor`).

## Segurança
Criptografia em trânsito (HTTPS), controle de acesso por empresa (RLS), backups locais cifrados (AES-GCM) e atualizações assinadas.

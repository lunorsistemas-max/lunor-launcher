# Auditoria final — Lunor Launcher 2.0

Data: 2026-11-23 · Branch: `reescrita-go-seguranca-design` · PR #1

Esta auditoria é **honesta**: separa o que foi resolvido no código do que depende
de ação do Gabriel (certificados pagos, provedor de pagamento, teste em Mac).
**Não existe um "0 pendências" verdadeiro hoje** — alguns itens não dependem de código.

## Contexto
O código-fonte Go original estava perdido (confirmado no doc de design: "o
código-fonte original não foi encontrado"). O backend foi **reescrito do zero**
em Go a partir do contrato recuperado do binário, já com as correções.

## Os 11 problemas da auditoria inicial

| # | Problema | Situação |
|---|----------|----------|
| 1 | App sem assinatura paga; LEIA-ME mandava rodar `xattr` (desarma Gatekeeper) | **Parcial.** O novo launcher não traz a instrução de `xattr`. A assinatura em si **depende dos seus certificados** (Apple Developer ID US$99/ano + Authenticode). Passo a passo em `ASSINATURA-E-RELEASE.md`. |
| 2 | Backup do Finance em texto claro | ✅ **Resolvido.** AES-256-GCM + PBKDF2 (600k). Testes de roundtrip passando. |
| 3 | Update sem assinatura (só sha256 do mesmo servidor) | ✅ **Resolvido.** Exige assinatura ed25519 + sha256, **fail-closed**. Opera após você gerar a chave e publicar releases assinados. |
| 4 | `/api/sair` e `/api/remover` sem autenticação | ✅ **Resolvido.** Auth consistente em todas as rotas; token validado no servidor (Supabase `getUser`). |
| 5 | Chave do Finance entregue ao navegador | ✅ **Resolvido.** Chave fica no servidor; API `/api/finance/cifrar\|decifrar` não expõe a chave. |
| 6 | Sessão Supabase em `localStorage` | **Mitigado.** É inerente ao supabase-js; reduzido por perfil de navegador dedicado por app + servidor só em loopback com guarda de origem. Aceitável. |
| 7 | RLS do Supabase não verificável | ✅ **Verificado e sólido** (ver abaixo). Dois ajustes menores pendentes (config e senha vazada). |
| 8 | Navegador como runtime | **Aceito/documentado.** Perfil isolado por app. |
| 9 | Servidor local vivo ~45s após fechar | **Comportamento mantido** (não é falha). |
| 10 | Sem observabilidade | **Menor.** Erros viram mensagem local e log. |
| 11 | LEIA-ME normaliza burlar o Gatekeeper | ✅ **Resolvido.** Instrução removida; `ASSINATURA-E-RELEASE.md` orienta assinar. |

## Revisão do banco (produção) — modelo está correto
- `liberacoes`: só SELECT das próprias; **sem INSERT** para usuário → ninguém se auto-libera. ✅
- `pedidos`: usuário cria o próprio, **não pode marcar como pago** (sem UPDATE); preço é **forçado pela tabela `planos`** no trigger `pedidos_antes_inserir` (cliente não define valor); rate-limit 10/h. ✅
- `chaves`: só quem tem liberação recebe a chave do app. ✅
- `pedidos_apos_pagar`: cria a liberação quando o pedido vira "pago" (gancho do webhook). ✅

### Achados do banco
- **Furo funcional (plano Personalité):** `pedidos_apos_pagar` só cria liberação quando `app` não é nulo. O Personalité (todos os sistemas, `app=null`) **não libera nada ao pagar**. Correção depende de uma decisão sua de cobrança (mensalidade = acesso permanente `*` ou com renovação?). Fica para a fase de pagamento.
- **Aperto `config` (pendente seu OK):** tirar a tabela `config` do acesso anônimo. A migration foi preparada mas **expirou esperando aprovação** no painel; reaplicar quando você autorizar.
- **Proteção de senha vazada (HaveIBeenPwned):** desligada. Ligar em Supabase → Authentication → Policies (1 clique; não dá para fazer por SQL).
- Alertas `SECURITY DEFINER` do linter: as funções **guardam por dentro** (ex.: `atualizar_pedido` exige admin/service_role) ou são RPCs públicas/por-chave do RMS por design. Revogar `EXECUTE` em massa quebraria o RMS vivo — **não alterado de propósito**.

## O que foi entregue nesta reescrita (além das correções)
- Atualização automática dos apps: versão nova em `apps` → o launcher baixa e instala sozinho.
- Auto-update do próprio launcher (assinado, fail-closed), ao abrir e a cada 6h.
- App **Lunor Market** adicionado ao catálogo (estado "Em breve").
- Sem dependências externas, CGO off; compila Windows e Mac (arm64/amd64); testes de cripto passando.

## Pendências que só o Gabriel resolve (não dá para zerar no código)
1. **Certificados de assinatura** (Apple Developer ID + Authenticode).
2. **Teste real no Mac** (não há Mac no ambiente de build).
3. **Provedor de pagamento + chave** para o checkout Pix confirmar sozinho (recomendação: Mercado Pago). Sem isso o checkout não fecha automático.
4. **Aprovar** a migration do `config` e **ligar** a proteção de senha vazada.
5. **Decisão de cobrança** do Personalité (para corrigir a liberação do plano mensal).

## Veredito
As falhas de segurança de código da auditoria (2, 3, 4, 5) estão **resolvidas e testadas**;
o modelo do banco está **sólido**. O que resta são itens de **conta/dinheiro/hardware**
e **uma decisão de produto** — nenhum deles é um bug de código que eu possa fechar sozinho.

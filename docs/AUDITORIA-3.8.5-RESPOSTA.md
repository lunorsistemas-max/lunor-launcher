# Resposta à auditoria "Lunor Launcher 3.8.5" (19/12/2026)

Versão com correções: **3.8.6** (branch `claude/auditoria-3.8.6`).

## Feito no código (com teste automatizado)
- Servidor local: headers de segurança (nosniff, X-Frame-Options, Referrer-Policy, COOP, Permissions-Policy), `Cache-Control: no-store` em `/api`.
- Limite de corpo de requisição (32 MiB, `MaxBytesReader`) e de cabeçalho (64 KiB); `ReadTimeout`/`IdleTimeout`.
- Rate limit local em `/api` (60 req/s).
- Validação do parâmetro `app` (`^[a-z][a-z0-9-]{1,31}$`): barra path traversal e enumeração.
- Rótulos comerciais: Market "EM BREVE · ainda não disponível para compra"; Nexus "PROTÓTIPO · ainda não é versão comercial" (F-03/F-04, gate G7).
- SBOM inicial (`docs/SBOM.md`).

## Feito em 19/12 (segunda rodada)
- **Supabase produção:** RLS confirmado em 51/51 tabelas. Corrigida falha crítica: `_fatura_quitar` e `_ass_mudar` (sem checagem de permissão) podiam ser chamadas sem login e permitiam quitar fatura com valor 0. `EXECUTE` revogado (migração em `docs/migracoes/2026-12-19-...`). `telemetria_limpar` e `trilha_encadear` também revogadas; `search_path` fixado em `trilha_bloquear` e `_eu`.
- Varredura de chaves: só chaves `anon` no cliente; nenhuma service role.
- Testes de ataque ao servidor local (`ataque_test.go`): fora do loopback, origem externa, Sec-Fetch-Site cross-site, sem token, rajada, path traversal — todos bloqueados.
- `npm audit` do Market: 0 vulnerabilidades. Testes JS dos apps: 20/20.
- Documentos: SECURITY.md, THIRD_PARTY_NOTICES.md, docs/POLITICA-ATUALIZACAO.md, POLITICA-BACKUP.md, COMPATIBILIDADE.md, STATUS-PRODUTOS.md, AMEACAS.md, INVENTARIO-DADOS.md (rascunho), RELEASE-CHECKLIST.md, MANUAL-LAUNCHER.md.

## Revisão das funções expostas (19/12)
37 funções SECURITY DEFINER chamáveis sem login revisadas: 35 têm checagem adequada ou são públicas de propósito (loja/mesa/pedido por token). Corrigidas: `comercial_tem_acesso` (enumeração de clientes) e `rms_marcas_extras` (sem limite de tentativas). Testado: anônimo com e-mail de cliente → false; cliente logado → true.
Risco aceito: `rms_previa_cupom` permite testar códigos de cupom sem login (baixo impacto).

## Pendente no Supabase (decisão sua)
- Ligar "Leaked password protection" no painel Auth (não dá por SQL).
- Mover extensão `pg_net` para fora do schema `public`.

## Já existia na 3.8.5 (conferido no código)
Loopback-only, checagem de Origin/Sec-Fetch-Site, token Supabase validado no servidor para ações que mudam estado, `PodeApp` server-side, instalação atômica com retorno à versão anterior, update com hash + assinatura ed25519 e rollback, backup AES-GCM.

## Não feito — exige recurso fora deste ambiente
- Assinatura Authenticode (certificado de code signing da empresa).
- Publicar o release assinado no Supabase (chave ed25519 fica offline com o Gabriel).
- Todas as fichas que pedem execução em Windows real (instalação, DPI, monitores, antivírus, performance, UX, acessibilidade, testes dos apps).
- Pentest, revisão de RLS em produção, documentos jurídicos/LGPD (DPA, aviso de privacidade), contratos, SLA, preços, manuais.

# Resposta à auditoria "Lunor Launcher 3.8.5" (19/12/2026)

Versão com correções: **3.8.6** (branch `claude/auditoria-3.8.6`).

## Feito no código (com teste automatizado)
- Servidor local: headers de segurança (nosniff, X-Frame-Options, Referrer-Policy, COOP, Permissions-Policy), `Cache-Control: no-store` em `/api`.
- Limite de corpo de requisição (32 MiB, `MaxBytesReader`) e de cabeçalho (64 KiB); `ReadTimeout`/`IdleTimeout`.
- Rate limit local em `/api` (60 req/s).
- Validação do parâmetro `app` (`^[a-z][a-z0-9-]{1,31}$`): barra path traversal e enumeração.
- Rótulos comerciais: Market "EM BREVE · ainda não disponível para compra"; Nexus "PROTÓTIPO · ainda não é versão comercial" (F-03/F-04, gate G7).
- SBOM inicial (`docs/SBOM.md`).

## Já existia na 3.8.5 (conferido no código)
Loopback-only, checagem de Origin/Sec-Fetch-Site, token Supabase validado no servidor para ações que mudam estado, `PodeApp` server-side, instalação atômica com retorno à versão anterior, update com hash + assinatura ed25519 e rollback, backup AES-GCM.

## Não feito — exige recurso fora deste ambiente
- Assinatura Authenticode (certificado de code signing da empresa).
- Publicar o release assinado no Supabase (chave ed25519 fica offline com o Gabriel).
- Todas as fichas que pedem execução em Windows real (instalação, DPI, monitores, antivírus, performance, UX, acessibilidade, testes dos apps).
- Pentest, revisão de RLS em produção, documentos jurídicos/LGPD (DPA, aviso de privacidade), contratos, SLA, preços, manuais.

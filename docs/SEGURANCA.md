# Segurança — Lunor (atualizado em 13/12/2026)

## 1. Inventário de dependências (SEC-010)

| Onde | Biblioteca | Versão | Situação |
|---|---|---|---|
| Launcher (Go) | só biblioteca padrão do Go 1.24 | — | sem dependências externas |
| Finance, RMS | SheetJS (xlsx) | 0.20.3 | trocada da 0.18.5 (falhas de prototype pollution e ReDoS) |
| Finance, RMS, Logistics | pdf.js | 3.11.174 | falha CVE-2024-4367 neutralizada com `isEvalSupported: false` em todas as chamadas; atualizar para 4.x quando possível |
| Finance | JSZip | 3.10.1 | sem falha conhecida aberta |
| Finance, RMS | tesseract.js | 5.1.1 | local, sem CDN |
| RMS | three.js | 0.128.0 | só na loja 3D; sem entrada de dados do usuário |
| RMS | supabase-js | 2.45.4 | local, sem CDN |
| Market | next 16.4.6, react 19.3.0, supabase-js 2.119, zod 4, fast-xml-parser 5 | ver package.json | `npm audit` no CI |

Regra: nenhuma biblioteca carregada de CDN em tempo de execução; tudo fica em `vendor/` dentro do app.
Revisar esta tabela a cada release (ver checklist em docs/ e `publicar.mjs verificar`).

## 2. Mapa de ameaças por produto (SEC-001)

| Produto | Ativo sensível | Ameaça principal | Controle no código |
|---|---|---|---|
| Launcher | token da sessão, pacotes `.lcx`, executável | update falso; outro site chamando a API local; app sem licença | update com sha256 + ed25519 (fail-closed) e rollback; servidor só em 127.0.0.1 com checagem de Origin/Sec-Fetch-Site; liberação conferida no Supabase (`PodeApp`) para baixar e abrir, inclusive apps embutidos (passe em cookie HttpOnly) |
| Finance | demonstrações e dados de crédito | vazamento; arquivo malicioso (PDF/XLSX) | processamento local; CSP; pdf.js sem eval; xlsx corrigido; nada em logs |
| RMS | pedidos, clientes, pagamentos | injeção de HTML com nome de cliente; preço manipulado; enumeração de clientes | `esc()` em todos os textos de cliente; preço recalculado no banco (`rms_criar_pedido`); limites por IP/e-mail/telefone (`rms_limitar`) |
| Equality | dados de proponentes e imóveis | senha padrão conhecida | senha e código aleatórios por instalação; entrada pela conta do Launcher |
| Properties | proprietários, clientes, chave de IA | injeção de HTML; chave de IA exposta; envio de dados à IA sem aviso | `limpa()` ao salvar/carregar/importar; chave no cofre do sistema operacional; consentimento antes da IA |
| Logistics | documentos de carga e motoristas | PDF malicioso; uso sem licença | pdf.js sem eval; integridade dos arquivos (`integridade.json`); liberação por conta |
| Market | pedidos e dados de compradores | abuso de API; RLS falha | RLS no Supabase; validação com zod |

## 3. Revisão de RLS e autorização (SEC-005)

- Banco principal: todas as tabelas com RLS ligada. O painel `central_docs` só é editável por `is_central_admin`.
- Alertas do Supabase (13/12): 6 tabelas com RLS e sem política (ficam fechadas — comportamento seguro); funções `SECURITY DEFINER` expostas a `anon` são as RPCs públicas do RMS (pedido, cardápio, marca), todas com validação e limite de taxa.
- `rms_marca_por_email` ganhou limite por IP e por e-mail (anti-enumeração).
- Pendências que só o dono da conta faz no painel do Supabase: proteção de senha vazada, extensão `pg_net` fora do schema `public`.

## 4. Segredos (SEC-004)

- Nenhum segredo no código (busca feita a cada release).
- Chave de IA do Properties e a chave de cifra dos dados do Finance ficam no cofre do sistema operacional (Windows Credential Manager / Keychain / libsecret).
- Chave privada de assinatura ed25519: offline, só com o Gabriel. Troca: gerar novo par, publicar a nova chave pública numa versão assinada pela antiga.

## 5. Criptografia (CORE-006)

- Em trânsito: todo acesso ao Supabase e às APIs é HTTPS (TLS); o servidor local só escuta em 127.0.0.1.
- Pacotes de apps (`.lcx`): AES-256-GCM (autenticado); a chave vem do Supabase só para conta liberada (`internal/lcx`).
- Dados do Finance no computador: AES-256-GCM com chave aleatória guardada no cofre do sistema operacional (`internal/server/crypto.go`).
- Atualizações: SHA-256 + assinatura ed25519 (`internal/update`).
- Trilha de auditoria: registros encadeados por SHA-256 (`trilha_auditoria`), imutável por gatilho.
- No banco: criptografia em repouso do Supabase (AES-256, gerenciada pela plataforma).

## 6. Arquivos e importação (CORE-019, CORE-023, FIN-002)

- `arquivos-seguros.js` em Finance, RMS e Properties: limite de tamanho (100/30/80 MB), lista de extensões aceitas e conferência do conteúdo real (assinatura do arquivo), antes de o app ler.
- Backup do Properties: estrutura validada (listas, códigos, limite de registros) e HTML neutralizado antes de gravar.
- Exportação CSV do Finance: células que começam com `= + - @` viram texto (sem injeção de fórmula).

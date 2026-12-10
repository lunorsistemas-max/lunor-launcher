# Lunor Market

Gestão para mercados: caixa, estoque com validade, compras, fiscal e ofertas.

## Estado atual

| Módulo | Situação |
|---|---|
| Organizações, filiais, membros e papéis (dono, gerente, operador) | Implementado, com testes |
| Isolamento entre organizações e filiais (RLS no Postgres) | Implementado, com testes |
| Produtos (GTIN, NCM, CEST, preço) | Implementado, com testes |
| Estoque com lote/validade, baixa FEFO, perdas, alerta de vencimento | Implementado, com testes |
| Entrada de compras pelo XML da NF-e (vínculo + fator de conversão) | Implementado, com testes |
| Telas (UI) | Não implementado |
| Autenticação (Supabase Auth → `app.user_id`) | Não implementado |
| PDV, pagamentos (TEF/Pix), NFC-e/SAT, SPED | Não implementado (dependem do estado-alvo) |

## Stack

- Next.js 16 (App Router) + TypeScript + Tailwind
- Postgres (Supabase em produção, PGlite em memória nos testes)
- SQL puro em `db/migrations`, sem ORM: o schema e o RLS ficam explícitos e auditáveis
- Zod para validação, fast-xml-parser para NF-e, Vitest para testes

## Estrutura

```
db/migrations/      schema, funções e políticas RLS (fonte da verdade)
src/db/             adaptadores (PGlite, Postgres), migrações, withUser()
src/domain/         regras de negócio: organizacoes, produtos, estoque, nfe
src/app/            Next.js (telas, a construir)
tests/              testes de domínio e de isolamento
```

## Segurança

Toda operação roda dentro de `withUser(db, userId, fn)`, que abre uma transação com
`SET LOCAL ROLE lunor_app` e grava o usuário em `app.user_id`. O papel `lunor_app` não é
dono das tabelas, então o RLS vale sempre, mesmo se a camada de serviço esquecer um
filtro. Chaves estrangeiras compostas `(id, org_id)` impedem referências cruzadas entre
organizações. O livro `movimentos_estoque` aceita só inserção.

O `userId` precisa vir de uma sessão já verificada no servidor, nunca do navegador.

## Comandos

```bash
npm install
npm test          # testes (Postgres em memória, sem Docker)
npm run typecheck
npm run lint
npm run build
```

Produção: definir `DATABASE_URL` (veja `.env.example`). O usuário da conexão precisa
poder executar `SET ROLE lunor_app`.

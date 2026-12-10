# Levantamento para juntar os bancos (10/12/2026, só leitura)

| Projeto | Região | Status | Tabelas usadas pelo app |
|---|---|---|---|
| principal `cucwzueinzfgaybzsccr` | us-east-2 | ativo | 35 (apps, banco_*, central_*, chaves, config, launcher, liberacoes, rms_* …) |
| lunor-logistics `jlakivubdursjmqugtdx` | sa-east-1 | ativo, mas a conexão de leitura recusa a senha | registros, eventos_campo, membros, convites, posicoes, empresas, comprovantes + RPCs criar_empresa, aceitar_convites |
| lunor-market `wcefewqxxosivsbbgucg` | sa-east-1 | pausado | 21 (organizacoes, filiais, membros, membro_filiais, produtos, fornecedores, compras, lotes, movimentos_estoque, licencas, convites, categorias, locais, inventarios …) |

## Conflitos de nome
- Logistics e Market têm `membros` e `convites` → precisam de prefixo (`log_`, `mkt_`).
- Contra o banco principal não há nome igual.

## Observações
- O Market fala com o Postgres por `DATABASE_URL`, e tem modo local (pglite); o login é Supabase Auth.
- Logistics: não foi possível contar linhas nem usuários (senha do Postgres recusada para leitura).
- Market: só dá para contar reativando o projeto.

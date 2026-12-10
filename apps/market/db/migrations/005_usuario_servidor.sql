-- Usuário de conexão do servidor do Lunor Market (produção).
-- Não tem acesso direto a nenhuma tabela: em cada transação assume
-- lunor_app, que está sujeito ao RLS.
--
-- A senha NÃO fica no repositório: é definida fora do código, direto no
-- banco (ALTER ROLE ... PASSWORD), e guardada só na variável DATABASE_URL
-- da hospedagem.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'lunor_market_srv') then
    create role lunor_market_srv login noinherit;
  end if;
end $$;

grant lunor_app to lunor_market_srv;
alter role lunor_market_srv set statement_timeout = '15s';
alter role lunor_market_srv set idle_in_transaction_session_timeout = '30s';

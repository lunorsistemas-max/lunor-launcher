-- Permissões de conexão e endurecimento para Supabase.

-- O usuário que conecta (postgres no Supabase) precisa poder `SET ROLE lunor_app`.
-- No Postgres 16+, quem cria um papel não ganha SET automaticamente.
do $$ begin
  execute format('grant lunor_app to %I with set true', current_user);
exception when others then
  -- versões antigas (sem "with set") ou superusuário: grant simples basta
  execute format('grant lunor_app to %I', current_user);
end $$;

-- Supabase expõe o schema public via API REST para anon/authenticated.
-- O Lunor Market acessa o banco só pelo servidor, então nada fica exposto.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on all tables in schema public from anon, authenticated;
    revoke all on all sequences in schema public from anon, authenticated;
    revoke all on all functions in schema public from anon, authenticated;
    revoke all on schema app from anon, authenticated;
    alter default privileges in schema public revoke all on tables from anon, authenticated;
    alter default privileges in schema public revoke all on sequences from anon, authenticated;
    alter default privileges in schema public revoke all on functions from anon, authenticated;
  end if;
end $$;

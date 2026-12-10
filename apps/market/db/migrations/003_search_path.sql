-- Fixa o search_path (aviso 0011 do Supabase).
alter function app.user_id() set search_path = pg_catalog, public;

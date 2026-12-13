-- P3 (RMS): fechar rms_marca_por_email e rms_marcas_extras ao acesso anônimo.
-- NÃO aplicar antes de publicar o Launcher 3.0.2 e o RMS com js/marca.js novo:
-- o Launcher antigo e o RMS antigo chamam estas funções sem sessão; aplicar antes
-- tira o modo Pier 8 (foi o que aconteceu na reversão de 10/12).
-- Depois desta migração, cada conta só consegue ler a própria marca.

create or replace function public.rms_marca_por_email(p_email text)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select jsonb_build_object('marca', m.marca, 'versao', extract(epoch from m.atualizado_em)::bigint,
    'nome', m.dados->'nome', 'sistema', m.dados->'sistema', 'unidade', m.dados->'unidade', 'css', m.dados->'css', 'simbolo', m.dados->'simbolo',
    'fonte', m.dados->'fonte', 'cor', m.dados->'cor', 'zerado', coalesce((m.dados->>'zerado')::boolean,false))
  from public.banco_membros b join public.rms_marcas m on m.empresa_id = b.empresa_id
  where auth.email() is not null
    and lower(b.email) = lower(auth.email())
    and lower(trim(coalesce(p_email,''))) = lower(auth.email())
  limit 1 $function$;

create or replace function public.rms_marcas_extras(p_email text)
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select coalesce(jsonb_agg(jsonb_build_object('marca', m.marca, 'versao', extract(epoch from m.atualizado_em)::bigint,
    'nome', m.dados->'nome', 'sistema', m.dados->'sistema', 'unidade', m.dados->'unidade', 'css', m.dados->'css', 'simbolo', m.dados->'simbolo',
    'fonte', m.dados->'fonte', 'cor', m.dados->'cor', 'zerado', coalesce((m.dados->>'zerado')::boolean,false)) order by m.marca), '[]')
  from public.rms_marca_acessos a join public.rms_marcas m on m.marca = a.marca
  where auth.email() is not null
    and lower(a.email) = lower(auth.email())
    and lower(trim(coalesce(p_email,''))) = lower(auth.email()) $function$;

revoke execute on function public.rms_marca_por_email(text) from public, anon;
revoke execute on function public.rms_marcas_extras(text) from public, anon;
grant execute on function public.rms_marca_por_email(text) to authenticated;
grant execute on function public.rms_marcas_extras(text) to authenticated;

-- Conferência (deve dar false nas duas linhas):
-- select p.proname, has_function_privilege('anon', p.oid, 'EXECUTE')
-- from pg_proc p join pg_namespace n on n.oid = p.pronamespace
-- where n.nspname = 'public' and p.proname in ('rms_marca_por_email','rms_marcas_extras');

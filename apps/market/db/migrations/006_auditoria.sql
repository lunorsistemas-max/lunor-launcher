-- Correções da auditoria de 23/11/2026.

-- ------------------------------------------------------------ contexto
-- E-mail do usuário autenticado (definido pelo servidor junto com app.user_id).
create function app.user_email() returns text
language sql stable set search_path = pg_catalog, public as $$
  select lower(nullif(current_setting('app.user_email', true), ''))
$$;

-- ------------------------------------------------------------ licenças
-- Só quem tem licença ativa cria organização. Gerida pela Lunor (sem acesso
-- do papel da aplicação); convidados de uma organização não precisam.
create table licencas (
  email       text primary key check (email = lower(email) and email like '%@%'),
  plano       text not null default 'piloto',
  ativa       boolean not null default true,
  observacao  text,
  criado_em   timestamptz not null default now()
);
alter table licencas enable row level security;

create function app.tem_licenca() returns boolean
language sql stable security definer set search_path = public, app as $$
  select exists (select 1 from licencas where email = app.user_email() and ativa)
$$;

create or replace function app.criar_organizacao(p_nome text, p_cnpj text) returns uuid
language plpgsql security definer set search_path = public, app as $$
declare v_org uuid;
begin
  if app.user_id() is null then
    raise exception 'usuário não autenticado' using errcode = '42501';
  end if;
  if not app.tem_licenca() then
    raise exception 'sem licença ativa' using errcode = 'LM002';
  end if;
  insert into organizacoes (nome, cnpj) values (p_nome, p_cnpj) returning id into v_org;
  insert into membros (org_id, user_id, papel) values (v_org, app.user_id(), 'dono');
  return v_org;
end $$;

-- ------------------------------------------------------------ convites
create table convites (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references organizacoes(id) on delete cascade,
  email       text not null check (email = lower(email) and email like '%@%'),
  papel       text not null check (papel in ('dono', 'gerente', 'operador')),
  filiais     uuid[] not null default '{}',
  criado_por  uuid not null,
  criado_em   timestamptz not null default now(),
  aceito_em   timestamptz,
  unique (org_id, email)
);
create index convites_email on convites (email) where aceito_em is null;
alter table convites enable row level security;
create policy convite_ler on convites for select using (app.papel(org_id) = 'dono');
create policy convite_criar on convites for insert
  with check (app.papel(org_id) = 'dono' and criado_por = app.user_id());
create policy convite_apagar on convites for delete using (app.papel(org_id) = 'dono' and aceito_em is null);
grant select, insert, delete on convites to lunor_app;

-- Ao entrar, o usuário vira membro das organizações que o convidaram.
create function app.aceitar_convites() returns integer
language plpgsql security definer set search_path = public, app as $$
declare c record; n integer := 0;
begin
  if app.user_id() is null or app.user_email() is null then return 0; end if;
  for c in select * from convites where email = app.user_email() and aceito_em is null for update loop
    insert into membros (org_id, user_id, papel) values (c.org_id, app.user_id(), c.papel)
      on conflict (org_id, user_id) do nothing;
    insert into membro_filiais (org_id, user_id, filial_id)
      select c.org_id, app.user_id(), f.id from filiais f where f.org_id = c.org_id and f.id = any (c.filiais)
      on conflict do nothing;
    update convites set aceito_em = now() where id = c.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Uma organização nunca fica sem dono.
create function app.garantir_dono() returns trigger
language plpgsql security definer set search_path = public, app as $$
begin
  if (tg_op = 'DELETE' or new.papel <> 'dono') and old.papel = 'dono'
     and exists (select 1 from organizacoes where id = old.org_id)
     and not exists (select 1 from membros where org_id = old.org_id and papel = 'dono' and user_id <> old.user_id) then
    raise exception 'a organização precisa de ao menos um dono' using errcode = 'LM003';
  end if;
  return coalesce(new, old);
end $$;
create trigger membros_garantir_dono before update or delete on membros
  for each row execute function app.garantir_dono();

-- Políticas de escrita separadas da leitura (evita duas políticas de SELECT).
drop policy membro_gerir on membros;
create policy membro_inserir on membros for insert with check (app.papel(org_id) = 'dono');
create policy membro_alterar on membros for update using (app.papel(org_id) = 'dono') with check (app.papel(org_id) = 'dono');
create policy membro_apagar on membros for delete using (app.papel(org_id) = 'dono');
drop policy membro_filial_gerir on membro_filiais;
create policy membro_filial_inserir on membro_filiais for insert with check (app.papel(org_id) = 'dono');
create policy membro_filial_apagar on membro_filiais for delete using (app.papel(org_id) = 'dono');

-- ------------------------------------------------------ histórico de preço
create table historico_precos (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null,
  produto_id      uuid not null,
  preco_anterior  numeric(12, 2),
  preco_novo      numeric(12, 2),
  user_id         uuid,
  criado_em       timestamptz not null default now(),
  foreign key (produto_id, org_id) references produtos(id, org_id) on delete cascade
);
create index historico_precos_produto on historico_precos (produto_id, criado_em desc);
create index historico_precos_org on historico_precos (org_id, criado_em desc);
alter table historico_precos enable row level security;
create policy hist_preco_ler on historico_precos for select using (org_id in (select app.user_orgs()));
grant select on historico_precos to lunor_app;

create function app.registrar_preco() returns trigger
language plpgsql security definer set search_path = public, app as $$
begin
  if tg_op = 'INSERT' or new.preco_venda is distinct from old.preco_venda then
    insert into historico_precos (org_id, produto_id, preco_anterior, preco_novo, user_id)
    values (new.org_id, new.id, case when tg_op = 'UPDATE' then old.preco_venda end, new.preco_venda, app.user_id());
  end if;
  return new;
end $$;
create trigger produtos_historico_preco after insert or update of preco_venda on produtos
  for each row execute function app.registrar_preco();

-- --------------------------------------------- baixa de estoque no banco
-- A quantidade dos lotes só muda por aqui (e pela criação do lote). O papel
-- da aplicação perde o UPDATE direto: não há como alterar saldo sem deixar
-- o registro no livro de movimentações.
drop policy lote_alterar on lotes;
revoke update on lotes from lunor_app;

create function app.baixar_estoque(
  p_org uuid, p_filial uuid, p_produto uuid, p_quantidade numeric,
  p_tipo text, p_motivo text, p_referencia text
) returns table (lote_id uuid, quantidade numeric)
language plpgsql security definer set search_path = public, app as $$
declare
  v_restante numeric := p_quantidade;
  v_disponivel numeric;
  v_tirar numeric;
  l record;
begin
  if app.user_id() is null then
    raise exception 'usuário não autenticado' using errcode = '42501';
  end if;
  if p_filial not in (select app.user_filiais())
     or not exists (select 1 from filiais where id = p_filial and org_id = p_org) then
    raise exception 'sem acesso a esta filial' using errcode = '42501';
  end if;
  if p_tipo not in ('saida', 'perda') then
    raise exception 'tipo de baixa inválido' using errcode = '22023';
  end if;
  if p_tipo = 'perda' and coalesce(trim(p_motivo), '') = '' then
    raise exception 'perda exige motivo' using errcode = '22023';
  end if;
  if p_quantidade is null or p_quantidade <= 0 or p_quantidade <> round(p_quantidade, 3) then
    raise exception 'quantidade inválida' using errcode = '22023';
  end if;

  -- trava os lotes antes de somar o saldo (dois caixas ao mesmo tempo)
  perform 1 from lotes lt
   where lt.org_id = p_org and lt.filial_id = p_filial and lt.produto_id = p_produto and lt.quantidade > 0
   for update;
  select coalesce(sum(lt.quantidade), 0) into v_disponivel
    from lotes lt
   where lt.org_id = p_org and lt.filial_id = p_filial and lt.produto_id = p_produto and lt.quantidade > 0;
  if v_disponivel < p_quantidade then
    raise exception 'Estoque insuficiente: disponível %, solicitado %',
      to_char(v_disponivel, 'FM999999990.000'), to_char(p_quantidade, 'FM999999990.000')
      using errcode = 'LM001';
  end if;

  for l in
    select lt.id, lt.quantidade from lotes lt
     where lt.org_id = p_org and lt.filial_id = p_filial and lt.produto_id = p_produto and lt.quantidade > 0
     order by lt.validade nulls last, lt.criado_em, lt.id
  loop
    exit when v_restante <= 0;
    v_tirar := least(v_restante, l.quantidade);
    update lotes set quantidade = lotes.quantidade - v_tirar where id = l.id;
    insert into movimentos_estoque (org_id, filial_id, produto_id, lote_id, tipo, quantidade, motivo, referencia, user_id)
    values (p_org, p_filial, p_produto, l.id, p_tipo, -v_tirar, nullif(trim(p_motivo), ''), p_referencia, app.user_id());
    v_restante := v_restante - v_tirar;
    lote_id := l.id;
    quantidade := v_tirar;
    return next;
  end loop;
end $$;

revoke all on all functions in schema app from public;
grant execute on all functions in schema app to lunor_app;

-- ----------------------------------------------- índices de chaves estrangeiras
create index compras_filial on compras (filial_id, org_id);
create index compras_fornecedor on compras (fornecedor_id, org_id);
create index filiais_org on filiais (org_id);
create index lotes_compra on lotes (compra_id);
create index lotes_filial_org on lotes (filial_id, org_id);
create index lotes_produto_org on lotes (produto_id, org_id);
create index membro_filiais_filial on membro_filiais (filial_id, org_id);
create index membro_filiais_membro on membro_filiais (org_id, user_id);
create index movimentos_filial_data on movimentos_estoque (filial_id, criado_em desc);
create index movimentos_lote on movimentos_estoque (lote_id, org_id);
create index movimentos_produto on movimentos_estoque (produto_id, org_id);
create index codforn_fornecedor on produto_codigos_fornecedor (fornecedor_id, org_id);
create index codforn_produto on produto_codigos_fornecedor (produto_id, org_id);

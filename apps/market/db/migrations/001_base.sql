-- Lunor Market — base multiempresa (organizações, filiais, membros),
-- catálogo, estoque com lote/validade e entrada de compras por NF-e.
--
-- Modelo de segurança:
--   * A aplicação conecta com um usuário privilegiado e, em cada transação,
--     executa `SET LOCAL ROLE lunor_app` + `set_config('app.user_id', ...)`.
--   * lunor_app NÃO é dono das tabelas, então todas as políticas RLS valem.
--   * Chaves estrangeiras compostas (id, org_id) impedem que um registro de
--     uma organização aponte para filial/produto de outra.

create schema if not exists app;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'lunor_app') then
    create role lunor_app nologin;
  end if;
end $$;

grant usage on schema public, app to lunor_app;

-- ---------------------------------------------------------------- tabelas

create table organizacoes (
  id         uuid primary key default gen_random_uuid(),
  nome       text not null check (length(trim(nome)) > 0),
  cnpj       char(14) unique check (cnpj ~ '^[0-9]{14}$'),
  criado_em  timestamptz not null default now()
);

create table filiais (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references organizacoes(id) on delete cascade,
  nome       text not null check (length(trim(nome)) > 0),
  cnpj       char(14) check (cnpj ~ '^[0-9]{14}$'),
  uf         char(2) check (uf ~ '^[A-Z]{2}$'),
  criado_em  timestamptz not null default now(),
  unique (id, org_id)
);

create table membros (
  org_id     uuid not null references organizacoes(id) on delete cascade,
  user_id    uuid not null,
  papel      text not null check (papel in ('dono', 'gerente', 'operador')),
  criado_em  timestamptz not null default now(),
  primary key (org_id, user_id)
);

-- Operadores só enxergam as filiais listadas aqui; dono/gerente veem todas.
create table membro_filiais (
  org_id     uuid not null,
  user_id    uuid not null,
  filial_id  uuid not null,
  primary key (user_id, filial_id),
  foreign key (org_id, user_id) references membros(org_id, user_id) on delete cascade,
  foreign key (filial_id, org_id) references filiais(id, org_id) on delete cascade
);

create table produtos (
  id                 uuid primary key default gen_random_uuid(),
  org_id             uuid not null references organizacoes(id) on delete cascade,
  codigo_barras      text check (codigo_barras ~ '^[0-9]{8,14}$'),
  nome               text not null check (length(trim(nome)) > 0),
  unidade            text not null check (unidade in ('UN', 'KG', 'G', 'L', 'ML', 'CX', 'PCT')),
  ncm                char(8) check (ncm ~ '^[0-9]{8}$'),
  cest               char(7) check (cest ~ '^[0-9]{7}$'),
  preco_venda        numeric(12, 2) check (preco_venda >= 0), -- null = sem preço, não vende no PDV
  controla_validade  boolean not null default true,
  ativo              boolean not null default true,
  criado_em          timestamptz not null default now(),
  unique (id, org_id),
  unique (org_id, codigo_barras)
);

create table fornecedores (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null references organizacoes(id) on delete cascade,
  cnpj       char(14) not null check (cnpj ~ '^[0-9]{14}$'),
  nome       text not null,
  criado_em  timestamptz not null default now(),
  unique (id, org_id),
  unique (org_id, cnpj)
);

-- Código do produto no cadastro do fornecedor -> nosso produto.
-- Aprendido na primeira importação, reaplicado nas próximas.
create table produto_codigos_fornecedor (
  org_id          uuid not null,
  fornecedor_id   uuid not null,
  codigo          text not null,
  produto_id      uuid not null,
  -- Unidades nossas por unidade comercial do fornecedor (ex.: CX com 12 = 12).
  fator           numeric(10, 3) not null default 1 check (fator > 0),
  primary key (fornecedor_id, codigo),
  foreign key (fornecedor_id, org_id) references fornecedores(id, org_id) on delete cascade,
  foreign key (produto_id, org_id) references produtos(id, org_id) on delete cascade
);

create table compras (
  id             uuid primary key default gen_random_uuid(),
  org_id         uuid not null,
  filial_id      uuid not null,
  fornecedor_id  uuid not null,
  chave_nfe      char(44) not null check (chave_nfe ~ '^[0-9]{44}$'),
  numero         text not null,
  serie          text not null,
  emitida_em     timestamptz not null,
  valor_total    numeric(14, 2) not null,
  user_id        uuid not null,
  criado_em      timestamptz not null default now(),
  unique (org_id, chave_nfe),
  foreign key (filial_id, org_id) references filiais(id, org_id),
  foreign key (fornecedor_id, org_id) references fornecedores(id, org_id)
);

create table lotes (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null,
  filial_id       uuid not null,
  produto_id      uuid not null,
  lote            text,
  validade        date,
  quantidade      numeric(14, 3) not null check (quantidade >= 0),
  custo_unitario  numeric(14, 4) check (custo_unitario >= 0),
  compra_id       uuid references compras(id),
  criado_em       timestamptz not null default now(),
  unique (id, org_id),
  foreign key (filial_id, org_id) references filiais(id, org_id),
  foreign key (produto_id, org_id) references produtos(id, org_id)
);
create index lotes_fefo on lotes (filial_id, produto_id, validade nulls last, criado_em)
  where quantidade > 0;

-- Livro de movimentações: só inserção (sem política de update/delete).
create table movimentos_estoque (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null,
  filial_id   uuid not null,
  produto_id  uuid not null,
  lote_id     uuid not null,
  tipo        text not null check (tipo in ('entrada', 'saida', 'perda', 'ajuste')),
  quantidade  numeric(14, 3) not null check (quantidade <> 0), -- negativo = saída
  motivo      text,
  referencia  text,
  user_id     uuid not null,
  criado_em   timestamptz not null default now(),
  foreign key (filial_id, org_id) references filiais(id, org_id),
  foreign key (produto_id, org_id) references produtos(id, org_id),
  foreign key (lote_id, org_id) references lotes(id, org_id)
);

-- ---------------------------------------------------- funções de contexto
-- SECURITY DEFINER para que as políticas consultem `membros` sem recursão.

create function app.user_id() returns uuid
language sql stable as $$
  select nullif(current_setting('app.user_id', true), '')::uuid
$$;

create function app.user_orgs() returns setof uuid
language sql stable security definer set search_path = public, app as $$
  select org_id from membros where user_id = app.user_id()
$$;

create function app.papel(p_org uuid) returns text
language sql stable security definer set search_path = public, app as $$
  select papel from membros where org_id = p_org and user_id = app.user_id()
$$;

create function app.user_filiais() returns setof uuid
language sql stable security definer set search_path = public, app as $$
  select f.id from filiais f
    join membros m on m.org_id = f.org_id
   where m.user_id = app.user_id() and m.papel in ('dono', 'gerente')
  union
  select mf.filial_id from membro_filiais mf
   where mf.user_id = app.user_id()
$$;

-- Cria a organização e torna o usuário atual o dono, de forma atômica.
create function app.criar_organizacao(p_nome text, p_cnpj text) returns uuid
language plpgsql security definer set search_path = public, app as $$
declare v_org uuid;
begin
  if app.user_id() is null then
    raise exception 'usuário não autenticado' using errcode = '42501';
  end if;
  insert into organizacoes (nome, cnpj) values (p_nome, p_cnpj) returning id into v_org;
  insert into membros (org_id, user_id, papel) values (v_org, app.user_id(), 'dono');
  return v_org;
end $$;

revoke all on all functions in schema app from public;
grant execute on all functions in schema app to lunor_app;

-- ----------------------------------------------------------------- RLS

alter table organizacoes               enable row level security;
alter table filiais                    enable row level security;
alter table membros                    enable row level security;
alter table membro_filiais             enable row level security;
alter table produtos                   enable row level security;
alter table fornecedores               enable row level security;
alter table produto_codigos_fornecedor enable row level security;
alter table compras                    enable row level security;
alter table lotes                      enable row level security;
alter table movimentos_estoque         enable row level security;

-- Organizações: leitura para membros; alteração só pelo dono.
create policy org_ler on organizacoes for select using (id in (select app.user_orgs()));
create policy org_alterar on organizacoes for update
  using (app.papel(id) = 'dono') with check (app.papel(id) = 'dono');

-- Filiais: cada um vê as suas; só o dono cria/altera.
-- (o teste por papel evita depender do snapshot de user_filiais() no INSERT ... RETURNING)
create policy filial_ler on filiais for select
  using (app.papel(org_id) in ('dono', 'gerente') or id in (select app.user_filiais()));
create policy filial_criar on filiais for insert with check (app.papel(org_id) = 'dono');
create policy filial_alterar on filiais for update
  using (app.papel(org_id) = 'dono') with check (app.papel(org_id) = 'dono');

-- Membros: visíveis dentro da organização; só o dono gerencia.
create policy membro_ler on membros for select using (org_id in (select app.user_orgs()));
create policy membro_gerir on membros for all
  using (app.papel(org_id) = 'dono') with check (app.papel(org_id) = 'dono');
create policy membro_filial_ler on membro_filiais for select using (org_id in (select app.user_orgs()));
create policy membro_filial_gerir on membro_filiais for all
  using (app.papel(org_id) = 'dono') with check (app.papel(org_id) = 'dono');

-- Cadastros da organização: todos leem; dono/gerente escrevem.
create policy produto_ler on produtos for select using (org_id in (select app.user_orgs()));
create policy produto_escrever on produtos for insert
  with check (app.papel(org_id) in ('dono', 'gerente'));
create policy produto_alterar on produtos for update
  using (app.papel(org_id) in ('dono', 'gerente'))
  with check (app.papel(org_id) in ('dono', 'gerente'));

create policy fornecedor_ler on fornecedores for select using (org_id in (select app.user_orgs()));
create policy fornecedor_escrever on fornecedores for insert
  with check (app.papel(org_id) in ('dono', 'gerente'));

create policy codforn_ler on produto_codigos_fornecedor for select using (org_id in (select app.user_orgs()));
create policy codforn_escrever on produto_codigos_fornecedor for insert
  with check (app.papel(org_id) in ('dono', 'gerente'));

-- Operação por filial: só quem tem acesso à filial.
create policy compra_ler on compras for select using (filial_id in (select app.user_filiais()));
create policy compra_criar on compras for insert
  with check (filial_id in (select app.user_filiais())
              and app.papel(org_id) in ('dono', 'gerente')
              and user_id = app.user_id());

create policy lote_ler on lotes for select using (filial_id in (select app.user_filiais()));
create policy lote_criar on lotes for insert with check (filial_id in (select app.user_filiais()));
create policy lote_alterar on lotes for update
  using (filial_id in (select app.user_filiais()))
  with check (filial_id in (select app.user_filiais()));

create policy mov_ler on movimentos_estoque for select using (filial_id in (select app.user_filiais()));
create policy mov_criar on movimentos_estoque for insert
  with check (filial_id in (select app.user_filiais()) and user_id = app.user_id());

-- ---------------------------------------------------------------- grants

grant select, update on organizacoes to lunor_app;
grant select, insert, update on filiais, produtos to lunor_app;
grant select, insert, update, delete on membros, membro_filiais to lunor_app;
grant select, insert on fornecedores, produto_codigos_fornecedor, compras, movimentos_estoque to lunor_app;
grant select, insert, update on lotes to lunor_app;

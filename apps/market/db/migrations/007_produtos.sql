-- Cadastro completo de produtos (Prompt 2).

-- --------------------------------------------------- categorias
-- Categoria (sem pai) e subcategoria (com pai), dentro de um departamento.
create table categorias (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references organizacoes(id) on delete cascade,
  nome          text not null check (length(trim(nome)) between 1 and 80),
  pai_id        uuid,
  criado_em     timestamptz not null default now(),
  unique (id, org_id),
  foreign key (pai_id, org_id) references categorias(id, org_id) on delete restrict
);
create unique index categorias_nome on categorias (org_id, coalesce(pai_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(nome));
alter table categorias enable row level security;
create policy categoria_ler on categorias for select using (org_id in (select app.user_orgs()));
create policy categoria_criar on categorias for insert with check (app.papel(org_id) in ('dono', 'gerente'));
create policy categoria_alterar on categorias for update
  using (app.papel(org_id) in ('dono', 'gerente')) with check (app.papel(org_id) in ('dono', 'gerente'));
create policy categoria_apagar on categorias for delete using (app.papel(org_id) in ('dono', 'gerente'));
grant select, insert, update, delete on categorias to lunor_app;

-- --------------------------------------------------- novos campos do produto
alter table produtos
  add column descricao        text check (length(descricao) <= 2000),
  add column codigo_interno   text check (codigo_interno ~ '^[A-Za-z0-9._-]{1,30}$'),
  add column marca            text check (length(marca) <= 80),
  add column fabricante       text check (length(fabricante) <= 120),
  add column categoria_id     uuid,
  add column subcategoria_id  uuid,
  add column unidade_compra   text check (unidade_compra in ('UN', 'KG', 'G', 'L', 'ML', 'CX', 'PCT', 'FD', 'DZ')),
  add column fator_compra     numeric(12, 3) not null default 1 check (fator_compra > 0),
  add column embalagem        text check (length(embalagem) <= 60),
  add column peso_kg          numeric(12, 4) check (peso_kg >= 0),
  add column volume_l         numeric(12, 4) check (volume_l >= 0),
  add column pesavel          boolean not null default false,
  add column custo_referencia numeric(14, 4) check (custo_referencia >= 0),
  add column estoque_maximo   numeric(14, 3) check (estoque_maximo >= 0),
  add column origem           smallint check (origem between 0 and 8),
  add column cfop_venda       char(4) check (cfop_venda ~ '^[0-9]{4}$'),
  add column cst_icms         text check (cst_icms ~ '^[0-9]{2,3}$'),
  add column aliquota_icms    numeric(5, 2) check (aliquota_icms between 0 and 100),
  add column obs_fiscal       text check (length(obs_fiscal) <= 500),
  add column controla_lote    boolean not null default false,
  add column atualizado_em    timestamptz not null default now(),
  add constraint produtos_minimo_maximo check (estoque_maximo is null or estoque_minimo is null or estoque_maximo >= estoque_minimo),
  add constraint produtos_categoria_fk foreign key (categoria_id, org_id) references categorias(id, org_id),
  add constraint produtos_subcategoria_fk foreign key (subcategoria_id, org_id) references categorias(id, org_id);

create unique index produtos_codigo_interno on produtos (org_id, lower(codigo_interno)) where codigo_interno is not null;
create index produtos_categoria on produtos (categoria_id);
create index produtos_subcategoria on produtos (subcategoria_id);
create index produtos_nome on produtos (org_id, lower(nome));

-- --------------------------------------------------- códigos adicionais
create table produto_codigos (
  org_id      uuid not null,
  produto_id  uuid not null,
  codigo      text not null check (codigo ~ '^[0-9]{8,14}$'),
  descricao   text check (length(descricao) <= 60),
  primary key (org_id, codigo),
  foreign key (produto_id, org_id) references produtos(id, org_id) on delete cascade
);
create index produto_codigos_produto on produto_codigos (produto_id);
alter table produto_codigos enable row level security;
create policy pcod_ler on produto_codigos for select using (org_id in (select app.user_orgs()));
create policy pcod_criar on produto_codigos for insert with check (app.papel(org_id) in ('dono', 'gerente'));
create policy pcod_apagar on produto_codigos for delete using (app.papel(org_id) in ('dono', 'gerente'));
grant select, insert, delete on produto_codigos to lunor_app;

-- Um código de barras identifica um único produto na organização, seja ele o
-- principal ou um adicional.
create function app.codigo_barras_livre() returns trigger
language plpgsql security definer set search_path = public, app as $$
begin
  if tg_table_name = 'produto_codigos' then
    if exists (select 1 from produtos where org_id = new.org_id and codigo_barras = new.codigo) then
      raise exception 'código de barras % já é o código principal de outro produto', new.codigo using errcode = '23505';
    end if;
  elsif new.codigo_barras is not null then
    if exists (select 1 from produto_codigos where org_id = new.org_id and codigo = new.codigo_barras and produto_id <> new.id) then
      raise exception 'código de barras % já está cadastrado como código adicional', new.codigo_barras using errcode = '23505';
    end if;
  end if;
  return new;
end $$;
create trigger produto_codigos_livre before insert on produto_codigos
  for each row execute function app.codigo_barras_livre();
create trigger produtos_codigo_livre before insert or update of codigo_barras on produtos
  for each row execute function app.codigo_barras_livre();

-- --------------------------------------------------- fornecedores do produto
create table produto_fornecedores (
  org_id         uuid not null,
  produto_id     uuid not null,
  fornecedor_id  uuid not null,
  principal      boolean not null default false,
  primary key (produto_id, fornecedor_id),
  foreign key (produto_id, org_id) references produtos(id, org_id) on delete cascade,
  foreign key (fornecedor_id, org_id) references fornecedores(id, org_id) on delete cascade
);
create unique index produto_fornecedor_principal on produto_fornecedores (produto_id) where principal;
create index produto_fornecedores_fornecedor on produto_fornecedores (fornecedor_id, org_id);
alter table produto_fornecedores enable row level security;
create policy pforn_ler on produto_fornecedores for select using (org_id in (select app.user_orgs()));
create policy pforn_criar on produto_fornecedores for insert with check (app.papel(org_id) in ('dono', 'gerente'));
create policy pforn_apagar on produto_fornecedores for delete using (app.papel(org_id) in ('dono', 'gerente'));
grant select, insert, delete on produto_fornecedores to lunor_app;

-- --------------------------------------------------- imagem
create table produto_imagens (
  produto_id     uuid primary key,
  org_id         uuid not null,
  mime           text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  dados          bytea not null check (octet_length(dados) <= 1048576),
  atualizado_em  timestamptz not null default now(),
  foreign key (produto_id, org_id) references produtos(id, org_id) on delete cascade
);
alter table produto_imagens enable row level security;
create policy pimg_ler on produto_imagens for select using (org_id in (select app.user_orgs()));
create policy pimg_criar on produto_imagens for insert with check (app.papel(org_id) in ('dono', 'gerente'));
create policy pimg_alterar on produto_imagens for update
  using (app.papel(org_id) in ('dono', 'gerente')) with check (app.papel(org_id) in ('dono', 'gerente'));
create policy pimg_apagar on produto_imagens for delete using (app.papel(org_id) in ('dono', 'gerente'));
grant select, insert, update, delete on produto_imagens to lunor_app;

-- Importação: o dono/gerente também pode atualizar fornecedores e o cadastro
-- de vínculos ao reorganizar o catálogo.
grant update (nome) on fornecedores to lunor_app;
create policy fornecedor_alterar on fornecedores for update
  using (app.papel(org_id) in ('dono', 'gerente')) with check (app.papel(org_id) in ('dono', 'gerente'));

-- Subcategoria precisa ser filha da categoria escolhida; categoria não pode ter pai.
create function app.categoria_coerente() returns trigger
language plpgsql security definer set search_path = public, app as $$
begin
  if new.categoria_id is not null and exists (select 1 from categorias where id = new.categoria_id and pai_id is not null) then
    raise exception 'a categoria escolhida é uma subcategoria' using errcode = '23514';
  end if;
  if new.subcategoria_id is not null and not exists (
    select 1 from categorias where id = new.subcategoria_id and pai_id = new.categoria_id) then
    raise exception 'a subcategoria não pertence à categoria escolhida' using errcode = '23514';
  end if;
  new.atualizado_em := now();
  return new;
end $$;
create trigger produtos_categoria_coerente before insert or update on produtos
  for each row execute function app.categoria_coerente();

-- Subcategoria não tem filhos (dois níveis).
create function app.categoria_dois_niveis() returns trigger
language plpgsql security definer set search_path = public, app as $$
begin
  if new.pai_id is not null and exists (select 1 from categorias where id = new.pai_id and pai_id is not null) then
    raise exception 'subcategoria não pode ter subcategorias' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger categorias_dois_niveis before insert or update on categorias
  for each row execute function app.categoria_dois_niveis();

revoke all on all functions in schema app from public;
grant execute on all functions in schema app to lunor_app;

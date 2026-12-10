-- Estoque completo (Prompt 4): locais, lotes completos, 11 tipos de
-- movimentação, transferência, reserva, ajuste e inventário com aprovação.
-- Regra mantida: saldo só muda por função do banco, sempre com registro.

-- --------------------------------------------------------- locais
create table locais (
  id         uuid primary key default gen_random_uuid(),
  org_id     uuid not null,
  filial_id  uuid not null,
  nome       text not null check (length(trim(nome)) between 1 and 60),
  tipo       text not null default 'deposito' check (tipo in ('loja', 'deposito', 'camara_fria', 'outro')),
  ativo      boolean not null default true,
  criado_em  timestamptz not null default now(),
  unique (id, org_id),
  unique (id, filial_id),
  foreign key (filial_id, org_id) references filiais(id, org_id) on delete cascade
);
create unique index locais_nome on locais (filial_id, lower(nome));
alter table locais enable row level security;
create policy local_ler on locais for select using (filial_id in (select app.user_filiais()));
create policy local_criar on locais for insert with check (app.papel(org_id) in ('dono', 'gerente') and filial_id in (select app.user_filiais()));
create policy local_alterar on locais for update
  using (app.papel(org_id) in ('dono', 'gerente')) with check (app.papel(org_id) in ('dono', 'gerente'));
grant select, insert, update on locais to lunor_app;

-- Toda loja nasce com a área de venda como local padrão.
create function app.criar_local_padrao() returns trigger
language plpgsql security definer set search_path = public, app as $$
begin
  insert into locais (org_id, filial_id, nome, tipo) values (new.org_id, new.id, 'Área de venda', 'loja');
  return new;
end $$;
create trigger filiais_local_padrao after insert on filiais for each row execute function app.criar_local_padrao();
insert into locais (org_id, filial_id, nome, tipo) select org_id, id, 'Área de venda', 'loja' from filiais;

create function app.local_padrao(p_filial uuid) returns uuid
language sql stable security definer set search_path = public, app as $$
  select id from locais where filial_id = p_filial and ativo order by (tipo = 'loja') desc, criado_em limit 1
$$;

-- --------------------------------------------------------- lotes completos
alter table lotes
  add column local_id            uuid,
  add column endereco            text check (length(endereco) <= 40),
  add column fornecedor_id       uuid,
  add column documento           text check (length(documento) <= 80),
  add column fabricacao          date,
  add column quantidade_inicial  numeric(14, 3),
  add column reservado           numeric(14, 3) not null default 0;
update lotes l set local_id = app.local_padrao(l.filial_id),
  quantidade_inicial = coalesce((select sum(m.quantidade) from movimentos_estoque m where m.lote_id = l.id and m.quantidade > 0), l.quantidade);
update lotes l set fornecedor_id = c.fornecedor_id, documento = coalesce(l.documento, 'NF-e ' || c.numero || '/' || c.serie)
  from compras c where c.id = l.compra_id;
alter table lotes
  alter column local_id set not null,
  alter column quantidade_inicial set not null,
  add constraint lotes_local_fk foreign key (local_id, filial_id) references locais(id, filial_id),
  add constraint lotes_fornecedor_fk foreign key (fornecedor_id, org_id) references fornecedores(id, org_id),
  add constraint lotes_reserva check (reservado >= 0 and reservado <= quantidade),
  add constraint lotes_fabricacao check (fabricacao is null or validade is null or fabricacao <= validade);
create index lotes_local on lotes (local_id) where quantidade > 0;

-- Preenche os dados novos quando o lote é criado pela aplicação.
create function app.completar_lote() returns trigger
language plpgsql security definer set search_path = public, app as $$
begin
  new.local_id := coalesce(new.local_id, app.local_padrao(new.filial_id));
  new.quantidade_inicial := coalesce(new.quantidade_inicial, new.quantidade);
  if new.compra_id is not null and new.fornecedor_id is null then
    select fornecedor_id into new.fornecedor_id from compras where id = new.compra_id;
  end if;
  return new;
end $$;
create trigger lotes_completar before insert on lotes for each row execute function app.completar_lote();

-- --------------------------------------------------------- movimentações
alter table movimentos_estoque drop constraint movimentos_estoque_tipo_check;
alter table movimentos_estoque
  add constraint movimentos_estoque_tipo_check check (tipo in (
    'entrada', 'saida', 'transferencia', 'ajuste', 'perda', 'avaria', 'devolucao', 'consumo',
    'reserva', 'liberacao', 'inventario')),
  add column unidade           text,
  add column local_id          uuid,
  add column destino_filial_id uuid,
  add column destino_local_id  uuid,
  add column documento         text check (length(documento) <= 80),
  add column operacao_id       uuid,
  add column usuario_email     text;
update movimentos_estoque m set unidade = p.unidade from produtos p where p.id = m.produto_id;
update movimentos_estoque m set local_id = l.local_id from lotes l where l.id = m.lote_id;
create index movimentos_operacao on movimentos_estoque (operacao_id) where operacao_id is not null;
create index movimentos_produto_data on movimentos_estoque (produto_id, criado_em desc);

-- Completa unidade, local e responsável de toda movimentação.
create function app.completar_movimento() returns trigger
language plpgsql security definer set search_path = public, app as $$
begin
  if new.unidade is null then select unidade into new.unidade from produtos where id = new.produto_id; end if;
  if new.local_id is null then select local_id into new.local_id from lotes where id = new.lote_id; end if;
  new.usuario_email := coalesce(new.usuario_email, app.user_email());
  return new;
end $$;
create trigger movimentos_completar before insert on movimentos_estoque for each row execute function app.completar_movimento();

-- --------------------------------------------------------- configuração de alertas
create table config_estoque (
  org_id          uuid primary key references organizacoes(id) on delete cascade,
  dias_alerta     integer not null default 7 check (dias_alerta between 1 and 180),
  dias_critico    integer not null default 3 check (dias_critico between 0 and 60),
  dias_parado     integer not null default 60 check (dias_parado between 7 and 365),
  atualizado_em   timestamptz not null default now(),
  check (dias_critico <= dias_alerta)
);
alter table config_estoque enable row level security;
create policy cfg_ler on config_estoque for select using (org_id in (select app.user_orgs()));
create policy cfg_gravar on config_estoque for insert with check (app.papel(org_id) in ('dono', 'gerente'));
create policy cfg_alterar on config_estoque for update
  using (app.papel(org_id) in ('dono', 'gerente')) with check (app.papel(org_id) in ('dono', 'gerente'));
grant select, insert, update on config_estoque to lunor_app;

-- --------------------------------------------------------- funções de movimentação

create function app.exigir_filial(p_org uuid, p_filial uuid) returns void
language plpgsql stable security definer set search_path = public, app as $$
begin
  if app.user_id() is null then raise exception 'usuário não autenticado' using errcode = '42501'; end if;
  if p_filial not in (select app.user_filiais()) or not exists (select 1 from filiais where id = p_filial and org_id = p_org) then
    raise exception 'sem acesso a esta filial' using errcode = '42501';
  end if;
end $$;

create function app.validar_quantidade(p_q numeric) returns void
language plpgsql immutable as $$
begin
  if p_q is null or p_q <= 0 or p_q <> round(p_q, 3) then raise exception 'quantidade inválida' using errcode = '22023'; end if;
end $$;

/*
 * Saída por FEFO (ou de um lote específico): venda, perda, avaria, consumo
 * interno, devolução ao fornecedor, ajuste e inventário. Respeita o saldo
 * reservado e trava os lotes. Devolve os lotes usados.
 */
create function app.baixar_estoque_v2(
  p_org uuid, p_filial uuid, p_produto uuid, p_quantidade numeric, p_tipo text,
  p_motivo text, p_referencia text, p_local uuid, p_documento text, p_lote uuid, p_operacao uuid
) returns table (lote_id uuid, quantidade numeric)
language plpgsql security definer set search_path = public, app as $$
declare
  v_restante numeric := p_quantidade;
  v_disponivel numeric;
  v_tirar numeric;
  l record;
begin
  perform app.exigir_filial(p_org, p_filial);
  if p_tipo not in ('saida', 'perda', 'avaria', 'consumo', 'devolucao', 'ajuste', 'inventario') then
    raise exception 'tipo de baixa inválido' using errcode = '22023';
  end if;
  if p_tipo in ('perda', 'avaria', 'ajuste', 'devolucao') and coalesce(trim(p_motivo), '') = '' then
    raise exception 'esta movimentação exige motivo' using errcode = '22023';
  end if;
  if p_tipo = 'ajuste' and app.papel(p_org) not in ('dono', 'gerente') then
    raise exception 'só dono ou gerente ajusta estoque' using errcode = '42501';
  end if;
  perform app.validar_quantidade(p_quantidade);

  perform 1 from lotes lt
   where lt.org_id = p_org and lt.filial_id = p_filial and lt.produto_id = p_produto and lt.quantidade > 0
     and (p_local is null or lt.local_id = p_local) and (p_lote is null or lt.id = p_lote)
   for update;
  select coalesce(sum(lt.quantidade - lt.reservado), 0) into v_disponivel
    from lotes lt
   where lt.org_id = p_org and lt.filial_id = p_filial and lt.produto_id = p_produto and lt.quantidade > 0
     and (p_local is null or lt.local_id = p_local) and (p_lote is null or lt.id = p_lote);
  if v_disponivel < p_quantidade then
    raise exception 'Estoque insuficiente: disponível %, solicitado %',
      to_char(v_disponivel, 'FM999999990.000'), to_char(p_quantidade, 'FM999999990.000') using errcode = 'LM001';
  end if;

  for l in
    select lt.id, lt.quantidade - lt.reservado as livre from lotes lt
     where lt.org_id = p_org and lt.filial_id = p_filial and lt.produto_id = p_produto and lt.quantidade - lt.reservado > 0
       and (p_local is null or lt.local_id = p_local) and (p_lote is null or lt.id = p_lote)
     order by lt.validade nulls last, lt.criado_em, lt.id
  loop
    exit when v_restante <= 0;
    v_tirar := least(v_restante, l.livre);
    update lotes set quantidade = lotes.quantidade - v_tirar where id = l.id;
    insert into movimentos_estoque (org_id, filial_id, produto_id, lote_id, tipo, quantidade, motivo, referencia, documento, operacao_id, user_id)
    values (p_org, p_filial, p_produto, l.id, p_tipo, -v_tirar, nullif(trim(p_motivo), ''), p_referencia, nullif(trim(p_documento), ''), p_operacao, app.user_id());
    v_restante := v_restante - v_tirar;
    lote_id := l.id;
    quantidade := v_tirar;
    return next;
  end loop;
end $$;

-- Assinatura antiga continua funcionando.
create or replace function app.baixar_estoque(
  p_org uuid, p_filial uuid, p_produto uuid, p_quantidade numeric, p_tipo text, p_motivo text, p_referencia text
) returns table (lote_id uuid, quantidade numeric)
language sql security definer set search_path = public, app as $$
  select * from app.baixar_estoque_v2(p_org, p_filial, p_produto, p_quantidade, p_tipo, p_motivo, p_referencia, null, null, null, null)
$$;

/*
 * Transferência entre locais da mesma loja ou entre lojas. Sai por FEFO da
 * origem e cria lotes espelho no destino (mesmo lote, validade, custo,
 * fornecedor e documento). Os dois lados levam o mesmo operacao_id.
 */
create function app.transferir(
  p_org uuid, p_filial uuid, p_local_origem uuid, p_filial_destino uuid, p_local_destino uuid,
  p_produto uuid, p_quantidade numeric, p_motivo text, p_documento text
) returns uuid
language plpgsql security definer set search_path = public, app as $$
declare
  v_op uuid := gen_random_uuid();
  v_restante numeric := p_quantidade;
  v_disponivel numeric;
  v_tirar numeric;
  v_novo uuid;
  l record;
begin
  perform app.exigir_filial(p_org, p_filial);
  perform app.exigir_filial(p_org, p_filial_destino);
  perform app.validar_quantidade(p_quantidade);
  if not exists (select 1 from locais where id = p_local_destino and filial_id = p_filial_destino and ativo) then
    raise exception 'local de destino inválido' using errcode = '22023';
  end if;
  if p_local_origem is not null and not exists (select 1 from locais where id = p_local_origem and filial_id = p_filial) then
    raise exception 'local de origem inválido' using errcode = '22023';
  end if;
  if p_local_origem = p_local_destino then
    raise exception 'origem e destino são o mesmo local' using errcode = '22023';
  end if;

  perform 1 from lotes lt where lt.org_id = p_org and lt.filial_id = p_filial and lt.produto_id = p_produto
     and lt.quantidade > 0 and (p_local_origem is null or lt.local_id = p_local_origem) and lt.local_id <> p_local_destino for update;
  select coalesce(sum(lt.quantidade - lt.reservado), 0) into v_disponivel from lotes lt
   where lt.org_id = p_org and lt.filial_id = p_filial and lt.produto_id = p_produto and lt.quantidade > 0
     and (p_local_origem is null or lt.local_id = p_local_origem) and lt.local_id <> p_local_destino;
  if v_disponivel < p_quantidade then
    raise exception 'Estoque insuficiente: disponível %, solicitado %',
      to_char(v_disponivel, 'FM999999990.000'), to_char(p_quantidade, 'FM999999990.000') using errcode = 'LM001';
  end if;

  for l in
    select lt.* from lotes lt
     where lt.org_id = p_org and lt.filial_id = p_filial and lt.produto_id = p_produto and lt.quantidade - lt.reservado > 0
       and (p_local_origem is null or lt.local_id = p_local_origem) and lt.local_id <> p_local_destino
     order by lt.validade nulls last, lt.criado_em, lt.id
  loop
    exit when v_restante <= 0;
    v_tirar := least(v_restante, l.quantidade - l.reservado);
    update lotes set quantidade = lotes.quantidade - v_tirar where id = l.id;
    insert into movimentos_estoque (org_id, filial_id, produto_id, lote_id, tipo, quantidade, motivo, documento, operacao_id,
                                    destino_filial_id, destino_local_id, user_id)
    values (p_org, p_filial, p_produto, l.id, 'transferencia', -v_tirar, nullif(trim(p_motivo), ''), nullif(trim(p_documento), ''), v_op,
            p_filial_destino, p_local_destino, app.user_id());
    insert into lotes (org_id, filial_id, produto_id, lote, validade, quantidade, custo_unitario, compra_id, local_id,
                       fornecedor_id, documento, fabricacao, quantidade_inicial)
    values (p_org, p_filial_destino, p_produto, l.lote, l.validade, v_tirar, l.custo_unitario, l.compra_id, p_local_destino,
            l.fornecedor_id, l.documento, l.fabricacao, v_tirar)
    returning id into v_novo;
    insert into movimentos_estoque (org_id, filial_id, produto_id, lote_id, tipo, quantidade, motivo, documento, operacao_id, user_id)
    values (p_org, p_filial_destino, p_produto, v_novo, 'transferencia', v_tirar, nullif(trim(p_motivo), ''), nullif(trim(p_documento), ''), v_op, app.user_id());
    v_restante := v_restante - v_tirar;
  end loop;
  return v_op;
end $$;

/* Reserva (separa saldo para pedido/encomenda) por FEFO, e liberação. */
create function app.reservar(
  p_org uuid, p_filial uuid, p_produto uuid, p_quantidade numeric, p_liberar boolean, p_motivo text, p_documento text
) returns numeric
language plpgsql security definer set search_path = public, app as $$
declare
  v_restante numeric := p_quantidade;
  v_base numeric;
  v_q numeric;
  l record;
begin
  perform app.exigir_filial(p_org, p_filial);
  perform app.validar_quantidade(p_quantidade);
  perform 1 from lotes lt where lt.org_id = p_org and lt.filial_id = p_filial and lt.produto_id = p_produto and lt.quantidade > 0 for update;
  select coalesce(sum(case when p_liberar then lt.reservado else lt.quantidade - lt.reservado end), 0) into v_base
    from lotes lt where lt.org_id = p_org and lt.filial_id = p_filial and lt.produto_id = p_produto and lt.quantidade > 0;
  if v_base < p_quantidade then
    if p_liberar then
      raise exception 'Reserva insuficiente: reservado %, solicitado %', to_char(v_base, 'FM999999990.000'), to_char(p_quantidade, 'FM999999990.000') using errcode = 'LM001';
    end if;
    raise exception 'Estoque insuficiente: disponível %, solicitado %', to_char(v_base, 'FM999999990.000'), to_char(p_quantidade, 'FM999999990.000') using errcode = 'LM001';
  end if;
  for l in
    select lt.id, lt.quantidade, lt.reservado from lotes lt
     where lt.org_id = p_org and lt.filial_id = p_filial and lt.produto_id = p_produto and lt.quantidade > 0
       and (case when p_liberar then lt.reservado > 0 else lt.quantidade - lt.reservado > 0 end)
     order by lt.validade nulls last, lt.criado_em, lt.id
  loop
    exit when v_restante <= 0;
    v_q := least(v_restante, case when p_liberar then l.reservado else l.quantidade - l.reservado end);
    update lotes set reservado = reservado + case when p_liberar then -v_q else v_q end where id = l.id;
    insert into movimentos_estoque (org_id, filial_id, produto_id, lote_id, tipo, quantidade, motivo, documento, user_id)
    values (p_org, p_filial, p_produto, l.id, case when p_liberar then 'liberacao' else 'reserva' end,
            case when p_liberar then -v_q else v_q end, nullif(trim(p_motivo), ''), nullif(trim(p_documento), ''), app.user_id());
    v_restante := v_restante - v_q;
  end loop;
  return p_quantidade;
end $$;

/*
 * Ajuste positivo (sobra) cria um lote com o custo médio atual; negativo usa
 * a baixa FEFO. Só dono/gerente. Usado também pela aprovação de inventário.
 */
create function app.ajustar_estoque(
  p_org uuid, p_filial uuid, p_produto uuid, p_delta numeric, p_tipo text, p_motivo text, p_referencia text, p_local uuid
) returns void
language plpgsql security definer set search_path = public, app as $$
declare v_custo numeric; v_lote uuid;
begin
  perform app.exigir_filial(p_org, p_filial);
  if app.papel(p_org) not in ('dono', 'gerente') then raise exception 'só dono ou gerente ajusta estoque' using errcode = '42501'; end if;
  if p_tipo not in ('ajuste', 'inventario') then raise exception 'tipo de ajuste inválido' using errcode = '22023'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'esta movimentação exige motivo' using errcode = '22023'; end if;
  if p_delta = 0 then return; end if;
  if p_delta < 0 then
    perform app.baixar_estoque_v2(p_org, p_filial, p_produto, -p_delta, p_tipo, p_motivo, p_referencia, p_local, null, null, null);
    return;
  end if;
  perform app.validar_quantidade(p_delta);
  select sum(quantidade * custo_unitario) filter (where custo_unitario is not null and quantidade > 0)
         / nullif(sum(quantidade) filter (where custo_unitario is not null and quantidade > 0), 0)
    into v_custo from lotes where filial_id = p_filial and produto_id = p_produto;
  if v_custo is null then select custo_referencia into v_custo from produtos where id = p_produto; end if;
  insert into lotes (org_id, filial_id, produto_id, lote, quantidade, custo_unitario, local_id, documento)
  values (p_org, p_filial, p_produto, null, p_delta, v_custo, coalesce(p_local, app.local_padrao(p_filial)), p_referencia)
  returning id into v_lote;
  insert into movimentos_estoque (org_id, filial_id, produto_id, lote_id, tipo, quantidade, motivo, referencia, user_id)
  values (p_org, p_filial, p_produto, v_lote, p_tipo, p_delta, p_motivo, p_referencia, app.user_id());
end $$;

-- --------------------------------------------------------- inventário
create table inventarios (
  id              uuid primary key default gen_random_uuid(),
  numero          integer not null,
  org_id          uuid not null,
  filial_id       uuid not null,
  tipo            text not null check (tipo in ('geral', 'rotativo')),
  departamentos   text[] not null default '{}',
  categorias      uuid[] not null default '{}',
  cega            boolean not null default true,
  segunda_contagem boolean not null default true,
  status          text not null default 'contagem' check (status in ('contagem', 'segunda_contagem', 'revisao', 'aprovado', 'cancelado')),
  observacao      text check (length(observacao) <= 500),
  criado_por      uuid not null,
  criado_em       timestamptz not null default now(),
  aprovado_por    uuid,
  aprovado_em     timestamptz,
  unique (id, org_id),
  unique (org_id, numero),
  foreign key (filial_id, org_id) references filiais(id, org_id)
);
create index inventarios_filial on inventarios (filial_id, criado_em desc);

create table inventario_itens (
  inventario_id   uuid not null references inventarios(id) on delete cascade,
  org_id          uuid not null,
  produto_id      uuid not null,
  saldo_sistema   numeric(14, 3) not null,
  contagem1       numeric(14, 3) check (contagem1 >= 0),
  contado1_por    uuid,
  contado1_em     timestamptz,
  contagem2       numeric(14, 3) check (contagem2 >= 0),
  contado2_por    uuid,
  contado2_em     timestamptz,
  ajustar         boolean not null default true,
  ajustado        numeric(14, 3),
  primary key (inventario_id, produto_id),
  foreign key (produto_id, org_id) references produtos(id, org_id)
);

alter table inventarios enable row level security;
alter table inventario_itens enable row level security;
create policy inv_ler on inventarios for select using (filial_id in (select app.user_filiais()));
create policy inv_criar on inventarios for insert
  with check (filial_id in (select app.user_filiais()) and app.papel(org_id) in ('dono', 'gerente') and criado_por = app.user_id());
create policy inv_alterar on inventarios for update
  using (filial_id in (select app.user_filiais()) and app.papel(org_id) in ('dono', 'gerente'))
  with check (app.papel(org_id) in ('dono', 'gerente'));
create policy invi_ler on inventario_itens for select
  using (exists (select 1 from inventarios i where i.id = inventario_id and i.filial_id in (select app.user_filiais())));
grant select, insert on inventarios to lunor_app;
grant update (status, observacao) on inventarios to lunor_app;
-- Contagem cega imposta pelo banco: o papel da aplicação NÃO lê saldo_sistema
-- nem escreve itens diretamente. Leitura comparativa só pela função abaixo
-- (dono/gerente); contagem só pela função de registrar.
grant select (inventario_id, org_id, produto_id, contagem1, contado1_por, contado1_em, contagem2, contado2_por, contado2_em, ajustar, ajustado)
  on inventario_itens to lunor_app;

/* Abre a sessão: lista os produtos dos setores escolhidos com o saldo do momento. */
create function app.abrir_inventario(
  p_org uuid, p_filial uuid, p_tipo text, p_departamentos text[], p_categorias uuid[],
  p_cega boolean, p_segunda boolean, p_limite integer, p_observacao text
) returns uuid
language plpgsql security definer set search_path = public, app as $$
declare v_id uuid;
begin
  perform app.exigir_filial(p_org, p_filial);
  if app.papel(p_org) not in ('dono', 'gerente') then raise exception 'só dono ou gerente abre inventário' using errcode = '42501'; end if;
  if p_tipo not in ('geral', 'rotativo') then raise exception 'tipo de inventário inválido' using errcode = '22023'; end if;
  -- Numeração própria de cada organização (1, 2, 3…), serializada por organização.
  perform pg_advisory_xact_lock(hashtext('inventario:' || p_org::text));
  insert into inventarios (numero, org_id, filial_id, tipo, departamentos, categorias, cega, segunda_contagem, observacao, criado_por)
  values ((select coalesce(max(numero), 0) + 1 from inventarios where org_id = p_org),
          p_org, p_filial, p_tipo, coalesce(p_departamentos, '{}'), coalesce(p_categorias, '{}'), p_cega, p_segunda, p_observacao, app.user_id())
  returning id into v_id;
  insert into inventario_itens (inventario_id, org_id, produto_id, saldo_sistema)
  select v_id, p_org, p.id, coalesce((select sum(quantidade) from lotes where produto_id = p.id and filial_id = p_filial), 0)
    from produtos p
   where p.org_id = p_org and p.ativo
     and (cardinality(coalesce(p_departamentos, '{}')) = 0 or p.departamento = any (p_departamentos))
     and (cardinality(coalesce(p_categorias, '{}')) = 0 or p.categoria_id = any (p_categorias) or p.subcategoria_id = any (p_categorias))
   order by
     -- rotativo: primeiro os que estão há mais tempo sem contagem aprovada, depois os de maior valor
     case when p_tipo = 'rotativo' then (select max(i.aprovado_em) from inventario_itens ii join inventarios i on i.id = ii.inventario_id
                                         where ii.produto_id = p.id and i.status = 'aprovado') end nulls first,
     p.nome
   limit case when p_tipo = 'rotativo' then greatest(coalesce(p_limite, 30), 1) else null end;
  return v_id;
end $$;

/* Registra uma contagem (rodada 1 ou 2). Somar = leitura por bipe; senão, substitui. */
create function app.registrar_contagem(p_inventario uuid, p_produto uuid, p_quantidade numeric, p_somar boolean) returns numeric
language plpgsql security definer set search_path = public, app as $$
declare v_inv inventarios; v_rodada int; v_total numeric;
begin
  select * into v_inv from inventarios where id = p_inventario for update;
  if v_inv.id is null then raise exception 'inventário não encontrado' using errcode = '22023'; end if;
  perform app.exigir_filial(v_inv.org_id, v_inv.filial_id);
  if v_inv.status not in ('contagem', 'segunda_contagem') then raise exception 'inventário não está em contagem' using errcode = '22023'; end if;
  if p_quantidade is null or p_quantidade < 0 or p_quantidade <> round(p_quantidade, 3) then raise exception 'quantidade inválida' using errcode = '22023'; end if;
  v_rodada := case when v_inv.status = 'segunda_contagem' then 2 else 1 end;
  if not exists (select 1 from inventario_itens where inventario_id = p_inventario and produto_id = p_produto) then
    if v_inv.tipo <> 'geral' or v_rodada = 2 then raise exception 'produto fora da lista deste inventário' using errcode = '22023'; end if;
    if not exists (select 1 from produtos where id = p_produto and org_id = v_inv.org_id and ativo) then raise exception 'produto não encontrado' using errcode = '22023'; end if;
    insert into inventario_itens (inventario_id, org_id, produto_id, saldo_sistema)
    values (p_inventario, v_inv.org_id, p_produto, coalesce((select sum(quantidade) from lotes where produto_id = p_produto and filial_id = v_inv.filial_id), 0));
  end if;
  if v_rodada = 1 then
    update inventario_itens set contagem1 = case when p_somar then coalesce(contagem1, 0) + p_quantidade else p_quantidade end,
           contado1_por = app.user_id(), contado1_em = now()
     where inventario_id = p_inventario and produto_id = p_produto returning contagem1 into v_total;
  else
    update inventario_itens set contagem2 = case when p_somar then coalesce(contagem2, 0) + p_quantidade else p_quantidade end,
           contado2_por = app.user_id(), contado2_em = now()
     where inventario_id = p_inventario and produto_id = p_produto returning contagem2 into v_total;
  end if;
  return v_total;
end $$;

/* Comparação com o saldo do sistema — só dono/gerente (contagem cega para os demais). */
create function app.comparar_inventario(p_inventario uuid)
returns table (produto_id uuid, saldo_sistema numeric, contagem1 numeric, contagem2 numeric, final numeric, diferenca numeric, ajustar boolean, ajustado numeric)
language plpgsql stable security definer set search_path = public, app as $$
declare v_inv inventarios;
begin
  select * into v_inv from inventarios where id = p_inventario;
  if v_inv.id is null then raise exception 'inventário não encontrado' using errcode = '22023'; end if;
  perform app.exigir_filial(v_inv.org_id, v_inv.filial_id);
  if app.papel(v_inv.org_id) not in ('dono', 'gerente') and v_inv.cega then
    raise exception 'contagem cega: só dono ou gerente vê o saldo do sistema' using errcode = '42501';
  end if;
  return query
    select ii.produto_id, ii.saldo_sistema, ii.contagem1, ii.contagem2,
           coalesce(ii.contagem2, ii.contagem1) as final,
           coalesce(ii.contagem2, ii.contagem1) - ii.saldo_sistema as diferenca,
           ii.ajustar, ii.ajustado
      from inventario_itens ii where ii.inventario_id = p_inventario;
end $$;

/* Avança a sessão: 1ª contagem → 2ª contagem (só itens divergentes) → revisão. */
create function app.avancar_inventario(p_inventario uuid) returns text
language plpgsql security definer set search_path = public, app as $$
declare v_inv inventarios; v_novo text;
begin
  select * into v_inv from inventarios where id = p_inventario for update;
  perform app.exigir_filial(v_inv.org_id, v_inv.filial_id);
  if app.papel(v_inv.org_id) not in ('dono', 'gerente') then raise exception 'só dono ou gerente conduz o inventário' using errcode = '42501'; end if;
  if v_inv.status = 'contagem' then
    v_novo := case when v_inv.segunda_contagem and exists (
      select 1 from inventario_itens where inventario_id = p_inventario and contagem1 is not null and contagem1 <> saldo_sistema)
      then 'segunda_contagem' else 'revisao' end;
  elsif v_inv.status = 'segunda_contagem' then
    v_novo := 'revisao';
  else
    raise exception 'o inventário não pode avançar desta etapa' using errcode = '22023';
  end if;
  update inventarios set status = v_novo where id = p_inventario;
  return v_novo;
end $$;

/* Itens que precisam de segunda contagem (divergentes na primeira). */
create function app.itens_segunda_contagem(p_inventario uuid) returns setof uuid
language sql stable security definer set search_path = public, app as $$
  select produto_id from inventario_itens
   where inventario_id = p_inventario and contagem1 is not null and contagem1 <> saldo_sistema
$$;

create function app.marcar_ajuste(p_inventario uuid, p_produto uuid, p_ajustar boolean) returns void
language plpgsql security definer set search_path = public, app as $$
declare v_inv inventarios;
begin
  select * into v_inv from inventarios where id = p_inventario;
  perform app.exigir_filial(v_inv.org_id, v_inv.filial_id);
  if app.papel(v_inv.org_id) not in ('dono', 'gerente') then raise exception 'só dono ou gerente aprova ajustes' using errcode = '42501'; end if;
  if v_inv.status <> 'revisao' then raise exception 'ajustes só na revisão' using errcode = '22023'; end if;
  update inventario_itens set ajustar = p_ajustar where inventario_id = p_inventario and produto_id = p_produto;
end $$;

/*
 * Aprovação: só aqui o estoque muda. Para cada item marcado e com diferença,
 * aplica (contado − saldo do momento da abertura) como movimentação do tipo
 * inventário, com a referência INV-<número>. Itens não contados ficam como
 * estão, a menos que p_zerar_nao_contados (inventário geral completo).
 */
create function app.aprovar_inventario(p_inventario uuid, p_zerar_nao_contados boolean) returns integer
language plpgsql security definer set search_path = public, app as $$
declare v_inv inventarios; it record; v_delta numeric; v_n integer := 0; v_ref text;
begin
  select * into v_inv from inventarios where id = p_inventario for update;
  perform app.exigir_filial(v_inv.org_id, v_inv.filial_id);
  if app.papel(v_inv.org_id) not in ('dono', 'gerente') then raise exception 'só dono ou gerente aprova ajustes' using errcode = '42501'; end if;
  if v_inv.status <> 'revisao' then raise exception 'o inventário precisa estar em revisão para aprovar' using errcode = '22023'; end if;
  v_ref := 'INV-' || v_inv.numero;
  for it in select * from inventario_itens where inventario_id = p_inventario and ajustar order by produto_id loop
    if coalesce(it.contagem2, it.contagem1) is null and not (p_zerar_nao_contados and v_inv.tipo = 'geral') then continue; end if;
    v_delta := coalesce(it.contagem2, it.contagem1, 0) - it.saldo_sistema;
    -- Se houve saída depois da abertura, não baixa mais do que existe agora.
    v_delta := greatest(v_delta, -coalesce((select sum(quantidade - reservado) from lotes
                                              where filial_id = v_inv.filial_id and produto_id = it.produto_id), 0));
    if v_delta = 0 then continue; end if;
    perform app.ajustar_estoque(v_inv.org_id, v_inv.filial_id, it.produto_id, v_delta, 'inventario',
      'inventário ' || v_ref || ': contado ' || coalesce(it.contagem2, it.contagem1, 0) || ', sistema ' || it.saldo_sistema, v_ref, null);
    update inventario_itens set ajustado = v_delta where inventario_id = p_inventario and produto_id = it.produto_id;
    v_n := v_n + 1;
  end loop;
  update inventarios set status = 'aprovado', aprovado_por = app.user_id(), aprovado_em = now() where id = p_inventario;
  return v_n;
end $$;

revoke all on all functions in schema app from public;
grant execute on all functions in schema app to lunor_app;

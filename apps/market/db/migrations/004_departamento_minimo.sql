-- Departamento do produto (base dos módulos Açougue, Padaria, Hortifrúti, Rotisseria)
-- e estoque mínimo por produto (alerta de reposição).

alter table produtos
  add column departamento text not null default 'mercearia'
    check (departamento in ('mercearia', 'acougue', 'padaria', 'hortifruti', 'rotisseria',
                            'frios', 'bebidas', 'limpeza', 'higiene', 'congelados', 'outros')),
  add column estoque_minimo numeric(14, 3) check (estoque_minimo >= 0);

create index produtos_departamento on produtos (org_id, departamento);

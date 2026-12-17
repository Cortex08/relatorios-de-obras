-- Relatórios de Obras — schema inicial
-- Hierarquia: contrato -> núcleo -> rua -> relatório -> fotos
-- tipos_servico são globais por contrato
-- modelos_pdf ligam contrato + tipo_servico (ou contrato apenas = padrão do contrato, ou nenhum = padrão geral)

create extension if not exists "pgcrypto";

-- ========== PERFIS ==========
-- Perfil de usuário interno (sem cadastro público: contas são provisionadas via Auth admin)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null,
  email text not null,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "usuarios veem proprio perfil"
  on public.profiles for select
  to authenticated
  using ( (select auth.uid()) = id );

create policy "usuarios atualizam proprio perfil"
  on public.profiles for update
  to authenticated
  using ( (select auth.uid()) = id )
  with check ( (select auth.uid()) = id );

-- ========== CONTRATOS ==========
create table public.contratos (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  codigo text not null unique,
  logo_path text,
  documento_referencia_path text,
  created_at timestamptz not null default now(),
  created_by uuid not null references public.profiles(id)
);

alter table public.contratos enable row level security;

create policy "usuarios autenticados leem contratos"
  on public.contratos for select to authenticated using ( true );
create policy "usuarios autenticados criam contratos"
  on public.contratos for insert to authenticated with check ( (select auth.uid()) = created_by );
create policy "usuarios autenticados atualizam contratos"
  on public.contratos for update to authenticated using ( true ) with check ( true );
create policy "usuarios autenticados excluem contratos"
  on public.contratos for delete to authenticated using ( true );

-- ========== NÚCLEOS ==========
create table public.nucleos (
  id uuid primary key default gen_random_uuid(),
  contrato_id uuid not null references public.contratos(id) on delete restrict,
  nome text not null,
  bairro text,
  cidade text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid not null references public.profiles(id),
  unique (contrato_id, nome)
);

alter table public.nucleos enable row level security;
create policy "ler nucleos" on public.nucleos for select to authenticated using (true);
create policy "criar nucleos" on public.nucleos for insert to authenticated with check ( (select auth.uid()) = created_by );
create policy "atualizar nucleos" on public.nucleos for update to authenticated using (true) with check (true);
create policy "excluir nucleos" on public.nucleos for delete to authenticated using (true);

create index on public.nucleos (contrato_id);

-- ========== RUAS ==========
create table public.ruas (
  id uuid primary key default gen_random_uuid(),
  nucleo_id uuid not null references public.nucleos(id) on delete restrict,
  nome text not null,
  created_at timestamptz not null default now(),
  created_by uuid not null references public.profiles(id),
  unique (nucleo_id, nome)
);

alter table public.ruas enable row level security;
create policy "ler ruas" on public.ruas for select to authenticated using (true);
create policy "criar ruas" on public.ruas for insert to authenticated with check ( (select auth.uid()) = created_by );
create policy "atualizar ruas" on public.ruas for update to authenticated using (true) with check (true);
create policy "excluir ruas" on public.ruas for delete to authenticated using (true);

create index on public.ruas (nucleo_id);

-- ========== TIPOS DE SERVIÇO ==========
create table public.tipos_servico (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique,
  created_at timestamptz not null default now(),
  created_by uuid not null references public.profiles(id)
);

alter table public.tipos_servico enable row level security;
create policy "ler tipos_servico" on public.tipos_servico for select to authenticated using (true);
create policy "criar tipos_servico" on public.tipos_servico for insert to authenticated with check ( (select auth.uid()) = created_by );
create policy "atualizar tipos_servico" on public.tipos_servico for update to authenticated using (true) with check (true);
create policy "excluir tipos_servico" on public.tipos_servico for delete to authenticated using (true);

-- ========== RELATÓRIOS ==========
create table public.relatorios (
  id uuid primary key default gen_random_uuid(),
  contrato_id uuid not null references public.contratos(id) on delete restrict,
  nucleo_id uuid not null references public.nucleos(id) on delete restrict,
  rua_id uuid not null references public.ruas(id) on delete restrict,
  numero text not null,
  complemento text, -- ex: "C/1 C/2" (normalizado, apresentação)
  tipo_servico_id uuid not null references public.tipos_servico(id) on delete restrict,
  hidrometros text[] not null default '{}',
  data_inicio date,
  data_fim date,
  created_at timestamptz not null default now(),
  created_by uuid not null references public.profiles(id),
  origem text not null default 'manual', -- manual | lote | planilha
  -- impede duplicidade por contrato+rua+numero+complemento (complemento null tratado como '')
  constraint relatorios_unicidade unique (contrato_id, rua_id, numero, complemento_normalizado)
);

-- coluna gerada para normalizar null -> '' na constraint de unicidade
alter table public.relatorios add column complemento_normalizado text
  generated always as (coalesce(complemento, '')) stored;

alter table public.relatorios enable row level security;
create policy "ler relatorios" on public.relatorios for select to authenticated using (true);
create policy "criar relatorios" on public.relatorios for insert to authenticated with check ( (select auth.uid()) = created_by );
create policy "atualizar relatorios" on public.relatorios for update to authenticated using (true) with check (true);
create policy "excluir relatorios" on public.relatorios for delete to authenticated using (true);

create index on public.relatorios (contrato_id);
create index on public.relatorios (nucleo_id);
create index on public.relatorios (rua_id);
create index on public.relatorios (tipo_servico_id);
create index on public.relatorios (created_at);

-- valida que rua pertence ao nucleo informado, e nucleo pertence ao contrato informado
create or replace function public.valida_hierarquia_relatorio()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.ruas r
    join public.nucleos n on n.id = r.nucleo_id
    where r.id = new.rua_id and n.id = new.nucleo_id and n.contrato_id = new.contrato_id
  ) then
    raise exception 'Rua % não pertence ao núcleo % do contrato %', new.rua_id, new.nucleo_id, new.contrato_id;
  end if;
  return new;
end;
$$;

create trigger trg_valida_hierarquia_relatorio
  before insert or update on public.relatorios
  for each row execute function public.valida_hierarquia_relatorio();

-- ========== FOTOS ==========
create table public.fotos (
  id uuid primary key default gen_random_uuid(),
  relatorio_id uuid not null references public.relatorios(id) on delete cascade,
  storage_path text not null,
  descricao text,
  descricao_automatica boolean not null default true, -- false quando o usuário editou manualmente
  ordem integer not null default 0,
  is_hidrometro boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.fotos enable row level security;
create policy "ler fotos" on public.fotos for select to authenticated using (true);
create policy "criar fotos" on public.fotos for insert to authenticated with check (true);
create policy "atualizar fotos" on public.fotos for update to authenticated using (true) with check (true);
create policy "excluir fotos" on public.fotos for delete to authenticated using (true);

create index on public.fotos (relatorio_id, ordem);

-- ========== MODELOS DE PDF ==========
create table public.modelos_pdf (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  contrato_id uuid references public.contratos(id) on delete cascade, -- null = padrão geral
  tipo_servico_id uuid references public.tipos_servico(id) on delete cascade, -- null = padrão do contrato
  config jsonb not null default '{}', -- cores, fontes, margens, campos exibidos, etc.
  logo_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid not null references public.profiles(id),
  -- apenas um modelo específico ativo por (contrato, tipo_servico); um padrão por contrato; um padrão geral
  unique (contrato_id, tipo_servico_id)
);

alter table public.modelos_pdf enable row level security;
create policy "ler modelos_pdf" on public.modelos_pdf for select to authenticated using (true);
create policy "criar modelos_pdf" on public.modelos_pdf for insert to authenticated with check ( (select auth.uid()) = created_by );
create policy "atualizar modelos_pdf" on public.modelos_pdf for update to authenticated using (true) with check (true);
create policy "excluir modelos_pdf" on public.modelos_pdf for delete to authenticated using (true);

-- ========== DOCUMENTOS GERADOS (cache) ==========
create table public.documentos_gerados (
  id uuid primary key default gen_random_uuid(),
  relatorio_id uuid not null references public.relatorios(id) on delete cascade,
  tipo text not null check (tipo in ('pdf','docx')),
  storage_path text not null,
  modelo_pdf_id uuid references public.modelos_pdf(id) on delete set null,
  gerado_em timestamptz not null default now(),
  unique (relatorio_id, tipo)
);

alter table public.documentos_gerados enable row level security;
create policy "ler documentos_gerados" on public.documentos_gerados for select to authenticated using (true);
create policy "criar documentos_gerados" on public.documentos_gerados for insert to authenticated with check (true);
create policy "atualizar documentos_gerados" on public.documentos_gerados for update to authenticated using (true) with check (true);
create policy "excluir documentos_gerados" on public.documentos_gerados for delete to authenticated using (true);

-- trigger: criar perfil automaticamente ao criar usuário (provisionamento administrativo)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, nome, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'nome', split_part(new.email, '@', 1)), new.email);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

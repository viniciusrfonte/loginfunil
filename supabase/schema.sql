-- =====================================================================
--  CRM RHINO MÁQUINAS · Banco de dados (Supabase / PostgreSQL)
--  Funil Padrão: 1 Sem contato · 2 Em qualificação · 3 Em andamento
--  4 Proposta enviada · 5 Em fechamento · 6 Máquina vendida
--  7 Interesse futuro · 8 Desqualificado
--
--  Como usar: cole TODO este arquivo no SQL Editor do Supabase e clique
--  em "Run". Pode ser executado mais de uma vez sem perder dados.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. USUÁRIOS E PERFIS DE ACESSO
-- ---------------------------------------------------------------------
do $$ begin
  create type public.papel as enum ('admin', 'gestor', 'vendedor');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  nome        text not null,
  email       text,
  papel       public.papel not null default 'vendedor',
  ativo       boolean not null default true,
  created_at  timestamptz not null default now()
);

-- Papel do usuário logado (nulo se inativo ou sem perfil)
create or replace function public.meu_papel()
returns public.papel language sql stable security definer set search_path = public as $$
  select papel from public.profiles where id = auth.uid() and ativo
$$;

create or replace function public.eh_gestao()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.meu_papel() in ('admin', 'gestor'), false)
$$;

create or replace function public.eh_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.meu_papel() = 'admin', false)
$$;

create or replace function public.usuario_ativo()
returns boolean language sql stable security definer set search_path = public as $$
  select public.meu_papel() is not null
$$;

-- Cria o perfil automaticamente quando um usuário é cadastrado.
-- O PRIMEIRO usuário do sistema vira Administrador (ativo). Os demais entram
-- como Vendedor INATIVO: só acessam depois que o administrador libera
-- (a tela Usuários do CRM já cadastra e libera em um passo só).
create or replace function public.criar_perfil_novo_usuario()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, nome, email, papel, ativo)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'nome', ''), split_part(new.email, '@', 1)),
    new.email,
    case when exists (select 1 from public.profiles) then 'vendedor'::public.papel
         else 'admin'::public.papel end,
    not exists (select 1 from public.profiles)   -- demais usuários começam inativos até o admin liberar
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.criar_perfil_novo_usuario();

-- ---------------------------------------------------------------------
-- 2. LEADS / OPORTUNIDADES
-- ---------------------------------------------------------------------
create table if not exists public.leads (
  id                          uuid primary key default gen_random_uuid(),
  -- Dados do cliente
  nome                        text not null,           -- nome do contato
  empresa                     text,
  cnpj                        text,
  telefone                    text,
  whatsapp                    text,
  email                       text,
  cidade                      text,
  estado                      text,
  setor                       text,                    -- setor de atuação
  origem                      text,                    -- fonte do lead
  -- Interesse comercial
  produto_interesse           text,                    -- Router CNC / Laser / Outros equipamentos
  maquina_interesse           text,                    -- modelo e configuração
  valor_estimado              numeric(14, 2),
  -- Funil
  etapa                       smallint not null default 1 check (etapa between 1 and 8),
  etapa_anterior              smallint check (etapa_anterior between 1 and 8),
  etapa_desde                 timestamptz not null default now(),
  status                      text generated always as (
                                case etapa when 6 then 'ganho' when 8 then 'perdido' else 'aberto' end
                              ) stored,
  vendedor_id                 uuid not null references public.profiles (id),
  criado_por                  uuid references public.profiles (id),
  -- Qualificação (perguntas do treinamento)
  necessidade_confirmada      boolean not null default false,
  uso_maquina                 text,                    -- para que vai usar
  respostas                   jsonb not null default '{}'::jsonb,
  sinais_quentes              text[] not null default '{}',
  classificacao               text check (classificacao in ('alto', 'desenvolvimento', 'sem_perfil')),
  -- Proposta e fechamento
  cliente_pediu_proposta      boolean not null default false,
  decidiu_compra              boolean not null default false,
  dados_contrato_solicitados  boolean not null default false,
  pedido_assinado             boolean not null default false,
  pagamento_confirmado        boolean not null default false,  -- entrada paga ou financiamento aprovado
  -- Saídas
  motivo_espera               text,                    -- Interesse futuro
  justificativa_perda         text,                    -- Desqualificado
  anotacao_perda              text,
  -- Controle
  ultimo_contato              timestamptz,
  fechado_em                  timestamptz,
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now(),
  constraint perdido_com_justificativa check (etapa <> 8 or coalesce(trim(justificativa_perda), '') <> '')
);

create index if not exists leads_vendedor_idx on public.leads (vendedor_id);
create index if not exists leads_etapa_idx    on public.leads (etapa);
create index if not exists leads_created_idx  on public.leads (created_at desc);
create index if not exists leads_fechado_idx  on public.leads (fechado_em);

-- ---------------------------------------------------------------------
-- 3. ATIVIDADES (contatos registrados, tarefas e follow-ups)
-- ---------------------------------------------------------------------
create table if not exists public.atividades (
  id             uuid primary key default gen_random_uuid(),
  lead_id        uuid not null references public.leads (id) on delete cascade,
  tipo           text not null check (tipo in ('ligacao', 'whatsapp', 'email', 'reuniao', 'visita', 'nota', 'tarefa')),
  descricao      text,
  agendada_para  timestamptz,            -- preenchido = tarefa/follow-up programado
  concluida_em   timestamptz,            -- preenchido = atividade realizada
  usuario_id     uuid references public.profiles (id) default auth.uid(),
  created_at     timestamptz not null default now()
);
create index if not exists atividades_lead_idx on public.atividades (lead_id, created_at desc);
create index if not exists atividades_pendentes_idx on public.atividades (agendada_para) where concluida_em is null;

-- ---------------------------------------------------------------------
-- 4. PROPOSTAS COMERCIAIS
-- ---------------------------------------------------------------------
create table if not exists public.propostas (
  id            uuid primary key default gen_random_uuid(),
  lead_id       uuid not null references public.leads (id) on delete cascade,
  produto       text not null,
  configuracao  text,
  valor         numeric(14, 2) not null check (valor >= 0),
  enviada_em    date not null default current_date,
  observacoes   text,
  usuario_id    uuid references public.profiles (id) default auth.uid(),
  created_at    timestamptz not null default now()
);
create index if not exists propostas_lead_idx on public.propostas (lead_id);

-- ---------------------------------------------------------------------
-- 4b. MÁQUINAS DO LEAD (uma ou mais, cada uma com seu valor)
--     O total vai para leads.valor_estimado e os nomes para
--     leads.maquina_interesse, automaticamente.
-- ---------------------------------------------------------------------
create table if not exists public.lead_maquinas (
  id          uuid primary key default gen_random_uuid(),
  lead_id     uuid not null references public.leads (id) on delete cascade,
  maquina     text not null,
  valor       numeric(14, 2) check (valor >= 0),
  created_at  timestamptz not null default now()
);
create index if not exists lead_maquinas_lead_idx on public.lead_maquinas (lead_id);

-- ---------------------------------------------------------------------
-- 5. HISTÓRICO (mudanças de etapa e alterações de dados)
-- ---------------------------------------------------------------------
create table if not exists public.historico_etapas (
  id          uuid primary key default gen_random_uuid(),
  lead_id     uuid not null references public.leads (id) on delete cascade,
  de          smallint,
  para        smallint not null,
  observacao  text,
  usuario_id  uuid references public.profiles (id),
  created_at  timestamptz not null default now()
);
create index if not exists historico_lead_idx on public.historico_etapas (lead_id, created_at);

create table if not exists public.lead_alteracoes (
  id          uuid primary key default gen_random_uuid(),
  lead_id     uuid not null references public.leads (id) on delete cascade,
  alteracoes  jsonb not null,
  usuario_id  uuid references public.profiles (id),
  created_at  timestamptz not null default now()
);
create index if not exists alteracoes_lead_idx on public.lead_alteracoes (lead_id, created_at);

-- ---------------------------------------------------------------------
-- 6. REGRAS DO FUNIL (validadas no banco, não dá para burlar pela tela)
-- ---------------------------------------------------------------------

-- Movimentos permitidos entre etapas
create or replace function public.transicao_permitida(de smallint, para smallint, anterior smallint)
returns boolean language sql immutable as $$
  select case
    when de = para then true
    when de = 1 then para = 2                                   -- só para Em qualificação
    when de between 2 and 5 then para = de + 1                  -- avança uma etapa por vez
                                 or para in (7, 8)              -- saídas
                                 or para between 2 and de - 1   -- volta etapas
    when de = 7 then para = 3                                   -- Interesse futuro volta para Em andamento
    when de = 8 then para = anterior                            -- reabre na etapa em que estava
    else false                                                  -- Máquina vendida é final
  end
$$;

-- O que falta para o lead entrar na etapa de destino
create or replace function public.pendencias_etapa(l public.leads, destino smallint)
returns text[] language plpgsql stable security definer set search_path = public as $$
declare p text[] := '{}';
begin
  if destino = 2 then
    if coalesce(trim(l.whatsapp), '') = '' and coalesce(trim(l.telefone), '') = '' then p := p || 'WhatsApp'::text; end if;
  elsif destino = 3 then
    if coalesce(trim(l.nome), '') = '' then p := p || 'Nome do contato'::text; end if;
    if coalesce(trim(l.setor), '') = '' then p := p || 'Setor de atuação'::text; end if;
    if coalesce(trim(l.origem), '') = '' then p := p || 'Origem do lead'::text; end if;
    if not l.necessidade_confirmada then p := p || 'Necessidade real de máquina confirmada'::text; end if;
  elsif destino = 4 then
    if coalesce(trim(l.email), '') = '' then p := p || 'E-mail'::text; end if;
    if coalesce(trim(l.cidade), '') = '' then p := p || 'Cidade'::text; end if;
    if coalesce(trim(l.estado), '') = '' then p := p || 'Estado'::text; end if;
    if not exists (select 1 from lead_maquinas m where m.lead_id = l.id) then
      p := p || 'Máquina'::text;
    end if;
    if not exists (select 1 from lead_maquinas m where m.lead_id = l.id)
       or exists (select 1 from lead_maquinas m where m.lead_id = l.id and coalesce(m.valor, 0) <= 0) then
      p := p || 'Valor de cada máquina'::text;
    end if;
  elsif destino = 5 then
    if not l.decidiu_compra then p := p || 'Cliente decidiu pela compra'::text; end if;
    if not l.dados_contrato_solicitados then p := p || 'Dados para contrato solicitados'::text; end if;
  elsif destino = 6 then
    if not l.pedido_assinado then p := p || 'Pedido assinado'::text; end if;
    if not l.pagamento_confirmado then p := p || 'Entrada paga ou financiamento aprovado'::text; end if;
  elsif destino = 7 then
    if coalesce(trim(l.motivo_espera), '') = '' then p := p || 'Motivo da espera'::text; end if;
    if not exists (select 1 from atividades a where a.lead_id = l.id and a.concluida_em is null
                   and a.agendada_para is not null and a.agendada_para >= now() - interval '1 day') then
      p := p || 'Tarefa futura para retomar o contato'::text;
    end if;
  elsif destino = 8 then
    if coalesce(trim(l.justificativa_perda), '') = '' then p := p || 'Justificativa da desqualificação'::text; end if;
  end if;
  return p;
end $$;

create or replace function public.leads_antes_inserir()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.usuario_ativo() and auth.uid() is not null then
    raise exception 'Usuário inativo.';
  end if;
  new.etapa := 1;                       -- todo lead começa em Sem contato (não pula etapas)
  new.etapa_anterior := null;
  new.etapa_desde := now();
  new.criado_por := coalesce(new.criado_por, auth.uid());
  new.vendedor_id := coalesce(new.vendedor_id, auth.uid());
  if auth.uid() is not null and new.vendedor_id <> auth.uid() and not public.eh_gestao() then
    raise exception 'Vendedor só pode cadastrar leads para si mesmo.';
  end if;
  return new;
end $$;

create or replace function public.leads_antes_atualizar()
returns trigger language plpgsql security definer set search_path = public as $$
declare pend text[];
begin
  new.updated_at := now();
  new.created_at := old.created_at;
  new.criado_por := old.criado_por;

  if new.vendedor_id is distinct from old.vendedor_id and auth.uid() is not null and not public.eh_gestao() then
    raise exception 'Apenas gestor ou administrador pode transferir oportunidades.';
  end if;

  if new.etapa is distinct from old.etapa then
    if not public.transicao_permitida(old.etapa, new.etapa, old.etapa_anterior) then
      raise exception 'Movimento não permitido pelo Funil Padrão (etapa % para %).', old.etapa, new.etapa;
    end if;
    -- Valida critérios ao avançar, ao sair do funil e ao voltar de Interesse futuro
    if (new.etapa > old.etapa and new.etapa <= 6) or new.etapa in (7, 8) or old.etapa = 7 then
      pend := public.pendencias_etapa(new, new.etapa);
      if coalesce(array_length(pend, 1), 0) > 0 then
        raise exception 'Faltam itens para esta etapa: %', array_to_string(pend, '; ');
      end if;
    end if;
    new.etapa_anterior := old.etapa;
    new.etapa_desde := now();
    new.fechado_em := case when new.etapa in (6, 8) then now() else null end;
    if old.etapa = 8 then
      new.justificativa_perda := null;   -- reaberto: a justificativa fica no histórico
      new.anotacao_perda := null;
    end if;
  else
    new.etapa_anterior := old.etapa_anterior;
    new.etapa_desde := old.etapa_desde;
    new.fechado_em := old.fechado_em;
  end if;
  return new;
end $$;

create or replace function public.leads_depois_inserir()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into historico_etapas (lead_id, de, para, usuario_id, observacao)
  values (new.id, null, new.etapa, auth.uid(), 'Lead cadastrado');
  return new;
end $$;

create or replace function public.leads_depois_atualizar()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.etapa is distinct from old.etapa then
    insert into historico_etapas (lead_id, de, para, usuario_id, observacao)
    values (new.id, old.etapa, new.etapa, auth.uid(),
      case new.etapa
        when 8 then 'Justificativa: ' || new.justificativa_perda || coalesce(' · ' || nullif(new.anotacao_perda, ''), '')
        when 7 then 'Motivo da espera: ' || new.motivo_espera
        else case when old.etapa = 8 then 'Reaberto (antes: ' || coalesce(old.justificativa_perda, '') || ')' end
      end);
  end if;

  insert into lead_alteracoes (lead_id, usuario_id, alteracoes)
  select new.id, auth.uid(), jsonb_object_agg(n.key, jsonb_build_object('de', o.value, 'para', n.value))
  from jsonb_each(to_jsonb(new)) n
  join jsonb_each(to_jsonb(old)) o using (key)
  where n.value is distinct from o.value
    and n.key not in ('updated_at', 'etapa_desde', 'ultimo_contato', 'etapa_anterior', 'fechado_em', 'status')
  having count(*) > 0;
  return new;
end $$;

drop trigger if exists leads_bi on public.leads;
drop trigger if exists leads_bu on public.leads;
drop trigger if exists leads_ai on public.leads;
drop trigger if exists leads_au on public.leads;
create trigger leads_bi before insert on public.leads for each row execute function public.leads_antes_inserir();
create trigger leads_bu before update on public.leads for each row execute function public.leads_antes_atualizar();
create trigger leads_ai after insert on public.leads for each row execute function public.leads_depois_inserir();
create trigger leads_au after update on public.leads for each row execute function public.leads_depois_atualizar();

-- Contato realizado atualiza o "último contato" do lead
create or replace function public.atividades_depois_salvar()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.tipo in ('ligacao', 'whatsapp', 'email', 'reuniao', 'visita') and new.concluida_em is not null then
    update leads set ultimo_contato = greatest(coalesce(ultimo_contato, new.concluida_em), new.concluida_em)
    where id = new.lead_id;
  end if;
  return new;
end $$;

create or replace function public.atividades_antes_salvar()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    new.lead_id := old.lead_id;
    new.usuario_id := old.usuario_id;
    new.created_at := old.created_at;
  else
    new.usuario_id := coalesce(new.usuario_id, auth.uid());
  end if;
  return new;
end $$;

drop trigger if exists atividades_bs on public.atividades;
drop trigger if exists atividades_as on public.atividades;
create trigger atividades_bs before insert or update on public.atividades for each row execute function public.atividades_antes_salvar();
create trigger atividades_as after insert or update on public.atividades for each row execute function public.atividades_depois_salvar();

-- Máquinas do lead atualizam o total e os nomes no lead
create or replace function public.lead_maquinas_sincronizar()
returns trigger language plpgsql security definer set search_path = public as $$
declare alvo uuid := coalesce(new.lead_id, old.lead_id);
begin
  update leads set
    maquina_interesse = (select string_agg(maquina, '; ' order by created_at) from lead_maquinas where lead_id = alvo),
    valor_estimado    = (select sum(valor) from lead_maquinas where lead_id = alvo)
  where id = alvo;
  return null;
end $$;

drop trigger if exists lead_maquinas_sync on public.lead_maquinas;
create trigger lead_maquinas_sync after insert or update or delete on public.lead_maquinas
  for each row execute function public.lead_maquinas_sincronizar();

-- Leads antigos: transforma a máquina/valor já cadastrados em uma linha de máquina
insert into public.lead_maquinas (lead_id, maquina, valor, created_at)
select l.id, l.maquina_interesse, l.valor_estimado, l.created_at
from public.leads l
where coalesce(trim(l.maquina_interesse), '') <> ''
  and not exists (select 1 from public.lead_maquinas m where m.lead_id = l.id);

-- ---------------------------------------------------------------------
-- 7. SEGURANÇA (Row Level Security)
--    Vendedor: só os próprios leads · Gestor e Admin: todos
-- ---------------------------------------------------------------------
alter table public.profiles         enable row level security;
alter table public.leads            enable row level security;
alter table public.atividades       enable row level security;
alter table public.propostas        enable row level security;
alter table public.historico_etapas enable row level security;
alter table public.lead_alteracoes  enable row level security;
alter table public.lead_maquinas    enable row level security;

drop policy if exists profiles_ler on public.profiles;
drop policy if exists profiles_admin on public.profiles;
create policy profiles_ler on public.profiles for select to authenticated
  using (public.usuario_ativo() or id = auth.uid());
create policy profiles_admin on public.profiles for update to authenticated
  using (public.eh_admin()) with check (public.eh_admin());

drop policy if exists leads_ler on public.leads;
drop policy if exists leads_criar on public.leads;
drop policy if exists leads_editar on public.leads;
drop policy if exists leads_excluir on public.leads;
create policy leads_ler on public.leads for select to authenticated
  using (public.eh_gestao() or (public.usuario_ativo() and vendedor_id = auth.uid()));
create policy leads_criar on public.leads for insert to authenticated
  with check (public.eh_gestao() or (public.usuario_ativo() and vendedor_id = auth.uid()));
create policy leads_editar on public.leads for update to authenticated
  using (public.eh_gestao() or (public.usuario_ativo() and vendedor_id = auth.uid()))
  with check (public.eh_gestao() or (public.usuario_ativo() and vendedor_id = auth.uid()));
create policy leads_excluir on public.leads for delete to authenticated
  using (public.eh_admin());

-- Tabelas filhas: acesso segue o acesso ao lead
drop policy if exists atividades_ler on public.atividades;
drop policy if exists atividades_criar on public.atividades;
drop policy if exists atividades_editar on public.atividades;
drop policy if exists atividades_excluir on public.atividades;
create policy atividades_ler on public.atividades for select to authenticated
  using (exists (select 1 from public.leads l where l.id = lead_id));
create policy atividades_criar on public.atividades for insert to authenticated
  with check (exists (select 1 from public.leads l where l.id = lead_id));
create policy atividades_editar on public.atividades for update to authenticated
  using (exists (select 1 from public.leads l where l.id = lead_id));
create policy atividades_excluir on public.atividades for delete to authenticated
  using (public.eh_admin());

drop policy if exists propostas_ler on public.propostas;
drop policy if exists propostas_criar on public.propostas;
drop policy if exists propostas_editar on public.propostas;
create policy propostas_ler on public.propostas for select to authenticated
  using (exists (select 1 from public.leads l where l.id = lead_id));
create policy propostas_criar on public.propostas for insert to authenticated
  with check (exists (select 1 from public.leads l where l.id = lead_id));
create policy propostas_editar on public.propostas for update to authenticated
  using (exists (select 1 from public.leads l where l.id = lead_id));

drop policy if exists maquinas_ler on public.lead_maquinas;
drop policy if exists maquinas_criar on public.lead_maquinas;
drop policy if exists maquinas_editar on public.lead_maquinas;
drop policy if exists maquinas_excluir on public.lead_maquinas;
create policy maquinas_ler on public.lead_maquinas for select to authenticated
  using (exists (select 1 from public.leads l where l.id = lead_id));
create policy maquinas_criar on public.lead_maquinas for insert to authenticated
  with check (exists (select 1 from public.leads l where l.id = lead_id));
create policy maquinas_editar on public.lead_maquinas for update to authenticated
  using (exists (select 1 from public.leads l where l.id = lead_id))
  with check (exists (select 1 from public.leads l where l.id = lead_id));
create policy maquinas_excluir on public.lead_maquinas for delete to authenticated
  using (exists (select 1 from public.leads l where l.id = lead_id and l.status = 'aberto'));

drop policy if exists historico_ler on public.historico_etapas;
create policy historico_ler on public.historico_etapas for select to authenticated
  using (exists (select 1 from public.leads l where l.id = lead_id));

drop policy if exists alteracoes_ler on public.lead_alteracoes;
create policy alteracoes_ler on public.lead_alteracoes for select to authenticated
  using (exists (select 1 from public.leads l where l.id = lead_id));

-- Permissões básicas para usuários logados
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.leads, public.atividades, public.propostas, public.lead_maquinas to authenticated;
grant select, update on public.profiles to authenticated;
grant select on public.historico_etapas, public.lead_alteracoes to authenticated;
revoke all on public.leads, public.atividades, public.propostas, public.lead_maquinas, public.profiles,
              public.historico_etapas, public.lead_alteracoes from anon;

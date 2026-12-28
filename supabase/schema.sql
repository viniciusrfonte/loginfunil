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
-- 1b. FUNIS DE VENDAS
--     O Funil Padrão (id fixo abaixo) segue as regras do Método Rhino.
--     Funis criados na tela "Configurar funis" têm etapas livres.
-- ---------------------------------------------------------------------
create table if not exists public.funis (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null,
  padrao      boolean not null default false,
  ativo       boolean not null default true,
  ordem       integer not null default 0,
  created_at  timestamptz not null default now()
);

create table if not exists public.funil_etapas (
  id          uuid primary key default gen_random_uuid(),
  funil_id    uuid not null references public.funis (id) on delete cascade,
  nome        text not null,
  ordem       integer not null default 0,
  cor         text not null default '#64748b',
  tipo        text not null default 'aberta' check (tipo in ('aberta', 'ganho', 'perdido')),
  created_at  timestamptz not null default now()
);
create index if not exists funil_etapas_funil_idx on public.funil_etapas (funil_id, ordem);

insert into public.funis (id, nome, padrao, ordem)
values ('00000000-0000-0000-0000-000000000001', 'Funil Padrão', true, 0)
on conflict (id) do nothing;

create or replace function public.funil_padrao_id()
returns uuid language sql immutable as $$ select '00000000-0000-0000-0000-000000000001'::uuid $$;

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
  funil_id                    uuid not null default '00000000-0000-0000-0000-000000000001' references public.funis (id),
  etapa                       smallint default 1 check (etapa between 1 and 8),   -- Funil Padrão
  etapa_id                    uuid references public.funil_etapas (id),           -- outros funis
  etapa_anterior              smallint check (etapa_anterior between 1 and 8),
  etapa_anterior_id           uuid,
  etapa_desde                 timestamptz not null default now(),
  status                      text not null default 'aberto' check (status in ('aberto', 'ganho', 'perdido')),
  pausado                     boolean not null default false,
  qualificacao                smallint check (qualificacao between 1 and 5),
  previsao_fechamento         date,
  proxima_tarefa_em           timestamptz,
  ultima_interacao            timestamptz,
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
  constraint perdido_com_justificativa check (status <> 'perdido' or coalesce(trim(justificativa_perda), '') <> '')
);

create index if not exists leads_vendedor_idx on public.leads (vendedor_id);
create index if not exists leads_etapa_idx    on public.leads (etapa);
create index if not exists leads_created_idx  on public.leads (created_at desc);
create index if not exists leads_fechado_idx  on public.leads (fechado_em);

-- Atualização de bancos criados nas versões 1 e 2
do $$ begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'leads' and column_name = 'status' and is_generated = 'ALWAYS') then
    alter table public.leads disable trigger user;
    if to_regclass('public.lead_maquinas') is not null then
      drop policy if exists maquinas_excluir on public.lead_maquinas;
    end if;
    alter table public.leads drop constraint if exists perdido_com_justificativa;
    alter table public.leads drop column status;
    alter table public.leads add column status text not null default 'aberto' check (status in ('aberto', 'ganho', 'perdido'));
    update public.leads set status = case etapa when 6 then 'ganho' when 8 then 'perdido' else 'aberto' end;
    alter table public.leads add constraint perdido_com_justificativa
      check (status <> 'perdido' or coalesce(trim(justificativa_perda), '') <> '');
    alter table public.leads enable trigger user;
  end if;
end $$;

alter table public.leads add column if not exists funil_id uuid not null default '00000000-0000-0000-0000-000000000001' references public.funis (id);
alter table public.leads add column if not exists etapa_id uuid references public.funil_etapas (id);
alter table public.leads add column if not exists etapa_anterior_id uuid;
alter table public.leads add column if not exists pausado boolean not null default false;
alter table public.leads add column if not exists qualificacao smallint check (qualificacao between 1 and 5);
alter table public.leads add column if not exists previsao_fechamento date;
alter table public.leads add column if not exists proxima_tarefa_em timestamptz;
alter table public.leads add column if not exists ultima_interacao timestamptz;
alter table public.leads add column if not exists copia_de uuid references public.leads (id) on delete set null;  -- negociação de origem, quando criada por cópia
create index if not exists leads_copia_de_idx on public.leads (copia_de) where copia_de is not null;
alter table public.leads alter column etapa drop not null;
alter table public.leads drop constraint if exists etapa_conforme_funil;
alter table public.leads add constraint etapa_conforme_funil check (
  (funil_id = '00000000-0000-0000-0000-000000000001' and etapa is not null)
  or (funil_id <> '00000000-0000-0000-0000-000000000001' and etapa_id is not null)
);

-- Índices para os filtros da tela de Negociações
create extension if not exists pg_trgm;
create index if not exists leads_funil_idx      on public.leads (funil_id);
create index if not exists leads_etapa_id_idx   on public.leads (etapa_id);
create index if not exists leads_status_idx     on public.leads (status);
create index if not exists leads_previsao_idx   on public.leads (previsao_fechamento);
create index if not exists leads_contato_idx    on public.leads (ultimo_contato);
create index if not exists leads_interacao_idx  on public.leads (ultima_interacao);
create index if not exists leads_tarefa_idx     on public.leads (proxima_tarefa_em);
create index if not exists leads_valor_idx      on public.leads (valor_estimado);
create index if not exists leads_nome_trgm_idx  on public.leads using gin (nome gin_trgm_ops);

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
alter table public.historico_etapas alter column para drop not null;
alter table public.historico_etapas add column if not exists de_etapa_id uuid;
alter table public.historico_etapas add column if not exists para_etapa_id uuid;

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
  -- Cópia vinda do RD Station: entra como está (sem regras do Método Rhino)
  if coalesce(current_setting('rhino.importacao', true), '') = '1' then
    new.updated_at := now();
    return new;
  end if;
  if not public.usuario_ativo() and auth.uid() is not null then
    raise exception 'Usuário inativo.';
  end if;
  new.funil_id := coalesce(new.funil_id, public.funil_padrao_id());
  if new.funil_id = public.funil_padrao_id() then
    new.etapa := 1;                     -- todo lead do Funil Padrão começa em Sem contato
    new.etapa_id := null;
    new.status := 'aberto';
  else
    if not exists (select 1 from funis where id = new.funil_id and ativo) then
      raise exception 'Funil inexistente ou inativo.';
    end if;
    new.etapa := null;
    if new.etapa_id is null or not exists (select 1 from funil_etapas where id = new.etapa_id and funil_id = new.funil_id) then
      select id into new.etapa_id from funil_etapas where funil_id = new.funil_id order by ordem, created_at limit 1;
    end if;
    if new.etapa_id is null then raise exception 'O funil não tem etapas.'; end if;
    select case tipo when 'ganho' then 'ganho' when 'perdido' then 'perdido' else 'aberto' end
      into new.status from funil_etapas where id = new.etapa_id;
  end if;
  new.etapa_anterior := null;
  new.etapa_anterior_id := null;
  new.etapa_desde := now();
  new.ultima_interacao := coalesce(new.ultima_interacao, now());
  new.proxima_tarefa_em := null;
  new.criado_por := coalesce(new.criado_por, auth.uid());
  new.vendedor_id := coalesce(new.vendedor_id, auth.uid());
  if auth.uid() is not null and new.vendedor_id <> auth.uid() and not public.eh_gestao() then
    raise exception 'Vendedor só pode cadastrar leads para si mesmo.';
  end if;
  return new;
end $$;

create or replace function public.leads_antes_atualizar()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  pend text[];
  tipo_destino text;
begin
  new.updated_at := now();
  if coalesce(current_setting('rhino.importacao', true), '') = '1' then
    return new;   -- cópia vinda do RD Station
  end if;
  new.created_at := old.created_at;
  new.criado_por := old.criado_por;
  new.funil_id := old.funil_id;          -- o funil é definido na criação

  if new.vendedor_id is distinct from old.vendedor_id and auth.uid() is not null and not public.eh_gestao() then
    raise exception 'Apenas gestor ou administrador pode transferir oportunidades.';
  end if;

  if old.funil_id = public.funil_padrao_id() then
    -- ===== Funil Padrão: regras do Método Rhino =====
    new.etapa_id := null;
    if new.etapa is null then new.etapa := old.etapa; end if;
    if new.etapa is distinct from old.etapa then
      if not public.transicao_permitida(old.etapa, new.etapa, old.etapa_anterior) then
        raise exception 'Movimento não permitido pelo Funil Padrão (etapa % para %).', old.etapa, new.etapa;
      end if;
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
    new.status := case new.etapa when 6 then 'ganho' when 8 then 'perdido' else 'aberto' end;
  else
    -- ===== Outros funis: etapas livres =====
    new.etapa := null;
    if new.etapa_id is null then new.etapa_id := old.etapa_id; end if;
    if new.etapa_id is distinct from old.etapa_id then
      select tipo into tipo_destino from funil_etapas where id = new.etapa_id and funil_id = old.funil_id;
      if tipo_destino is null then raise exception 'Etapa não pertence a este funil.'; end if;
      if tipo_destino = 'perdido' and coalesce(trim(new.justificativa_perda), '') = '' then
        raise exception 'Faltam itens para esta etapa: Justificativa da perda';
      end if;
      new.etapa_anterior_id := old.etapa_id;
      new.etapa_desde := now();
      new.fechado_em := case when tipo_destino in ('ganho', 'perdido') then now() else null end;
      if old.status = 'perdido' and tipo_destino <> 'perdido' then
        new.justificativa_perda := null;
        new.anotacao_perda := null;
      end if;
      new.status := case tipo_destino when 'ganho' then 'ganho' when 'perdido' then 'perdido' else 'aberto' end;
    else
      new.etapa_anterior_id := old.etapa_anterior_id;
      new.etapa_desde := old.etapa_desde;
      new.fechado_em := old.fechado_em;
      new.status := old.status;
    end if;
  end if;
  return new;
end $$;

create or replace function public.leads_depois_inserir()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into historico_etapas (lead_id, de, para, de_etapa_id, para_etapa_id, usuario_id, observacao)
  values (new.id, null, new.etapa, null, new.etapa_id, auth.uid(),
          coalesce(nullif(current_setting('rhino.observacao', true), ''),
                   case when coalesce(current_setting('rhino.importacao', true), '') = '1' then 'Copiado do RD Station' else 'Lead cadastrado' end));
  return new;
end $$;

create or replace function public.leads_depois_atualizar()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.etapa is distinct from old.etapa or new.etapa_id is distinct from old.etapa_id then
    insert into historico_etapas (lead_id, de, para, de_etapa_id, para_etapa_id, usuario_id, observacao)
    values (new.id, old.etapa, new.etapa, old.etapa_id, new.etapa_id, auth.uid(),
      case
        when new.status = 'perdido' then 'Justificativa: ' || new.justificativa_perda || coalesce(' · ' || nullif(new.anotacao_perda, ''), '')
        when new.etapa = 7 then 'Motivo da espera: ' || new.motivo_espera
        when old.status = 'perdido' then 'Reaberto (antes: ' || coalesce(old.justificativa_perda, '') || ')'
        when coalesce(current_setting('rhino.importacao', true), '') = '1' then 'Movido no RD Station'
      end);
  end if;

  insert into lead_alteracoes (lead_id, usuario_id, alteracoes)
  select new.id, auth.uid(), jsonb_object_agg(n.key, jsonb_build_object('de', o.value, 'para', n.value))
  from jsonb_each(to_jsonb(new)) n
  join jsonb_each(to_jsonb(old)) o using (key)
  where n.value is distinct from o.value
    and n.key not in ('updated_at', 'etapa_desde', 'ultimo_contato', 'etapa_anterior', 'etapa_anterior_id', 'fechado_em',
                      'status', 'proxima_tarefa_em', 'ultima_interacao', 'rd_atualizado_em', 'rd_pendencias')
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

-- Atividades atualizam no lead: último contato, última interação e data da próxima tarefa
create or replace function public.atividades_depois_salvar()
returns trigger language plpgsql security definer set search_path = public as $$
declare alvo uuid := coalesce(new.lead_id, old.lead_id);
begin
  update leads set
    ultimo_contato = case
      when tg_op <> 'DELETE' and new.tipo in ('ligacao', 'whatsapp', 'email', 'reuniao', 'visita') and new.concluida_em is not null
      then greatest(coalesce(ultimo_contato, new.concluida_em), new.concluida_em) else ultimo_contato end,
    ultima_interacao = case
      when tg_op <> 'DELETE' and new.concluida_em is not null
      then greatest(coalesce(ultima_interacao, new.concluida_em), new.concluida_em) else ultima_interacao end,
    proxima_tarefa_em = (select min(a.agendada_para) from atividades a
                         where a.lead_id = alvo and a.concluida_em is null and a.agendada_para is not null)
  where id = alvo;
  return null;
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
create trigger atividades_as after insert or update or delete on public.atividades for each row execute function public.atividades_depois_salvar();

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

-- Preenche os campos calculados em leads antigos (só na primeira vez)
update public.leads l set
  proxima_tarefa_em = (select min(a.agendada_para) from public.atividades a where a.lead_id = l.id and a.concluida_em is null and a.agendada_para is not null),
  ultima_interacao  = coalesce((select max(a.concluida_em) from public.atividades a where a.lead_id = l.id), l.created_at)
where l.ultima_interacao is null;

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

-- =====================================================================
-- 8. FUNIS E FILTROS SALVOS: segurança
-- =====================================================================
create table if not exists public.saved_filters (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  nome          text not null,
  filtros       jsonb not null default '{}'::jsonb,
  compartilhado boolean not null default false,   -- true = visível para a equipe toda
  created_at    timestamptz not null default now()
);
create index if not exists saved_filters_user_idx on public.saved_filters (user_id);

alter table public.funis         enable row level security;
alter table public.funil_etapas  enable row level security;
alter table public.saved_filters enable row level security;

drop policy if exists funis_ler on public.funis;
drop policy if exists funis_admin on public.funis;
create policy funis_ler on public.funis for select to authenticated using (public.usuario_ativo());
create policy funis_admin on public.funis for all to authenticated
  using (public.eh_admin() and not padrao) with check (public.eh_admin() and not padrao);

drop policy if exists etapas_ler on public.funil_etapas;
drop policy if exists etapas_admin on public.funil_etapas;
create policy etapas_ler on public.funil_etapas for select to authenticated using (public.usuario_ativo());
create policy etapas_admin on public.funil_etapas for all to authenticated
  using (public.eh_admin() and funil_id <> public.funil_padrao_id())
  with check (public.eh_admin() and funil_id <> public.funil_padrao_id());

drop policy if exists filtros_ler on public.saved_filters;
drop policy if exists filtros_criar on public.saved_filters;
drop policy if exists filtros_editar on public.saved_filters;
drop policy if exists filtros_excluir on public.saved_filters;
create policy filtros_ler on public.saved_filters for select to authenticated
  using (public.usuario_ativo() and (user_id = auth.uid() or compartilhado));
create policy filtros_criar on public.saved_filters for insert to authenticated
  with check (public.usuario_ativo() and user_id = auth.uid());
create policy filtros_editar on public.saved_filters for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy filtros_excluir on public.saved_filters for delete to authenticated
  using (user_id = auth.uid() or public.eh_admin());

grant select, insert, update, delete on public.funis, public.funil_etapas, public.saved_filters to authenticated;
revoke all on public.funis, public.funil_etapas, public.saved_filters from anon;

-- Etapa de outro funil não pode ser excluída se tiver negociações
create or replace function public.etapa_antes_excluir()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from leads where etapa_id = old.id) then
    raise exception 'A etapa "%" tem negociações. Mova-as antes de excluir a etapa.', old.nome;
  end if;
  return old;
end $$;
drop trigger if exists funil_etapas_bd on public.funil_etapas;
create trigger funil_etapas_bd before delete on public.funil_etapas for each row execute function public.etapa_antes_excluir();

create or replace function public.funil_antes_excluir()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from leads where funil_id = old.id) then
    raise exception 'O funil "%" tem negociações. Desative o funil em vez de excluir.', old.nome;
  end if;
  return old;
end $$;
drop trigger if exists funis_bd on public.funis;
create trigger funis_bd before delete on public.funis for each row execute function public.funil_antes_excluir();

-- =====================================================================
-- 9. BUSCA DE NEGOCIAÇÕES COM FILTROS (feita no banco)
--    f = objeto JSON com os filtros (tipo DealFilters em src/lib/filtros.ts)
--    As funções rodam com as permissões de quem chama: vendedor só vê os seus.
-- =====================================================================
create or replace function public.jsonb_textos(j jsonb)
returns text[] language sql immutable as $$
  select coalesce(array(select jsonb_array_elements_text(case when jsonb_typeof(j) = 'array' then j else '[]'::jsonb end)), '{}')
$$;

-- Início e fim de um período de datas (dia inteiro, horário de Brasília)
create or replace function public.periodo_inicio(j jsonb)
returns timestamptz language sql immutable as $$
  select case when nullif(j ->> 'de', '') is null then null
              else ((j ->> 'de')::date)::timestamp at time zone 'America/Sao_Paulo' end
$$;
create or replace function public.periodo_fim(j jsonb)
returns timestamptz language sql immutable as $$
  select case when nullif(j ->> 'ate', '') is null then null
              else ((j ->> 'ate')::date + 1)::timestamp at time zone 'America/Sao_Paulo' end
$$;

create or replace function public.negociacoes_filtradas(f jsonb)
returns setof public.leads language sql stable set search_path = public as $$
  select l.* from leads l
  where
    -- Funil
    l.funil_id = coalesce(nullif(f ->> 'funil_id', '')::uuid, funil_padrao_id())
    -- Responsável
    and (coalesce(f ->> 'responsavel', 'todas') <> 'minhas' or l.vendedor_id = auth.uid())
    and (cardinality(jsonb_textos(f -> 'responsaveis')) = 0 or l.vendedor_id::text = any (jsonb_textos(f -> 'responsaveis')))
    -- Status
    and (case coalesce(f ->> 'status', 'todos')
           when 'andamento'   then l.status = 'aberto'
           when 'vendido'     then l.status = 'ganho'
           when 'perdido'     then l.status = 'perdido'
           when 'pausado'     then l.pausado
           when 'nao_pausado' then not l.pausado
           else true end)
    -- Caixas de seleção
    and (not coalesce((f ->> 'sem_tarefa')::boolean, false) or l.proxima_tarefa_em is null)
    and (not coalesce((f ->> 'esfriando')::boolean, false)
         or coalesce(l.ultima_interacao, l.created_at) < now() - make_interval(days => coalesce((f ->> 'esfriando_dias')::int, 7)))
    and (not coalesce((f ->> 'origem_marketing')::boolean, false) or l.origem = any (jsonb_textos(f -> 'origens_marketing')))
    and (not coalesce((f ->> 'tarefas_atrasadas')::boolean, false) or l.proxima_tarefa_em < now())
    -- Campos vazios
    and (not coalesce((f -> 'campos_vazios') ? 'whatsapp', false) or (coalesce(trim(l.whatsapp), '') = '' and coalesce(trim(l.telefone), '') = ''))
    and (not coalesce((f -> 'campos_vazios') ? 'email', false) or coalesce(trim(l.email), '') = '')
    and (not coalesce((f -> 'campos_vazios') ? 'cidade', false) or coalesce(trim(l.cidade), '') = '')
    and (not coalesce((f -> 'campos_vazios') ? 'estado', false) or coalesce(trim(l.estado), '') = '')
    and (not coalesce((f -> 'campos_vazios') ? 'setor', false) or coalesce(trim(l.setor), '') = '')
    and (not coalesce((f -> 'campos_vazios') ? 'origem', false) or coalesce(trim(l.origem), '') = '')
    and (not coalesce((f -> 'campos_vazios') ? 'maquinas', false) or coalesce(trim(l.maquina_interesse), '') = '')
    and (not coalesce((f -> 'campos_vazios') ? 'valor', false) or coalesce(l.valor_estimado, 0) = 0)
    and (not coalesce((f -> 'campos_vazios') ? 'qualificacao', false) or l.qualificacao is null)
    and (not coalesce((f -> 'campos_vazios') ? 'previsao', false) or l.previsao_fechamento is null)
    -- Nome, qualificação e valor
    and (coalesce(f ->> 'nome', '') = '' or l.nome ilike '%' || (f ->> 'nome') || '%')
    and (nullif(f ->> 'qualificacao', '') is null or l.qualificacao = (f ->> 'qualificacao')::smallint)
    and (nullif(f ->> 'valor_min', '') is null or coalesce(l.valor_estimado, 0) >= (f ->> 'valor_min')::numeric)
    and (nullif(f ->> 'valor_max', '') is null or coalesce(l.valor_estimado, 0) <= (f ->> 'valor_max')::numeric)
    -- Datas
    and (periodo_inicio(f -> 'criacao') is null or l.created_at >= periodo_inicio(f -> 'criacao'))
    and (periodo_fim(f -> 'criacao') is null or l.created_at < periodo_fim(f -> 'criacao'))
    and (periodo_inicio(f -> 'ultimo_contato') is null or l.ultimo_contato >= periodo_inicio(f -> 'ultimo_contato'))
    and (periodo_fim(f -> 'ultimo_contato') is null or l.ultimo_contato < periodo_fim(f -> 'ultimo_contato'))
    and (periodo_inicio(f -> 'proxima_tarefa') is null or l.proxima_tarefa_em >= periodo_inicio(f -> 'proxima_tarefa'))
    and (periodo_fim(f -> 'proxima_tarefa') is null or l.proxima_tarefa_em < periodo_fim(f -> 'proxima_tarefa'))
    and (periodo_inicio(f -> 'fechamento') is null or l.fechado_em >= periodo_inicio(f -> 'fechamento'))
    and (periodo_fim(f -> 'fechamento') is null or l.fechado_em < periodo_fim(f -> 'fechamento'))
    and (nullif(f -> 'previsao' ->> 'de', '') is null or l.previsao_fechamento >= (f -> 'previsao' ->> 'de')::date)
    and (nullif(f -> 'previsao' ->> 'ate', '') is null or l.previsao_fechamento <= (f -> 'previsao' ->> 'ate')::date)
    -- Listas (empresa, fonte, produto)
    and (cardinality(jsonb_textos(f -> 'empresas')) = 0 or l.empresa = any (jsonb_textos(f -> 'empresas')))
    and (cardinality(jsonb_textos(f -> 'fontes')) = 0 or l.origem = any (jsonb_textos(f -> 'fontes')))
    and (cardinality(jsonb_textos(f -> 'produtos')) = 0
         or exists (select 1 from lead_maquinas m where m.lead_id = l.id and m.maquina = any (jsonb_textos(f -> 'produtos'))))
    -- Campos do lead (seção "Campos personalizados")
    and (coalesce(f ->> 'whatsapp', '') = ''
         or regexp_replace(coalesce(l.whatsapp, '') || ' ' || coalesce(l.telefone, ''), '\D', '', 'g') like '%' || regexp_replace(f ->> 'whatsapp', '\D', '', 'g') || '%')
    and (coalesce(f ->> 'email', '') = '' or l.email ilike '%' || (f ->> 'email') || '%')
    and (coalesce(f ->> 'cidade', '') = '' or l.cidade ilike '%' || (f ->> 'cidade') || '%')
    and (coalesce(f ->> 'maquinas_texto', '') = '' or l.maquina_interesse ilike '%' || (f ->> 'maquinas_texto') || '%')
    and (cardinality(jsonb_textos(f -> 'estados')) = 0 or l.estado = any (jsonb_textos(f -> 'estados')))
    and (cardinality(jsonb_textos(f -> 'setores')) = 0 or l.setor = any (jsonb_textos(f -> 'setores')))
$$;

-- Lista paginada (p_coluna = etapa do Funil Padrão "1".."8" ou id da etapa; nulo = todas)
create or replace function public.negociacoes_listar(f jsonb, p_coluna text default null, p_limite int default 30, p_offset int default 0)
returns setof public.leads language sql stable set search_path = public as $$
  select l.* from negociacoes_filtradas(f) l
  where p_coluna is null or coalesce(l.etapa_id::text, l.etapa::text) = p_coluna
  order by
    case when f ->> 'ordem' = 'az' then lower(l.nome) end asc,
    case when f ->> 'ordem' = 'za' then lower(l.nome) end desc,
    case when f ->> 'ordem' = 'criadas_primeiro' then l.created_at end asc,
    case when f ->> 'ordem' = 'proxima_tarefa' then l.proxima_tarefa_em end asc nulls last,
    case when f ->> 'ordem' = 'previsao' then l.previsao_fechamento end asc nulls last,
    case when f ->> 'ordem' = 'contato_recente' then l.ultimo_contato end desc nulls last,
    case when f ->> 'ordem' = 'contato_antigo' then l.ultimo_contato end asc nulls last,
    case when f ->> 'ordem' = 'mais_qualificadas' then l.qualificacao end desc nulls last,
    case when f ->> 'ordem' = 'menos_qualificadas' then l.qualificacao end asc nulls last,
    case when f ->> 'ordem' = 'maior_valor' then l.valor_estimado end desc nulls last,
    case when f ->> 'ordem' = 'menor_valor' then l.valor_estimado end asc nulls last,
    case when f ->> 'ordem' = 'interacao_recente' then l.ultima_interacao end desc nulls last,
    case when f ->> 'ordem' = 'interacao_antiga' then l.ultima_interacao end asc nulls last,
    l.created_at desc, l.id
  limit greatest(1, least(coalesce(p_limite, 30), 500)) offset greatest(coalesce(p_offset, 0), 0)
$$;

-- Quantidade e soma do valor por coluna (cabeçalho do Kanban e total)
create or replace function public.negociacoes_resumo(f jsonb)
returns table (coluna text, quantidade bigint, valor numeric) language sql stable set search_path = public as $$
  select coalesce(l.etapa_id::text, l.etapa::text), count(*), coalesce(sum(l.valor_estimado), 0)
  from negociacoes_filtradas(f) l
  group by 1
$$;

-- Valores existentes para os campos de seleção do painel de filtros
create or replace function public.negociacoes_opcoes(campo text, busca text default '')
returns table (valor text, quantidade bigint) language sql stable set search_path = public as $$
  select v, count(*) from (
    select case campo when 'empresa' then l.empresa when 'origem' then l.origem when 'estado' then l.estado when 'setor' then l.setor end as v
    from leads l
    union all
    select m.maquina from lead_maquinas m where campo = 'produto'
  ) x
  where v is not null and trim(v) <> '' and (coalesce(busca, '') = '' or v ilike '%' || busca || '%')
  group by v order by count(*) desc, v limit 50
$$;

grant execute on function public.negociacoes_filtradas(jsonb), public.negociacoes_listar(jsonb, text, int, int),
  public.negociacoes_resumo(jsonb), public.negociacoes_opcoes(text, text), public.jsonb_textos(jsonb),
  public.periodo_inicio(jsonb), public.periodo_fim(jsonb), public.funil_padrao_id() to authenticated;

-- =====================================================================
-- 10. AUTOMAÇÕES
--     Criadas na tela Automações (o comando escrito é convertido em
--     uma "regra" JSON). O motor executar_automacoes() roda a cada 15 min.
-- =====================================================================
create table if not exists public.automacoes (
  id               uuid primary key default gen_random_uuid(),
  nome             text not null,
  funil_id         uuid not null references public.funis (id) on delete cascade,
  comando          text not null,                -- o que o usuário escreveu
  regra            jsonb not null,               -- o que o CRM executa
  ativa            boolean not null default true,
  estado           jsonb not null default '{}'::jsonb,  -- ex.: posição do rodízio
  execucoes        integer not null default 0,
  ultima_execucao  timestamptz,
  criado_por       uuid references public.profiles (id) default auth.uid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create table if not exists public.automacao_execucoes (
  id             uuid primary key default gen_random_uuid(),
  automacao_id   uuid not null references public.automacoes (id) on delete cascade,
  lead_id        uuid not null references public.leads (id) on delete cascade,
  chave          text not null,                  -- evita rodar duas vezes para o mesmo evento
  resumo         text,
  created_at     timestamptz not null default now(),
  unique (automacao_id, lead_id, chave)
);
create index if not exists automacao_execucoes_auto_idx on public.automacao_execucoes (automacao_id, created_at desc);

create table if not exists public.notificacoes (
  id          uuid primary key default gen_random_uuid(),
  usuario_id  uuid not null references public.profiles (id) on delete cascade,
  titulo      text not null,
  mensagem    text,
  lead_id     uuid references public.leads (id) on delete cascade,
  lida        boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists notificacoes_usuario_idx on public.notificacoes (usuario_id, lida, created_at desc);

-- Validação da regra (só gatilhos e ações que o motor conhece)
create or replace function public.validar_regra_automacao()
returns trigger language plpgsql as $$
declare a jsonb;
begin
  new.updated_at := now();
  if coalesce(new.regra -> 'gatilho' ->> 'tipo', '') not in
     ('parado', 'sem_contato', 'sem_interacao', 'tarefa_vencida', 'novo_lead', 'entrou_etapa', 'venda_fechada', 'lead_perdido') then
    raise exception 'Gatilho de automação inválido.';
  end if;
  if jsonb_typeof(new.regra -> 'acoes') <> 'array' or jsonb_array_length(new.regra -> 'acoes') = 0 then
    raise exception 'A automação precisa de pelo menos uma ação.';
  end if;
  for a in select * from jsonb_array_elements(new.regra -> 'acoes') loop
    if coalesce(a ->> 'tipo', '') not in ('transferir_rodizio', 'transferir_para', 'criar_tarefa', 'anotar', 'notificar', 'qualificar', 'pausar', 'copiar_para_funil') then
      raise exception 'Ação de automação inválida: %', coalesce(a ->> 'tipo', '(vazia)');
    end if;
    if a ->> 'tipo' = 'copiar_para_funil' then
      if not exists (select 1 from funis f where f.id::text = a ->> 'funil_id') then
        raise exception 'Escolha o funil de destino da cópia.';
      end if;
      if (a ->> 'funil_id') = '00000000-0000-0000-0000-000000000001' then
        if coalesce(a ->> 'etapa', '') !~ '^[1-8]$' then raise exception 'Escolha a etapa de destino da cópia.'; end if;
      elsif not exists (select 1 from funil_etapas e where e.id::text = a ->> 'etapa_id' and e.funil_id::text = a ->> 'funil_id') then
        raise exception 'A etapa de destino não pertence ao funil escolhido.';
      end if;
      if (a ->> 'funil_id') = new.funil_id::text then
        raise exception 'O funil de destino da cópia precisa ser diferente do funil da automação.';
      end if;
    end if;
  end loop;
  return new;
end $$;
drop trigger if exists automacoes_validar on public.automacoes;
create trigger automacoes_validar before insert or update on public.automacoes for each row execute function public.validar_regra_automacao();

-- Notas e tarefas criadas pelo sistema não contam como interação do vendedor
create or replace function public.atividades_depois_salvar()
returns trigger language plpgsql security definer set search_path = public as $$
declare alvo uuid := coalesce(new.lead_id, old.lead_id);
begin
  update leads set
    ultimo_contato = case
      when tg_op <> 'DELETE' and new.tipo in ('ligacao', 'whatsapp', 'email', 'reuniao', 'visita') and new.concluida_em is not null
      then greatest(coalesce(ultimo_contato, new.concluida_em), new.concluida_em) else ultimo_contato end,
    ultima_interacao = case
      when tg_op <> 'DELETE' and new.concluida_em is not null and new.usuario_id is not null
      then greatest(coalesce(ultima_interacao, new.concluida_em), new.concluida_em) else ultima_interacao end,
    proxima_tarefa_em = (select min(a.agendada_para) from atividades a
                         where a.lead_id = alvo and a.concluida_em is null and a.agendada_para is not null)
  where id = alvo;
  return null;
end $$;

create or replace function public.atividades_antes_salvar()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    new.lead_id := old.lead_id;
    new.usuario_id := old.usuario_id;
    new.created_at := old.created_at;
  elsif coalesce(current_setting('rhino.sistema', true), '') = '1' then
    new.usuario_id := null;                         -- criada por automação
  else
    new.usuario_id := coalesce(new.usuario_id, auth.uid());
  end if;
  return new;
end $$;

-- O lead atende às condições da regra?
create or replace function public.automacao_condicoes_ok(l public.leads, c jsonb)
returns boolean language sql stable set search_path = public as $$
  select
    (cardinality(jsonb_textos(c -> 'origens')) = 0 or l.origem = any (jsonb_textos(c -> 'origens')))
    and (cardinality(jsonb_textos(c -> 'setores')) = 0 or l.setor = any (jsonb_textos(c -> 'setores')))
    and (cardinality(jsonb_textos(c -> 'estados')) = 0 or l.estado = any (jsonb_textos(c -> 'estados')))
    and (cardinality(jsonb_textos(c -> 'vendedores')) = 0 or l.vendedor_id::text = any (jsonb_textos(c -> 'vendedores')))
    and (nullif(c ->> 'valor_min', '') is null or coalesce(l.valor_estimado, 0) >= (c ->> 'valor_min')::numeric)
    and (nullif(c ->> 'valor_max', '') is null or coalesce(l.valor_estimado, 0) <= (c ->> 'valor_max')::numeric)
    and (nullif(c ->> 'qualificacao_min', '') is null or coalesce(l.qualificacao, 0) >= (c ->> 'qualificacao_min')::int)
    and (nullif(c ->> 'qualificacao_max', '') is null or coalesce(l.qualificacao, 0) <= (c ->> 'qualificacao_max')::int)
    and (not coalesce((c ->> 'sem_tarefa')::boolean, false) or l.proxima_tarefa_em is null)
    and (not coalesce((c ->> 'sem_contato_registrado')::boolean, false) or l.ultimo_contato is null)
    and (coalesce(c ->> 'maquina_contem', '') = '' or l.maquina_interesse ilike '%' || (c ->> 'maquina_contem') || '%')
$$;

-- Motor: roda todas as automações ativas (ou só uma, se p_id for informado)
create or replace function public.executar_automacoes(p_id uuid default null)
returns integer language plpgsql security definer set search_path = public as $$
declare
  a record; l public.leads; ac jsonb;
  g text; h numeric; etapas text[]; v_chave text; v_resumo text[];
  candidatos uuid[]; idx int; novo uuid; total int := 0; dest uuid;
  altera_original boolean; copia uuid; v_funil_nome text; v_obs text;
begin
  -- Pela tela, só gestor/admin pode disparar manualmente; o agendador roda sem usuário
  if auth.uid() is not null and not eh_gestao() then
    raise exception 'Apenas gestor ou administrador pode executar automações.';
  end if;
  perform set_config('rhino.sistema', '1', true);   -- atividades criadas aqui ficam como "Sistema"

  for a in select * from automacoes where ativa and (p_id is null or id = p_id) order by created_at loop
    g := a.regra -> 'gatilho' ->> 'tipo';
    h := coalesce((a.regra -> 'gatilho' ->> 'horas')::numeric, 0);
    etapas := jsonb_textos(a.regra -> 'etapas');
    -- Negociações copiadas do RD só ficam de fora quando a automação mudaria a negociação
    -- (o RD sobrescreveria). Copiar, anotar, criar tarefa e avisar podem agir nelas.
    select coalesce(bool_or(x ->> 'tipo' in ('transferir_rodizio', 'transferir_para', 'qualificar', 'pausar')), false)
      into altera_original from jsonb_array_elements(a.regra -> 'acoes') x;

    for l in
      select * from leads x
      where x.funil_id = a.funil_id
        and (x.rd_id is null or not altera_original)
        and (cardinality(etapas) = 0 or coalesce(x.etapa_id::text, x.etapa::text) = any (etapas))
        and case g
              when 'venda_fechada' then x.status = 'ganho' and x.fechado_em > a.created_at and x.fechado_em <= now() - make_interval(secs => h * 3600)
              when 'lead_perdido'  then x.status = 'perdido' and x.fechado_em > a.created_at and x.fechado_em <= now() - make_interval(secs => h * 3600)
              else x.status = 'aberto' and not x.pausado and case g
                when 'parado'         then x.etapa_desde <= now() - make_interval(secs => h * 3600)
                when 'sem_contato'    then coalesce(x.ultimo_contato, x.created_at) <= now() - make_interval(secs => h * 3600)
                when 'sem_interacao'  then coalesce(x.ultima_interacao, x.created_at) <= now() - make_interval(secs => h * 3600)
                when 'tarefa_vencida' then x.proxima_tarefa_em <= now() - make_interval(secs => h * 3600)
                when 'novo_lead'      then x.created_at > a.created_at and x.created_at <= now() - make_interval(secs => h * 3600)
                when 'entrou_etapa'   then x.etapa_desde > a.created_at and x.etapa_desde <= now() - make_interval(secs => h * 3600)
                else false end
            end
        and automacao_condicoes_ok(x, coalesce(a.regra -> 'condicoes', '{}'::jsonb))
      limit 500
    loop
      v_chave := case g
        when 'sem_contato'    then coalesce(l.ultimo_contato, l.created_at)::text
        when 'sem_interacao'  then coalesce(l.ultima_interacao, l.created_at)::text
        when 'tarefa_vencida' then l.proxima_tarefa_em::text
        when 'novo_lead'      then 'novo'
        when 'venda_fechada'  then 'ganho:' || l.fechado_em::text
        when 'lead_perdido'   then 'perdido:' || l.fechado_em::text
        else l.etapa_desde::text end;
      continue when exists (select 1 from automacao_execucoes e where e.automacao_id = a.id and e.lead_id = l.id and e.chave = v_chave);

      v_resumo := '{}';
      for ac in select * from jsonb_array_elements(a.regra -> 'acoes') loop
        case ac ->> 'tipo'
        when 'transferir_rodizio' then
          candidatos := array(
            select p.id from profiles p
            where p.ativo and p.id <> l.vendedor_id
              and (case when cardinality(jsonb_textos(ac -> 'vendedores')) > 0
                        then p.id::text = any (jsonb_textos(ac -> 'vendedores'))
                        else p.papel = 'vendedor' end)
            order by p.nome);
          if cardinality(candidatos) > 0 then
            idx := coalesce((a.estado ->> 'rodizio')::int, 0);
            novo := candidatos[(idx % cardinality(candidatos)) + 1];
            update automacoes set estado = jsonb_set(estado, '{rodizio}', to_jsonb(idx + 1)) where id = a.id;
            a.estado := jsonb_set(a.estado, '{rodizio}', to_jsonb(idx + 1));
            update leads set vendedor_id = novo where id = l.id;
            insert into notificacoes (usuario_id, titulo, mensagem, lead_id)
            values (novo, 'Você recebeu um lead', l.nome || ' foi transferido para você pela automação "' || a.nome || '".', l.id);
            v_resumo := v_resumo || ('transferido para ' || (select nome from profiles where id = novo));
            l.vendedor_id := novo;
          end if;
        when 'transferir_para' then
          dest := nullif(ac ->> 'vendedor_id', '')::uuid;
          if dest is not null and dest <> l.vendedor_id and exists (select 1 from profiles where id = dest and ativo) then
            update leads set vendedor_id = dest where id = l.id;
            insert into notificacoes (usuario_id, titulo, mensagem, lead_id)
            values (dest, 'Você recebeu um lead', l.nome || ' foi transferido para você pela automação "' || a.nome || '".', l.id);
            v_resumo := v_resumo || ('transferido para ' || (select nome from profiles where id = dest));
            l.vendedor_id := dest;
          end if;
        when 'criar_tarefa' then
          insert into atividades (lead_id, tipo, descricao, agendada_para, usuario_id)
          values (l.id, coalesce(nullif(ac ->> 'tipo_atividade', ''), 'tarefa'),
                  coalesce(nullif(ac ->> 'descricao', ''), 'Tarefa criada por automação'),
                  now() + make_interval(secs => coalesce((ac ->> 'em_horas')::numeric, 0) * 3600), null);
          v_resumo := v_resumo || ('tarefa criada: ' || coalesce(nullif(ac ->> 'descricao', ''), 'Tarefa'));
        when 'anotar' then
          insert into atividades (lead_id, tipo, descricao, concluida_em, usuario_id)
          values (l.id, 'nota', coalesce(ac ->> 'texto', ''), now(), null);
          v_resumo := v_resumo || 'anotação registrada'::text;
        when 'notificar' then
          insert into notificacoes (usuario_id, titulo, mensagem, lead_id)
          select p.id, a.nome, replace(coalesce(nullif(ac ->> 'mensagem', ''), 'Automação disparada para {lead}'), '{lead}', l.nome), l.id
          from profiles p
          where p.ativo and case coalesce(ac ->> 'destinatarios', 'gestores')
            when 'responsavel' then p.id = l.vendedor_id
            when 'todos' then true
            when 'gestores_e_responsavel' then p.papel in ('admin', 'gestor') or p.id = l.vendedor_id
            else p.papel in ('admin', 'gestor') end;
          v_resumo := v_resumo || 'notificação enviada'::text;
        when 'qualificar' then
          update leads set qualificacao = least(5, greatest(1, (ac ->> 'valor')::int)) where id = l.id;
          v_resumo := v_resumo || ('qualificação ' || (ac ->> 'valor'));
        when 'pausar' then
          update leads set pausado = true where id = l.id;
          v_resumo := v_resumo || 'negociação pausada'::text;
        when 'copiar_para_funil' then
          select nome into v_funil_nome from funis where id = (ac ->> 'funil_id')::uuid;
          -- nunca cria duas cópias da mesma negociação no mesmo funil
          if v_funil_nome is not null and not exists (select 1 from leads c where c.copia_de = l.id and c.funil_id = (ac ->> 'funil_id')::uuid) then
            dest := coalesce(
              (select id from profiles where ativo and id = nullif(ac ->> 'vendedor_id', '')::uuid),
              l.vendedor_id);
            v_obs := 'Cópia de "' || l.nome || '" criada pela automação "' || a.nome || '"';
            perform set_config('rhino.importacao', '1', true);   -- a cópia entra direto na etapa escolhida
            perform set_config('rhino.observacao', v_obs, true);
            insert into leads (nome, empresa, cnpj, telefone, whatsapp, email, cidade, estado, setor, origem,
              produto_interesse, maquina_interesse, valor_estimado, funil_id, etapa, etapa_id, etapa_desde, status,
              qualificacao, vendedor_id, criado_por, necessidade_confirmada, uso_maquina, respostas, sinais_quentes,
              classificacao, cliente_pediu_proposta, decidiu_compra, dados_contrato_solicitados, pedido_assinado,
              pagamento_confirmado, ultimo_contato, ultima_interacao, copia_de)
            values (l.nome, l.empresa, l.cnpj, l.telefone, l.whatsapp, l.email, l.cidade, l.estado, l.setor, l.origem,
              l.produto_interesse, l.maquina_interesse, l.valor_estimado, (ac ->> 'funil_id')::uuid,
              case when (ac ->> 'funil_id') = funil_padrao_id()::text then (ac ->> 'etapa')::smallint end,
              case when (ac ->> 'funil_id') <> funil_padrao_id()::text then (ac ->> 'etapa_id')::uuid end,
              now(), 'aberto', l.qualificacao, dest, null, l.necessidade_confirmada, l.uso_maquina, l.respostas,
              l.sinais_quentes, l.classificacao, l.cliente_pediu_proposta, l.decidiu_compra, l.dados_contrato_solicitados,
              l.pedido_assinado, l.pagamento_confirmado, l.ultimo_contato, l.ultima_interacao, l.id)
            returning id into copia;
            -- máquinas e valores
            insert into lead_maquinas (lead_id, maquina, valor)
            select copia, m.maquina, m.valor from lead_maquinas m where m.lead_id = l.id order by m.created_at;
            -- histórico: anotações e interações já feitas (tarefas pendentes ficam só na original)
            if coalesce((ac ->> 'copiar_historico')::boolean, true) then
              perform set_config('rhino.sistema', '', true);      -- mantém o autor de cada anotação
              insert into atividades (lead_id, tipo, descricao, agendada_para, concluida_em, usuario_id, created_at)
              select copia, t.tipo, t.descricao, t.agendada_para, t.concluida_em, t.usuario_id, t.created_at
              from atividades t where t.lead_id = l.id and t.concluida_em is not null order by t.created_at;
              perform set_config('rhino.sistema', '1', true);
            end if;
            perform set_config('rhino.importacao', '', true);
            perform set_config('rhino.observacao', '', true);
            insert into atividades (lead_id, tipo, descricao, concluida_em, usuario_id)
            values (copia, 'nota', '📋 ' || v_obs || '. Negociação original: ' || l.nome || ' (' || (select nome from funis where id = l.funil_id) || ').', now(), null);
            begin
              insert into notificacoes (usuario_id, titulo, mensagem, lead_id)
              values (dest, 'Nova negociação em ' || v_funil_nome, l.nome || ' foi copiada para o funil ' || v_funil_nome || ' pela automação "' || a.nome || '".', copia);
            end;
            v_resumo := v_resumo || ('cópia criada no funil ' || v_funil_nome || ' para ' || (select nome from profiles where id = dest));
          elsif v_funil_nome is not null then
            v_resumo := v_resumo || ('cópia já existia no funil ' || v_funil_nome || ', nada foi duplicado');
          end if;
        else null;
        end case;
      end loop;

      insert into automacao_execucoes (automacao_id, lead_id, chave, resumo)
      values (a.id, l.id, v_chave, array_to_string(v_resumo, '; '));
      insert into atividades (lead_id, tipo, descricao, concluida_em, usuario_id)
      values (l.id, 'nota', '🤖 Automação "' || a.nome || '": ' || coalesce(nullif(array_to_string(v_resumo, '; '), ''), 'executada'), now(), null);
      update automacoes set execucoes = execucoes + 1, ultima_execucao = now() where id = a.id;
      total := total + 1;
    end loop;
  end loop;
  perform set_config('rhino.sistema', '', true);
  return total;
end $$;

-- Segurança
alter table public.automacoes          enable row level security;
alter table public.automacao_execucoes enable row level security;
alter table public.notificacoes        enable row level security;

drop policy if exists automacoes_gestao on public.automacoes;
create policy automacoes_gestao on public.automacoes for all to authenticated
  using (public.eh_gestao()) with check (public.eh_gestao());
drop policy if exists execucoes_ler on public.automacao_execucoes;
create policy execucoes_ler on public.automacao_execucoes for select to authenticated using (public.eh_gestao());
drop policy if exists notificacoes_minhas on public.notificacoes;
drop policy if exists notificacoes_marcar on public.notificacoes;
create policy notificacoes_minhas on public.notificacoes for select to authenticated using (usuario_id = auth.uid());
create policy notificacoes_marcar on public.notificacoes for update to authenticated
  using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());

grant select, insert, update, delete on public.automacoes to authenticated;
grant select on public.automacao_execucoes to authenticated;
grant select, update on public.notificacoes to authenticated;
revoke all on public.automacoes, public.automacao_execucoes, public.notificacoes from anon;
revoke execute on function public.executar_automacoes(uuid) from public, anon;
grant execute on function public.executar_automacoes(uuid) to authenticated;

-- Agendamento a cada 15 minutos (Supabase Cron / pg_cron)
do $$ begin
  create extension if not exists pg_cron with schema pg_catalog;
  perform cron.schedule('rhino-automacoes', '*/15 * * * *', 'select public.executar_automacoes()');
exception when others then
  raise notice 'Não foi possível agendar as automações (%). Ative a extensão pg_cron em Database > Extensions e rode este arquivo de novo.', sqlerrm;
end $$;

-- =====================================================================
-- 11. LISTAS CONFIGURÁVEIS (Painel de configurações)
--     Máquinas, fontes (origens), motivos de perda e segmentos (setores).
--     Excluir um item não altera os leads que já usam esse valor.
-- =====================================================================
create table if not exists public.opcoes (
  id          uuid primary key default gen_random_uuid(),
  tipo        text not null check (tipo in ('maquina', 'origem', 'motivo_perda', 'setor')),
  nome        text not null check (trim(nome) <> ''),
  descricao   text,                                  -- motivos de perda: "quando usar"
  ordem       integer not null default 0,
  created_at  timestamptz not null default now()
);
create unique index if not exists opcoes_tipo_nome_idx on public.opcoes (tipo, lower(trim(nome)));

create table if not exists public.sistema_marcos (chave text primary key, created_at timestamptz not null default now());

-- Carga inicial (só na primeira vez; itens excluídos depois não voltam)
do $$ begin
  if not exists (select 1 from public.sistema_marcos where chave = 'opcoes_iniciais') then
    insert into public.opcoes (tipo, nome, ordem) select 'origem', n, o from unnest(array[
      'Google', 'Meta Ads', 'Instagram', 'Site', 'Indicação', 'Feiras e eventos', 'Influenciador', 'Outros']) with ordinality as t(n, o)
      on conflict do nothing;
    insert into public.opcoes (tipo, nome, ordem) select 'setor', n, o from unnest(array[
      'Marcenaria', 'Móveis planejados', 'Comunicação visual', 'Gráfica', 'Outro']) with ordinality as t(n, o)
      on conflict do nothing;
    insert into public.opcoes (tipo, nome, ordem) select 'maquina', n, o from unnest(array[
      'RMC 3000 plus', 'RMC 3000 EXPERT', 'RMC 3000 EXPERT START', 'RMC 3000 EXPERT 2S', 'RMC 3000 EXPERT ATC Importada',
      'RMC 3000 ABSOLUTE', 'RMC 3000 ABSOLUTE ATC', 'RMC PLUS PRO 3000',
      'RMC 5000 plus', 'RMC 5000 2S plus', 'RMC 5000 2S EXPERT', 'RMC 5000 2S EXPERT START', 'RMC 5000 ABSOLUTE ATC',
      'RMC 5000 ABSOLUTE 2S ATC', 'RMC 5000 ABSOLUTE 2S', 'RMC PLUS PRO 5000 2S',
      'RCB 5G', 'RCB 6G', 'RCB 7G', 'RhinoCut 1625 – Mesa de Corte',
      'RML 1310 – Laser CO2', 'RML 1325 – Laser CO2', 'Fiber Laser', 'RMF 1530 – Fiber Laser', 'RMS 1500 – Solda Laser',
      'Dobradeira Letra Caixa', 'Dobradeira Letra Caixa TRIM', 'Solda Letra Caixa']) with ordinality as t(n, o)
      on conflict do nothing;
    insert into public.opcoes (tipo, nome, descricao, ordem) values
      ('motivo_perda', 'Sem retorno', '6 tentativas em 15 dias, alternando ligação e WhatsApp em horários diferentes, todas registradas no CRM, sem resposta.', 1),
      ('motivo_perda', 'Não é cliente potencial', 'Fornecedor, curioso, estudante, cliente de pós-venda/assistência.', 2),
      ('motivo_perda', 'Fora do perfil', 'Setor ou necessidade que nossas máquinas não atendem.', 3),
      ('motivo_perda', 'Sem condição de compra', 'Sem orçamento e sem acesso a financiamento.', 4),
      ('motivo_perda', 'Comprou de concorrente', 'Fechou com outra empresa.', 5),
      ('motivo_perda', 'Preço', 'O cliente desistiu da compra por causa do preço.', 6),
      ('motivo_perda', 'Prazo de entrega', 'O prazo de entrega da máquina não atende a necessidade do cliente.', 7),
      ('motivo_perda', 'Condição de pagamento', 'As condições de pagamento oferecidas não atendem o cliente.', 8)
      on conflict do nothing;
    insert into public.sistema_marcos (chave) values ('opcoes_iniciais');
  end if;
end $$;

alter table public.opcoes enable row level security;
alter table public.sistema_marcos enable row level security;
drop policy if exists opcoes_ler on public.opcoes;
drop policy if exists opcoes_admin on public.opcoes;
create policy opcoes_ler on public.opcoes for select to authenticated using (public.usuario_ativo());
create policy opcoes_admin on public.opcoes for all to authenticated using (public.eh_admin()) with check (public.eh_admin());
grant select, insert, update, delete on public.opcoes to authenticated;
revoke all on public.opcoes, public.sistema_marcos from anon;
revoke all on public.sistema_marcos from authenticated;

-- =====================================================================
-- 12. INTEGRAÇÃO RD STATION CRM (cópia só de ida: RD → este CRM)
--     A função de borda "sincronizar-rd" busca os dados na API do RD e
--     chama as funções rd_aplicar_* abaixo. As negociações copiadas
--     entram como estão no RD (sem as regras do Método Rhino) e ficam
--     marcadas com o que falta pelo método (rd_pendencias).
-- =====================================================================
alter table public.leads         add column if not exists rd_id text;
alter table public.leads         add column if not exists rd_atualizado_em timestamptz;
alter table public.leads         add column if not exists rd_pendencias text[] not null default '{}';
alter table public.leads         add column if not exists rd_responsavel text;
alter table public.atividades    add column if not exists rd_id text;
alter table public.lead_maquinas add column if not exists rd_id text;
alter table public.funis         add column if not exists rd_pipeline_id text;
alter table public.funil_etapas  add column if not exists rd_stage_id text;
alter table public.profiles      add column if not exists rd_user_id text;
create unique index if not exists leads_rd_idx      on public.leads (rd_id) where rd_id is not null;
create unique index if not exists atividades_rd_idx on public.atividades (rd_id) where rd_id is not null;
create unique index if not exists funis_rd_idx      on public.funis (rd_pipeline_id) where rd_pipeline_id is not null;
create unique index if not exists etapas_rd_idx     on public.funil_etapas (rd_stage_id) where rd_stage_id is not null;

-- Para onde vai cada etapa do RD
create table if not exists public.rd_etapas (
  rd_stage_id     text primary key,
  rd_pipeline_id  text not null,
  rd_funil_nome   text,
  rd_etapa_nome   text,
  rd_ordem        integer,
  funil_id        uuid references public.funis (id) on delete set null,
  etapa           smallint check (etapa between 1 and 8),   -- quando vai para o Funil Padrão
  etapa_id        uuid references public.funil_etapas (id) on delete set null,
  atualizado_em   timestamptz not null default now()
);

create table if not exists public.rd_usuarios (
  rd_user_id  text primary key,
  nome        text,
  email       text,
  ativo       boolean,
  profile_id  uuid references public.profiles (id) on delete set null
);

create table if not exists public.rd_config (
  id       integer primary key default 1 check (id = 1),
  url      text,           -- endereço da função sincronizar-rd
  segredo  text,           -- protege o webhook e o agendador
  ativo    boolean not null default false,
  atualizado_em timestamptz not null default now()
);

create table if not exists public.rd_sync_estado (
  id                     integer primary key default 1 check (id = 1),
  fase                   text not null default 'parado',   -- parado | funis | negociacoes | anotacoes | tarefas | concluido
  pagina                 integer not null default 1,
  inicio_importacao      timestamptz,
  fim_importacao         timestamptz,
  ultima_sincronizacao   timestamptz,
  negociacoes            integer not null default 0,
  anotacoes              integer not null default 0,
  tarefas                integer not null default 0,
  ultimo_erro            text,
  ultimo_erro_em         timestamptz,
  atualizado_em          timestamptz not null default now()
);
alter table public.rd_sync_estado add column if not exists cursor text;            -- próxima página (quando o RD manda)
alter table public.rd_sync_estado add column if not exists janela date;            -- mês sendo lido (anotações/tarefas)
alter table public.rd_sync_estado add column if not exists travado_ate timestamptz; -- evita duas execuções ao mesmo tempo
alter table public.rd_sync_estado add column if not exists webhooks boolean not null default false;
alter table public.rd_sync_estado add column if not exists primeira_data timestamptz;      -- negociação mais antiga do RD
alter table public.rd_sync_estado add column if not exists ativo boolean not null default false;   -- espelho de rd_config.ativo, para a tela
alter table public.rd_sync_estado add column if not exists funil_atual integer not null default 0;  -- qual funil do RD está sendo importado
insert into public.rd_sync_estado (id) values (1) on conflict do nothing;

create table if not exists public.rd_log (
  id          bigint generated always as identity primary key,
  nivel       text not null default 'info',
  mensagem    text not null,
  created_at  timestamptz not null default now()
);

-- Normaliza texto para comparar nomes ("Em qualificação" = "em qualificacao")
create or replace function public.rd_norm(t text)
returns text language sql immutable as $$
  select lower(trim(regexp_replace(translate(coalesce(t, ''),
    'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ', 'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn'), '\s+', ' ', 'g')))
$$;

-- Etapa do Funil Padrão com o mesmo nome (ou nulo)
create or replace function public.rd_etapa_padrao(nome text)
returns smallint language sql immutable as $$
  select case rd_norm(nome)
    when 'sem contato' then 1 when 'em qualificacao' then 2 when 'qualificacao' then 2
    when 'em andamento' then 3 when 'proposta enviada' then 4 when 'em fechamento' then 5
    when 'maquina vendida' then 6 when 'vendido' then 6 when 'interesse futuro' then 7
    when 'desqualificado' then 8 end::smallint
$$;

-- Funis e etapas do RD. Um funil cujas etapas têm todas o mesmo nome das
-- etapas do Funil Padrão (ex.: FUNIL 2027) vai para o Funil Padrão.
-- Os demais viram funis espelho "RD · nome", com as mesmas etapas.
create or replace function public.rd_aplicar_funis(lista jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare p jsonb; st jsonb; f_id uuid; e_id uuid; todas_batem boolean; n int := 0; v_ordem int;
begin
  -- só ficam mapeadas as etapas dos funis recebidos
  delete from rd_etapas where rd_pipeline_id not in (select x ->> 'id' from jsonb_array_elements(coalesce(lista, '[]'::jsonb)) x);
  for p in select * from jsonb_array_elements(coalesce(lista, '[]'::jsonb)) loop
    select coalesce(bool_and(rd_etapa_padrao(x ->> 'name') is not null), false) into todas_batem
    from jsonb_array_elements(coalesce(p -> 'deal_stages', '[]'::jsonb)) x;

    if todas_batem then
      f_id := funil_padrao_id();
    else
      select id into f_id from funis where rd_pipeline_id = p ->> 'id';
      if f_id is null then
        insert into funis (nome, ordem, rd_pipeline_id) values ('RD · ' || coalesce(p ->> 'name', 'Funil'), 50 + coalesce((p ->> 'order')::int, 0), p ->> 'id')
        returning id into f_id;
      else
        update funis set nome = 'RD · ' || coalesce(p ->> 'name', 'Funil') where id = f_id;
      end if;
    end if;

    v_ordem := 0;
    for st in select * from jsonb_array_elements(coalesce(p -> 'deal_stages', '[]'::jsonb)) x order by coalesce((x ->> 'order')::int, 0) loop
      e_id := null;
      if not todas_batem then
        select id into e_id from funil_etapas where rd_stage_id = st ->> 'id';
        if e_id is null then
          insert into funil_etapas (funil_id, nome, ordem, tipo, rd_stage_id, cor)
          values (f_id, coalesce(st ->> 'name', 'Etapa'), v_ordem, 'aberta', st ->> 'id', '#64748b') returning id into e_id;
        else
          update funil_etapas set nome = coalesce(st ->> 'name', nome), ordem = v_ordem where id = e_id;
        end if;
      end if;
      insert into rd_etapas (rd_stage_id, rd_pipeline_id, rd_funil_nome, rd_etapa_nome, rd_ordem, funil_id, etapa, etapa_id, atualizado_em)
      values (st ->> 'id', p ->> 'id', p ->> 'name', st ->> 'name', v_ordem, f_id,
              case when todas_batem then rd_etapa_padrao(st ->> 'name') end, e_id, now())
      on conflict (rd_stage_id) do update set rd_funil_nome = excluded.rd_funil_nome, rd_etapa_nome = excluded.rd_etapa_nome,
        rd_ordem = excluded.rd_ordem, funil_id = excluded.funil_id, etapa = excluded.etapa, etapa_id = excluded.etapa_id, atualizado_em = now();
      v_ordem := v_ordem + 1;
    end loop;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Usuários do RD: ligados aos usuários deste CRM pelo e-mail
create or replace function public.rd_aplicar_usuarios(lista jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare u jsonb; pid uuid; n int := 0;
begin
  for u in select * from jsonb_array_elements(coalesce(lista, '[]'::jsonb)) loop
    select id into pid from profiles where lower(email) = lower(u ->> 'email') limit 1;
    insert into rd_usuarios (rd_user_id, nome, email, ativo, profile_id)
    values (u ->> 'id', u ->> 'name', u ->> 'email', coalesce((u ->> 'active')::boolean, true), pid)
    on conflict (rd_user_id) do update set nome = excluded.nome, email = excluded.email, ativo = excluded.ativo, profile_id = excluded.profile_id;
    if pid is not null then update profiles set rd_user_id = u ->> 'id' where id = pid; end if;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Usuário deste CRM correspondente a um usuário do RD (pelo id ou e-mail)
create or replace function public.rd_perfil(rd_user jsonb)
returns uuid language sql stable security definer set search_path = public as $$
  select coalesce(
    (select profile_id from rd_usuarios where rd_user_id = coalesce(rd_user ->> 'id', rd_user ->> '_id')),
    (select id from profiles where lower(email) = lower(rd_user ->> 'email') limit 1))
$$;

-- Valor de um campo personalizado do RD pelo nome (rótulo)
create or replace function public.rd_campo(d jsonb, variedades text[])
returns text language sql immutable as $$
  select nullif(trim(coalesce(c ->> 'value', '')), '')
  from jsonb_array_elements(coalesce(d -> 'deal_custom_fields', '[]'::jsonb)) c
  where rd_norm(coalesce(c -> 'custom_field' ->> 'label', c ->> 'label', c -> 'custom_field' ->> 'name')) = any (variedades)
  limit 1
$$;

-- Aplica uma negociação do RD (cria ou atualiza a cópia)
create or replace function public.rd_aplicar_negociacao(d jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  rid text := coalesce(d ->> 'id', d ->> '_id');
  stage_id text := coalesce(d -> 'deal_stage' ->> 'id', d -> 'deal_stage' ->> '_id', d ->> 'deal_stage_id');
  m record; atual record; lid uuid; vend uuid;
  ct jsonb := coalesce(d -> 'contacts' -> 0, '{}'::jsonb);
  fone text; mail text; venceu text; v_etapa smallint; v_etapa_id uuid; v_funil uuid; v_status text; justif text; p jsonb;
begin
  if rid is null then return null; end if;
  perform set_config('rhino.importacao', '1', true);

  select * into m from rd_etapas where rd_stage_id = stage_id;
  -- Negociação fora dos funis copiados (ou movida para outro funil no RD): não fica aqui
  if m.rd_stage_id is null then
    delete from leads where rd_id = rid;
    perform set_config('rhino.importacao', '', true);
    return null;
  end if;
  v_funil := coalesce(m.funil_id, funil_padrao_id());
  venceu := lower(coalesce(d ->> 'win', 'null'));
  justif := coalesce(nullif(d -> 'deal_lost_reason' ->> 'name', ''), nullif(d ->> 'lost_reason', ''), 'Perdido no RD Station');

  if v_funil = funil_padrao_id() then
    v_etapa := case when venceu = 'true' then 6 when venceu = 'false' then 8 else coalesce(m.etapa, 1) end;
    v_etapa_id := null;
    v_status := case v_etapa when 6 then 'ganho' when 8 then 'perdido' else 'aberto' end;
  else
    v_etapa := null;
    v_etapa_id := coalesce(m.etapa_id, (select id from funil_etapas where funil_id = v_funil order by ordem limit 1));
    v_status := case venceu when 'true' then 'ganho' when 'false' then 'perdido' else 'aberto' end;
  end if;

  vend := coalesce(rd_perfil(d -> 'user'),
                   (select id from profiles where papel = 'admin' and ativo order by created_at limit 1));
  fone := coalesce(ct -> 'phones' -> 0 ->> 'phone', rd_campo(d, array['whatsapp', 'telefone', 'celular']));
  mail := coalesce(ct -> 'emails' -> 0 ->> 'email', rd_campo(d, array['e-mail', 'email']));

  select id, etapa, etapa_id, etapa_desde into atual from leads where rd_id = rid;
  if atual.id is null then
    insert into leads (rd_id, nome, empresa, whatsapp, email, cidade, estado, setor, origem, valor_estimado,
      funil_id, etapa, etapa_id, etapa_desde, status, pausado, qualificacao, previsao_fechamento,
      vendedor_id, criado_por, justificativa_perda, fechado_em, created_at, ultima_interacao, rd_atualizado_em, rd_responsavel,
      necessidade_confirmada)
    values (rid, coalesce(nullif(d ->> 'name', ''), ct ->> 'name', 'Sem nome'), d -> 'organization' ->> 'name', fone, mail,
      rd_campo(d, array['cidade']), upper(left(rd_campo(d, array['estado', 'uf']), 2)),
      rd_campo(d, array['setor de atuacao', 'setor', 'segmento']), d -> 'deal_source' ->> 'name',
      nullif(d ->> 'amount_total', '')::numeric,
      v_funil, v_etapa, v_etapa_id, coalesce((d ->> 'updated_at')::timestamptz, now()), v_status,
      coalesce((d ->> 'hold')::boolean, false), (case when (d ->> 'rating') ~ '^[1-5]$' then (d ->> 'rating')::smallint end),
      nullif(left(d ->> 'prediction_date', 10), '')::date,
      vend, null, case when v_status = 'perdido' then justif end,
      case when v_status <> 'aberto' then coalesce(nullif(d ->> 'closed_at', '')::timestamptz, nullif(d ->> 'updated_at', '')::timestamptz, nullif(d ->> 'created_at', '')::timestamptz, now()) end,
      coalesce((d ->> 'created_at')::timestamptz, now()), coalesce((d ->> 'updated_at')::timestamptz, now()), now(),
      d -> 'user' ->> 'name', v_etapa is not null and v_etapa >= 3)
    returning id into lid;
  else
    lid := atual.id;
    update leads set
      nome = coalesce(nullif(d ->> 'name', ''), nome),
      empresa = coalesce(d -> 'organization' ->> 'name', empresa),
      whatsapp = coalesce(fone, whatsapp), email = coalesce(mail, email),
      cidade = coalesce(rd_campo(d, array['cidade']), cidade),
      estado = coalesce(upper(left(rd_campo(d, array['estado', 'uf']), 2)), estado),
      setor = coalesce(rd_campo(d, array['setor de atuacao', 'setor', 'segmento']), setor),
      origem = coalesce(d -> 'deal_source' ->> 'name', origem),
      funil_id = v_funil, etapa = v_etapa, etapa_id = v_etapa_id, status = v_status,
      etapa_anterior = case when etapa is distinct from v_etapa then etapa else etapa_anterior end,
      etapa_anterior_id = case when etapa_id is distinct from v_etapa_id then etapa_id else etapa_anterior_id end,
      etapa_desde = case when etapa is distinct from v_etapa or etapa_id is distinct from v_etapa_id then now() else etapa_desde end,
      pausado = coalesce((d ->> 'hold')::boolean, pausado),
      qualificacao = coalesce(case when (d ->> 'rating') ~ '^[1-5]$' then (d ->> 'rating')::smallint end, qualificacao),
      previsao_fechamento = coalesce(nullif(left(d ->> 'prediction_date', 10), '')::date, previsao_fechamento),
      vendedor_id = vend,
      justificativa_perda = case when v_status = 'perdido' then coalesce(justificativa_perda, justif) end,
      -- data de fechamento: a do RD; sem ela, o momento em que a venda/perda chegou aqui
      fechado_em = case when v_status = 'aberto' then null
                        else coalesce(nullif(d ->> 'closed_at', '')::timestamptz,
                                      case when status = v_status then fechado_em end, now()) end,
      rd_atualizado_em = now(), rd_responsavel = d -> 'user' ->> 'name'
    where id = lid;
  end if;

  -- Produtos da negociação viram as máquinas do lead
  if jsonb_typeof(d -> 'deal_products') = 'array' then
    delete from lead_maquinas where lead_id = lid;
    for p in select * from jsonb_array_elements(d -> 'deal_products') loop
      insert into lead_maquinas (lead_id, maquina, valor, rd_id)
      values (lid, coalesce(p ->> 'name', 'Produto'),
              coalesce(nullif(p ->> 'total', '')::numeric, nullif(p ->> 'price', '')::numeric * coalesce(nullif(p ->> 'amount', '')::numeric, 1)),
              coalesce(p ->> 'id', p ->> '_id'));
    end loop;
  end if;
  -- O valor total oficial é o do RD
  update leads set valor_estimado = coalesce(nullif(d ->> 'amount_total', '')::numeric, valor_estimado) where id = lid;

  perform rd_atualizar_pendencias(lid);
  perform set_config('rhino.importacao', '', true);
  return lid;
end $$;

-- O que falta pelo Método Rhino para estar na etapa atual
create or replace function public.rd_atualizar_pendencias(lid uuid)
returns void language plpgsql security definer set search_path = public as $$
declare l public.leads; pend text[] := '{}'; e int;
begin
  select * into l from leads where id = lid;
  if l.id is null or l.etapa is null then
    update leads set rd_pendencias = '{}' where id = lid; return;
  end if;
  -- critérios acumulados de todas as etapas do caminho principal até a atual
  if l.etapa between 2 and 6 then
    for e in 2 .. l.etapa loop
      pend := pend || pendencias_etapa(l, e::smallint);
    end loop;
  elsif l.etapa = 7 then
    pend := pendencias_etapa(l, 7::smallint);
  end if;
  pend := array(select x from unnest(pend) with ordinality t(x, o)
                where x not in ('Necessidade real de máquina confirmada', 'Cliente decidiu pela compra',
                                'Dados para contrato solicitados', 'Pedido assinado', 'Entrada paga ou financiamento aprovado')
                group by x order by min(o));
  perform set_config('rhino.importacao', '1', true);
  update leads set rd_pendencias = pend where id = lid;
end $$;

-- Anotações e interações do RD viram atividades concluídas
create or replace function public.rd_aplicar_atividades(lista jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare a jsonb; lid uuid; n int := 0; afetados uuid[] := '{}'; v_tipo text;
begin
  for a in select * from jsonb_array_elements(coalesce(lista, '[]'::jsonb)) loop
    select id into lid from leads where rd_id = a ->> 'deal_id';
    continue when lid is null;
    continue when lower(coalesce(a ->> 'type', '')) in ('resource_log', 'workflow_recursive_limit');
    v_tipo := case lower(coalesce(a ->> 'type', 'note'))
      when 'email' then 'email' when 'response' then 'email' when 'call' then 'ligacao'
      when 'messenger' then 'whatsapp' when 'whatsapp_audio' then 'whatsapp' when 'whatsapp_transcription' then 'whatsapp'
      else 'nota' end;
    insert into atividades (rd_id, lead_id, tipo, descricao, concluida_em, usuario_id, created_at)
    values ('nota:' || coalesce(a ->> 'id', a ->> '_id'), lid, v_tipo,
            case when lower(coalesce(a ->> 'type', 'note')) in ('note', 'email', 'call', 'messenger', 'response', 'whatsapp_audio', 'whatsapp_transcription')
                 then coalesce(a ->> 'text', '') else '[RD · ' || (a ->> 'type') || '] ' || coalesce(a ->> 'text', '') end,
            coalesce((a ->> 'date')::timestamptz, now()),
            (select profile_id from rd_usuarios where rd_user_id = a ->> 'user_id'),
            coalesce((a ->> 'date')::timestamptz, now()))
    on conflict (rd_id) where rd_id is not null do update set descricao = excluded.descricao, concluida_em = excluded.concluida_em;
    n := n + 1; afetados := afetados || lid;
  end loop;
  perform rd_atualizar_pendencias(x) from (select distinct unnest(afetados) x) t;
  return n;
end $$;

-- Tarefas do RD viram tarefas (pendentes ou concluídas)
create or replace function public.rd_aplicar_tarefas(lista jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare t jsonb; lid uuid; n int := 0; afetados uuid[] := '{}'; quando timestamptz; usuario uuid;
begin
  for t in select * from jsonb_array_elements(coalesce(lista, '[]'::jsonb)) loop
    select id into lid from leads where rd_id = coalesce(t ->> 'deal_id', t -> 'deal' ->> 'id');
    continue when lid is null;
    quando := case when nullif(t ->> 'date', '') is null then null
                   else ((left(t ->> 'date', 10) || ' ' || coalesce(nullif(t ->> 'hour', ''), '09:00'))::timestamp at time zone 'America/Sao_Paulo') end;
    usuario := (select profile_id from rd_usuarios where rd_user_id = coalesce(t ->> 'user_id', t -> 'user_ids' ->> 0, t -> 'users' -> 0 ->> 'id'));
    insert into atividades (rd_id, lead_id, tipo, descricao, agendada_para, concluida_em, usuario_id)
    values ('tarefa:' || coalesce(t ->> 'id', t ->> '_id'), lid,
            case lower(coalesce(t ->> 'type', 'task')) when 'call' then 'ligacao' when 'email' then 'email' when 'meeting' then 'reuniao'
              when 'visit' then 'visita' when 'whatsapp' then 'whatsapp' else 'tarefa' end,
            concat_ws(' · ', nullif(t ->> 'subject', ''), nullif(t ->> 'notes', '')),
            quando,
            case when coalesce((t ->> 'done')::boolean, false) then coalesce(nullif(t ->> 'done_date', '')::timestamptz, now()) end,
            usuario)
    on conflict (rd_id) where rd_id is not null do update set
      tipo = excluded.tipo, descricao = excluded.descricao, agendada_para = excluded.agendada_para, concluida_em = excluded.concluida_em;
    n := n + 1; afetados := afetados || lid;
  end loop;
  perform rd_atualizar_pendencias(x) from (select distinct unnest(afetados) x) t;
  return n;
end $$;

create or replace function public.rd_excluir_negociacao(rid text)
returns void language sql security definer set search_path = public as $$
  delete from leads where rd_id = rid
$$;

create or replace function public.rd_aplicar_negociacoes(lista jsonb)
returns integer language plpgsql security definer set search_path = public as $$
declare d jsonb; n int := 0;
begin
  for d in select * from jsonb_array_elements(coalesce(lista, '[]'::jsonb)) loop
    if rd_aplicar_negociacao(d) is not null then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- Segurança: só a função de borda (service_role) aplica dados; o admin lê o estado
alter table public.rd_etapas      enable row level security;
alter table public.rd_usuarios    enable row level security;
alter table public.rd_config      enable row level security;
alter table public.rd_sync_estado enable row level security;
alter table public.rd_log         enable row level security;
drop policy if exists rd_etapas_ler on public.rd_etapas;
drop policy if exists rd_usuarios_ler on public.rd_usuarios;
drop policy if exists rd_estado_ler on public.rd_sync_estado;
drop policy if exists rd_log_ler on public.rd_log;
create policy rd_etapas_ler   on public.rd_etapas      for select to authenticated using (public.eh_admin());
create policy rd_usuarios_ler on public.rd_usuarios    for select to authenticated using (public.eh_admin());
create policy rd_estado_ler   on public.rd_sync_estado for select to authenticated using (public.eh_admin());
create policy rd_log_ler      on public.rd_log         for select to authenticated using (public.eh_admin());
grant select on public.rd_etapas, public.rd_usuarios, public.rd_sync_estado, public.rd_log to authenticated;
revoke all on public.rd_config from anon, authenticated;   -- guarda o segredo: nenhum usuário lê

do $$ declare f text; begin
  foreach f in array array['rd_aplicar_funis(jsonb)', 'rd_aplicar_usuarios(jsonb)', 'rd_aplicar_negociacao(jsonb)', 'rd_aplicar_negociacoes(jsonb)',
                           'rd_aplicar_atividades(jsonb)', 'rd_aplicar_tarefas(jsonb)', 'rd_excluir_negociacao(text)', 'rd_atualizar_pendencias(uuid)', 'rd_perfil(jsonb)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant execute on function public.%s to service_role', f);
    end if;
  end loop;
end $$;

-- Agendador: chama a função sincronizar-rd a cada 5 minutos (depois de ativada na tela)
create or replace function public.rd_chamar_sincronizacao()
returns void language plpgsql security definer set search_path = public as $$
declare c record;
begin
  select * into c from rd_config where id = 1 and ativo and url is not null;
  if c.url is null then return; end if;
  perform net.http_post(url := c.url, body := '{"acao":"agendada"}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-segredo', c.segredo),
    timeout_milliseconds := 60000);
end $$;
revoke execute on function public.rd_chamar_sincronizacao() from public, anon, authenticated;

do $$ begin
  create extension if not exists pg_net;
  create extension if not exists pg_cron with schema pg_catalog;
  perform cron.schedule('rhino-rd-sincronizacao', '*/5 * * * *', 'select public.rd_chamar_sincronizacao()');
exception when others then
  raise notice 'Não foi possível agendar a sincronização com o RD (%). Ative as extensões pg_cron e pg_net em Database > Extensions e rode este arquivo de novo.', sqlerrm;
end $$;

create or replace function public.rd_excluir_tarefa(tid text)
returns void language sql security definer set search_path = public as $$
  delete from atividades where rd_id = 'tarefa:' || tid
$$;
revoke execute on function public.rd_excluir_tarefa(text) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.rd_excluir_tarefa(text) to service_role;
    grant select, insert, update on public.rd_config, public.rd_sync_estado to service_role;
    grant insert on public.rd_log to service_role;
  end if;
end $$;

-- Trava simples para não rodar duas sincronizações ao mesmo tempo
create or replace function public.rd_travar(segundos integer)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update rd_sync_estado set travado_ate = now() + make_interval(secs => segundos)
  where id = 1 and (travado_ate is null or travado_ate < now());
  return found;
end $$;
create or replace function public.rd_destravar()
returns void language sql security definer set search_path = public as $$
  update rd_sync_estado set travado_ate = null where id = 1
$$;
revoke execute on function public.rd_travar(integer), public.rd_destravar() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.rd_travar(integer), public.rd_destravar() to service_role;
  end if;
end $$;

-- =====================================================================
-- 13. ADMINISTRADOR DEFINE A SENHA DE OUTRO USUÁRIO
--     Sem precisar da senha atual. Só administradores ativos podem usar.
-- =====================================================================
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create or replace function public.admin_definir_senha(p_usuario uuid, p_senha text)
returns void language plpgsql security definer set search_path = public, extensions, auth as $$
begin
  if not public.eh_admin() then
    raise exception 'Apenas administradores podem alterar a senha de outro usuário.';
  end if;
  if p_usuario = auth.uid() then
    raise exception 'Para trocar a sua própria senha, use "Alterar senha" no menu.';
  end if;
  if length(coalesce(p_senha, '')) < 6 then
    raise exception 'A senha precisa ter pelo menos 6 caracteres.';
  end if;
  if not exists (select 1 from public.profiles where id = p_usuario) then
    raise exception 'Usuário não encontrado.';
  end if;
  update auth.users
     set encrypted_password = crypt(p_senha, gen_salt('bf')),
         email_confirmed_at = coalesce(email_confirmed_at, now()),   -- libera o acesso mesmo sem confirmar o e-mail
         updated_at = now()
   where id = p_usuario;
end $$;
revoke execute on function public.admin_definir_senha(uuid, text) from public, anon;
grant execute on function public.admin_definir_senha(uuid, text) to authenticated;

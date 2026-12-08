create schema if not exists konecta_private;
revoke all on schema konecta_private from public, anon, authenticated;
grant usage on schema konecta_private to service_role;

create table if not exists konecta_private.agent_workspace_proposals (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references auth.users(id) on delete restrict,
  agent_key text not null check (agent_key in ('core','community','security','creator','discovery','localization','media','partners','product','support','analytics','cyber_guard')),
  objective text not null check (char_length(objective) between 12 and 3000),
  source_manifest jsonb not null default '[]'::jsonb,
  patch text not null check (char_length(patch) between 1 and 120000),
  risk_flags jsonb not null default '[]'::jsonb,
  model text not null,
  status text not null default 'pending_review' check (status in ('pending_review','approved','rejected')),
  reviewed_by uuid references auth.users(id) on delete restrict,
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists agent_workspace_proposals_created_at_idx on konecta_private.agent_workspace_proposals (created_at desc);
create index if not exists agent_workspace_proposals_status_idx on konecta_private.agent_workspace_proposals (status, created_at desc);
create index if not exists agent_workspace_proposals_created_by_idx on konecta_private.agent_workspace_proposals (created_by, created_at desc);

create table if not exists konecta_private.agent_workspace_events (
  id bigint generated always as identity primary key,
  proposal_id uuid references konecta_private.agent_workspace_proposals(id) on delete restrict,
  actor_user_id uuid not null references auth.users(id) on delete restrict,
  event_type text not null check (event_type in ('proposal_created','proposal_approved','proposal_rejected','patch_exported')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists agent_workspace_events_proposal_idx on konecta_private.agent_workspace_events (proposal_id, created_at desc);

alter table konecta_private.agent_workspace_proposals enable row level security;
alter table konecta_private.agent_workspace_events enable row level security;
revoke all on all tables in schema konecta_private from public, anon, authenticated;
grant select, insert, update on konecta_private.agent_workspace_proposals to service_role;
grant select, insert on konecta_private.agent_workspace_events to service_role;
grant usage, select on all sequences in schema konecta_private to service_role;
comment on schema konecta_private is 'Dados privados do motor de propostas dos agentes; acesso apenas por Edge Functions autenticadas.';
comment on table konecta_private.agent_workspace_proposals is 'Propostas de patch geradas por IA; nunca executadas automaticamente nem aplicadas em produção.';
comment on table konecta_private.agent_workspace_events is 'Auditoria imutável das operações da oficina de agentes.';

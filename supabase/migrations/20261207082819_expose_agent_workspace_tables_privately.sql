-- As tabelas são movidas para public porque o PostgREST do projecto não expõe schemas privados.
-- Continuam inacessíveis aos papéis anon/authenticated e são usadas apenas pela Edge Function com service_role.
alter table konecta_private.agent_workspace_proposals set schema public;
alter table public.agent_workspace_proposals rename to konecta_agent_workspace_proposals;
alter table konecta_private.agent_workspace_events set schema public;
alter table public.agent_workspace_events rename to konecta_agent_workspace_events;
revoke all on public.konecta_agent_workspace_proposals from public, anon, authenticated;
revoke all on public.konecta_agent_workspace_events from public, anon, authenticated;
grant select, insert, update on public.konecta_agent_workspace_proposals to service_role;
grant select, insert on public.konecta_agent_workspace_events to service_role;
comment on table public.konecta_agent_workspace_proposals is 'Propostas de patch geradas por IA; RLS activa e acesso apenas por Edge Function administrativa.';
comment on table public.konecta_agent_workspace_events is 'Auditoria imutável das operações da oficina de agentes; acesso apenas por Edge Function administrativa.';
drop schema konecta_private;

# Matriz de Permissões e Cargos Comunitários (`communities.community_role_matrix`)

- **Domínio:** Comunidades (`communities` → Supabase `communities`)
- **Padrão Arquitetural:** `policy_matrix`
- **Versão:** 1.0.0 | **Prioridade:** 92

Avalia permissões de fundador, moderador e membro sobre anúncios, regras e moderação local.

## Funcionalidades Implementadas e Testadas
1. `communities.community_role_matrix.core_engine` — Matriz de Políticas de CommunityMemberPolicy (`src/communityRoleMatrixPolicy.service.ts`)
2. `communities.community_role_matrix.batch_audit` — Auditoria e Consolidação em Lote de CommunityMemberPolicy (`src/communityRoleMatrixBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/community-role-matrix.test.ts`

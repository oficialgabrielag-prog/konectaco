# Resumo de Seguidos — Ciclo de Estados (Núcleo Base) (`feed.following_digest_lifecycle_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `state_machine`
- **Versão:** 1.0.0 | **Prioridade:** 98

Transições auditáveis de estado sem regressões inválidas para resumo de seguidos no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.following_digest_lifecycle_core_engine.core_engine` — Máquina de Estados de FollowingFeedSlice (`src/followingDigestLifecycleCoreEngineStateMachine.service.ts`)
2. `feed.following_digest_lifecycle_core_engine.batch_audit` — Auditoria e Consolidação em Lote de FollowingFeedSlice (`src/followingDigestLifecycleCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/following-digest-lifecycle-core-engine.test.ts`

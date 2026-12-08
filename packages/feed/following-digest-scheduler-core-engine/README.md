# Resumo de Seguidos — Fila e Agendamento (Núcleo Base) (`feed.following_digest_scheduler_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `scheduler_queue`
- **Versão:** 1.0.0 | **Prioridade:** 98

Agendamento priorizado e controlo de tentativas para resumo de seguidos no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.following_digest_scheduler_core_engine.core_engine` — Fila Prioritária de FollowingFeedSlice (`src/followingDigestSchedulerCoreEngineScheduler.service.ts`)
2. `feed.following_digest_scheduler_core_engine.batch_audit` — Auditoria e Consolidação em Lote de FollowingFeedSlice (`src/followingDigestSchedulerCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/following-digest-scheduler-core-engine.test.ts`

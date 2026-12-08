# Sincronização de Guardados — Fila e Agendamento (Núcleo Base) (`feed.bookmark_sync_scheduler_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `scheduler_queue`
- **Versão:** 1.0.0 | **Prioridade:** 98

Agendamento priorizado e controlo de tentativas para sincronização de guardados no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.bookmark_sync_scheduler_core_engine.core_engine` — Fila Prioritária de SavedFeedEntry (`src/bookmarkSyncSchedulerCoreEngineScheduler.service.ts`)
2. `feed.bookmark_sync_scheduler_core_engine.batch_audit` — Auditoria e Consolidação em Lote de SavedFeedEntry (`src/bookmarkSyncSchedulerCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/bookmark-sync-scheduler-core-engine.test.ts`

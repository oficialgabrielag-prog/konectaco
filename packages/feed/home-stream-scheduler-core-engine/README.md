# Stream Principal — Fila e Agendamento (Núcleo Base) (`feed.home_stream_scheduler_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `scheduler_queue`
- **Versão:** 1.0.0 | **Prioridade:** 98

Agendamento priorizado e controlo de tentativas para stream principal no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.home_stream_scheduler_core_engine.core_engine` — Fila Prioritária de HomeFeedEntry (`src/homeStreamSchedulerCoreEngineScheduler.service.ts`)
2. `feed.home_stream_scheduler_core_engine.batch_audit` — Auditoria e Consolidação em Lote de HomeFeedEntry (`src/homeStreamSchedulerCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/home-stream-scheduler-core-engine.test.ts`

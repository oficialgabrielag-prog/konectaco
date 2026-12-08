# Deduplicador de Denúncias por Alvo — Fila e Agendamento (Núcleo Base) (`moderation.report_dedup_queue_scheduler_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `scheduler_queue`
- **Versão:** 1.0.0 | **Prioridade:** 94

Agendamento priorizado e controlo de tentativas para deduplicador de denúncias por alvo no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.report_dedup_queue_scheduler_core_engine.core_engine` — Fila Prioritária de ModerationReportKey (`src/reportDedupQueueSchedulerCoreEngineScheduler.service.ts`)
2. `moderation.report_dedup_queue_scheduler_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ModerationReportKey (`src/reportDedupQueueSchedulerCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/report-dedup-queue-scheduler-core-engine.test.ts`

# Controlador de Prazo de Recursos de Moderação — Fila e Agendamento (Núcleo Base) (`moderation.appeal_sla_tracker_scheduler_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `scheduler_queue`
- **Versão:** 1.0.0 | **Prioridade:** 94

Agendamento priorizado e controlo de tentativas para controlador de prazo de recursos de moderação no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.appeal_sla_tracker_scheduler_core_engine.core_engine` — Fila Prioritária de ModerationAppealTicket (`src/appealSlaTrackerSchedulerCoreEngineScheduler.service.ts`)
2. `moderation.appeal_sla_tracker_scheduler_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ModerationAppealTicket (`src/appealSlaTrackerSchedulerCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/appeal-sla-tracker-scheduler-core-engine.test.ts`

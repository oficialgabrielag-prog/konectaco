# Controlador de Prazo de Recursos de Moderação — Ciclo de Estados (Núcleo Base) (`moderation.appeal_sla_tracker_lifecycle_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `state_machine`
- **Versão:** 1.0.0 | **Prioridade:** 94

Transições auditáveis de estado sem regressões inválidas para controlador de prazo de recursos de moderação no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.appeal_sla_tracker_lifecycle_core_engine.core_engine` — Máquina de Estados de ModerationAppealTicket (`src/appealSlaTrackerLifecycleCoreEngineStateMachine.service.ts`)
2. `moderation.appeal_sla_tracker_lifecycle_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ModerationAppealTicket (`src/appealSlaTrackerLifecycleCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/appeal-sla-tracker-lifecycle-core-engine.test.ts`

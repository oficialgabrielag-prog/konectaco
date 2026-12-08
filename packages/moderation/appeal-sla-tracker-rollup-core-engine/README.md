# Controlador de Prazo de Recursos de Moderação — Agregação de Métricas (Núcleo Base) (`moderation.appeal_sla_tracker_rollup_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `analytics_rollup`
- **Versão:** 1.0.0 | **Prioridade:** 94

Consolidação matemática de contadores reais para controlador de prazo de recursos de moderação no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.appeal_sla_tracker_rollup_core_engine.core_engine` — Agregador de Métricas de ModerationAppealTicket (`src/appealSlaTrackerRollupCoreEngineRollup.service.ts`)
2. `moderation.appeal_sla_tracker_rollup_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ModerationAppealTicket (`src/appealSlaTrackerRollupCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/appeal-sla-tracker-rollup-core-engine.test.ts`

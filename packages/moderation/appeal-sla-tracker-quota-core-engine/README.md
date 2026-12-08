# Controlador de Prazo de Recursos de Moderação — Quotas e Anti-Abuso (Núcleo Base) (`moderation.appeal_sla_tracker_quota_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `quota_buffer`
- **Versão:** 1.0.0 | **Prioridade:** 94

Controlo de capacidade e janela anti-rajada para controlador de prazo de recursos de moderação no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.appeal_sla_tracker_quota_core_engine.core_engine` — Controlador de Quotas de ModerationAppealTicket (`src/appealSlaTrackerQuotaCoreEngineQuota.service.ts`)
2. `moderation.appeal_sla_tracker_quota_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ModerationAppealTicket (`src/appealSlaTrackerQuotaCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/appeal-sla-tracker-quota-core-engine.test.ts`

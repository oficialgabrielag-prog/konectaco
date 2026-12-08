# Deduplicador de Denúncias por Alvo — Políticas de Acesso (Núcleo Base) (`moderation.report_dedup_queue_policy_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `policy_matrix`
- **Versão:** 1.0.0 | **Prioridade:** 94

Matriz de permissões e privacidade verificável para deduplicador de denúncias por alvo no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.report_dedup_queue_policy_core_engine.core_engine` — Matriz de Políticas de ModerationReportKey (`src/reportDedupQueuePolicyCoreEnginePolicy.service.ts`)
2. `moderation.report_dedup_queue_policy_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ModerationReportKey (`src/reportDedupQueuePolicyCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/report-dedup-queue-policy-core-engine.test.ts`

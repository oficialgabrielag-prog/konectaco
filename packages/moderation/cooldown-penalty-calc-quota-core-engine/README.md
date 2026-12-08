# Calculadora de Suspensão Progressiva — Quotas e Anti-Abuso (Núcleo Base) (`moderation.cooldown_penalty_calc_quota_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `quota_buffer`
- **Versão:** 1.0.0 | **Prioridade:** 94

Controlo de capacidade e janela anti-rajada para calculadora de suspensão progressiva no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.cooldown_penalty_calc_quota_core_engine.core_engine` — Controlador de Quotas de StrikePenaltyInput (`src/cooldownPenaltyCalcQuotaCoreEngineQuota.service.ts`)
2. `moderation.cooldown_penalty_calc_quota_core_engine.batch_audit` — Auditoria e Consolidação em Lote de StrikePenaltyInput (`src/cooldownPenaltyCalcQuotaCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/cooldown-penalty-calc-quota-core-engine.test.ts`

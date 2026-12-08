# Calculadora de Suspensão Progressiva — Políticas de Acesso (Núcleo Base) (`moderation.cooldown_penalty_calc_policy_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `policy_matrix`
- **Versão:** 1.0.0 | **Prioridade:** 94

Matriz de permissões e privacidade verificável para calculadora de suspensão progressiva no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.cooldown_penalty_calc_policy_core_engine.core_engine` — Matriz de Políticas de StrikePenaltyInput (`src/cooldownPenaltyCalcPolicyCoreEnginePolicy.service.ts`)
2. `moderation.cooldown_penalty_calc_policy_core_engine.batch_audit` — Auditoria e Consolidação em Lote de StrikePenaltyInput (`src/cooldownPenaltyCalcPolicyCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/cooldown-penalty-calc-policy-core-engine.test.ts`

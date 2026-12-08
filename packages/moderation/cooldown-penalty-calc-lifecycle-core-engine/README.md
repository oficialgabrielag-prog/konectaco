# Calculadora de Suspensão Progressiva — Ciclo de Estados (Núcleo Base) (`moderation.cooldown_penalty_calc_lifecycle_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `state_machine`
- **Versão:** 1.0.0 | **Prioridade:** 94

Transições auditáveis de estado sem regressões inválidas para calculadora de suspensão progressiva no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.cooldown_penalty_calc_lifecycle_core_engine.core_engine` — Máquina de Estados de StrikePenaltyInput (`src/cooldownPenaltyCalcLifecycleCoreEngineStateMachine.service.ts`)
2. `moderation.cooldown_penalty_calc_lifecycle_core_engine.batch_audit` — Auditoria e Consolidação em Lote de StrikePenaltyInput (`src/cooldownPenaltyCalcLifecycleCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/cooldown-penalty-calc-lifecycle-core-engine.test.ts`

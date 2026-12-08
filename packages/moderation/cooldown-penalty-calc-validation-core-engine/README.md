# Calculadora de Suspensão Progressiva — Validação Estrita (Núcleo Base) (`moderation.cooldown_penalty_calc_validation_core_engine`)

- **Domínio:** Moderação (`moderation` → Supabase `ai`)
- **Padrão Arquitetural:** `validator`
- **Versão:** 1.0.0 | **Prioridade:** 94

Validação estrutural e rejeição segura de entradas inválidas para calculadora de suspensão progressiva no domínio moderation.

## Funcionalidades Implementadas e Testadas
1. `moderation.cooldown_penalty_calc_validation_core_engine.core_engine` — Validação Estrita de StrikePenaltyInput (`src/cooldownPenaltyCalcValidationCoreEngineValidator.service.ts`)
2. `moderation.cooldown_penalty_calc_validation_core_engine.batch_audit` — Auditoria e Consolidação em Lote de StrikePenaltyInput (`src/cooldownPenaltyCalcValidationCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/cooldown-penalty-calc-validation-core-engine.test.ts`

# Portão de Privacidade de Mensagens Diretas — Ciclo de Estados (Núcleo Base) (`messages.dm_privacy_gate_lifecycle_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `state_machine`
- **Versão:** 1.0.0 | **Prioridade:** 95

Transições auditáveis de estado sem regressões inválidas para portão de privacidade de mensagens diretas no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.dm_privacy_gate_lifecycle_core_engine.core_engine` — Máquina de Estados de DmEligibilityCheck (`src/dmPrivacyGateLifecycleCoreEngineStateMachine.service.ts`)
2. `messages.dm_privacy_gate_lifecycle_core_engine.batch_audit` — Auditoria e Consolidação em Lote de DmEligibilityCheck (`src/dmPrivacyGateLifecycleCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/dm-privacy-gate-lifecycle-core-engine.test.ts`

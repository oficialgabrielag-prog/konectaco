# Portão de Privacidade de Mensagens Diretas — Agregação de Métricas (Núcleo Base) (`messages.dm_privacy_gate_rollup_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `analytics_rollup`
- **Versão:** 1.0.0 | **Prioridade:** 95

Consolidação matemática de contadores reais para portão de privacidade de mensagens diretas no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.dm_privacy_gate_rollup_core_engine.core_engine` — Agregador de Métricas de DmEligibilityCheck (`src/dmPrivacyGateRollupCoreEngineRollup.service.ts`)
2. `messages.dm_privacy_gate_rollup_core_engine.batch_audit` — Auditoria e Consolidação em Lote de DmEligibilityCheck (`src/dmPrivacyGateRollupCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/dm-privacy-gate-rollup-core-engine.test.ts`

# Portão de Privacidade de Mensagens Diretas — Fila e Agendamento (Núcleo Base) (`messages.dm_privacy_gate_scheduler_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `scheduler_queue`
- **Versão:** 1.0.0 | **Prioridade:** 95

Agendamento priorizado e controlo de tentativas para portão de privacidade de mensagens diretas no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.dm_privacy_gate_scheduler_core_engine.core_engine` — Fila Prioritária de DmEligibilityCheck (`src/dmPrivacyGateSchedulerCoreEngineScheduler.service.ts`)
2. `messages.dm_privacy_gate_scheduler_core_engine.batch_audit` — Auditoria e Consolidação em Lote de DmEligibilityCheck (`src/dmPrivacyGateSchedulerCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/dm-privacy-gate-scheduler-core-engine.test.ts`

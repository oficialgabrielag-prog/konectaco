# Contador de Mensagens Não Lidas — Ciclo de Estados (Núcleo Base) (`messages.thread_unread_counter_lifecycle_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `state_machine`
- **Versão:** 1.0.0 | **Prioridade:** 95

Transições auditáveis de estado sem regressões inválidas para contador de mensagens não lidas no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.thread_unread_counter_lifecycle_core_engine.core_engine` — Máquina de Estados de ConversationUnreadState (`src/threadUnreadCounterLifecycleCoreEngineStateMachine.service.ts`)
2. `messages.thread_unread_counter_lifecycle_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ConversationUnreadState (`src/threadUnreadCounterLifecycleCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/thread-unread-counter-lifecycle-core-engine.test.ts`

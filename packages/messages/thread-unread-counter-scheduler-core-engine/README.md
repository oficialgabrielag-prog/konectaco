# Contador de Mensagens Não Lidas — Fila e Agendamento (Núcleo Base) (`messages.thread_unread_counter_scheduler_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `scheduler_queue`
- **Versão:** 1.0.0 | **Prioridade:** 95

Agendamento priorizado e controlo de tentativas para contador de mensagens não lidas no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.thread_unread_counter_scheduler_core_engine.core_engine` — Fila Prioritária de ConversationUnreadState (`src/threadUnreadCounterSchedulerCoreEngineScheduler.service.ts`)
2. `messages.thread_unread_counter_scheduler_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ConversationUnreadState (`src/threadUnreadCounterSchedulerCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/thread-unread-counter-scheduler-core-engine.test.ts`

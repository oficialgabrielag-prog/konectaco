# Janela de Estado A Escrever — Fila e Agendamento (Núcleo Base) (`messages.typing_presence_window_scheduler_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `scheduler_queue`
- **Versão:** 1.0.0 | **Prioridade:** 95

Agendamento priorizado e controlo de tentativas para janela de estado a escrever no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.typing_presence_window_scheduler_core_engine.core_engine` — Fila Prioritária de TypingPresenceEntry (`src/typingPresenceWindowSchedulerCoreEngineScheduler.service.ts`)
2. `messages.typing_presence_window_scheduler_core_engine.batch_audit` — Auditoria e Consolidação em Lote de TypingPresenceEntry (`src/typingPresenceWindowSchedulerCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/typing-presence-window-scheduler-core-engine.test.ts`

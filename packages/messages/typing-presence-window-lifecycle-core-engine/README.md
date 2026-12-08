# Janela de Estado A Escrever — Ciclo de Estados (Núcleo Base) (`messages.typing_presence_window_lifecycle_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `state_machine`
- **Versão:** 1.0.0 | **Prioridade:** 95

Transições auditáveis de estado sem regressões inválidas para janela de estado a escrever no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.typing_presence_window_lifecycle_core_engine.core_engine` — Máquina de Estados de TypingPresenceEntry (`src/typingPresenceWindowLifecycleCoreEngineStateMachine.service.ts`)
2. `messages.typing_presence_window_lifecycle_core_engine.batch_audit` — Auditoria e Consolidação em Lote de TypingPresenceEntry (`src/typingPresenceWindowLifecycleCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/typing-presence-window-lifecycle-core-engine.test.ts`

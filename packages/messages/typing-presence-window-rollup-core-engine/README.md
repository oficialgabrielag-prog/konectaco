# Janela de Estado A Escrever — Agregação de Métricas (Núcleo Base) (`messages.typing_presence_window_rollup_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `analytics_rollup`
- **Versão:** 1.0.0 | **Prioridade:** 95

Consolidação matemática de contadores reais para janela de estado a escrever no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.typing_presence_window_rollup_core_engine.core_engine` — Agregador de Métricas de TypingPresenceEntry (`src/typingPresenceWindowRollupCoreEngineRollup.service.ts`)
2. `messages.typing_presence_window_rollup_core_engine.batch_audit` — Auditoria e Consolidação em Lote de TypingPresenceEntry (`src/typingPresenceWindowRollupCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/typing-presence-window-rollup-core-engine.test.ts`

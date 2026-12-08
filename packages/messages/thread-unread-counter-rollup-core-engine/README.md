# Contador de Mensagens Não Lidas — Agregação de Métricas (Núcleo Base) (`messages.thread_unread_counter_rollup_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `analytics_rollup`
- **Versão:** 1.0.0 | **Prioridade:** 95

Consolidação matemática de contadores reais para contador de mensagens não lidas no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.thread_unread_counter_rollup_core_engine.core_engine` — Agregador de Métricas de ConversationUnreadState (`src/threadUnreadCounterRollupCoreEngineRollup.service.ts`)
2. `messages.thread_unread_counter_rollup_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ConversationUnreadState (`src/threadUnreadCounterRollupCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/thread-unread-counter-rollup-core-engine.test.ts`

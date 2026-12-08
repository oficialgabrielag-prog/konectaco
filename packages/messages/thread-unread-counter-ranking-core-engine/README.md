# Contador de Mensagens Não Lidas — Pontuação e Prioridade (Núcleo Base) (`messages.thread_unread_counter_ranking_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `scorer`
- **Versão:** 1.0.0 | **Prioridade:** 95

Pontuação determinística baseada em sinais reais para contador de mensagens não lidas no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.thread_unread_counter_ranking_core_engine.core_engine` — Motor de Pontuação de ConversationUnreadState (`src/threadUnreadCounterRankingCoreEngineScorer.service.ts`)
2. `messages.thread_unread_counter_ranking_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ConversationUnreadState (`src/threadUnreadCounterRankingCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/thread-unread-counter-ranking-core-engine.test.ts`

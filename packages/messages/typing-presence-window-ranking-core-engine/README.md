# Janela de Estado A Escrever — Pontuação e Prioridade (Núcleo Base) (`messages.typing_presence_window_ranking_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `scorer`
- **Versão:** 1.0.0 | **Prioridade:** 95

Pontuação determinística baseada em sinais reais para janela de estado a escrever no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.typing_presence_window_ranking_core_engine.core_engine` — Motor de Pontuação de TypingPresenceEntry (`src/typingPresenceWindowRankingCoreEngineScorer.service.ts`)
2. `messages.typing_presence_window_ranking_core_engine.batch_audit` — Auditoria e Consolidação em Lote de TypingPresenceEntry (`src/typingPresenceWindowRankingCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/typing-presence-window-ranking-core-engine.test.ts`

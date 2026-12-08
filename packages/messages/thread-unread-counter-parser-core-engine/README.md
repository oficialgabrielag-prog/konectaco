# Contador de Mensagens Não Lidas — Normalização e Análise (Núcleo Base) (`messages.thread_unread_counter_parser_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `parser`
- **Versão:** 1.0.0 | **Prioridade:** 95

Normalização determinística de formato e protocolo para contador de mensagens não lidas no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.thread_unread_counter_parser_core_engine.core_engine` — Normalizador e Analisador de ConversationUnreadState (`src/threadUnreadCounterParserCoreEngineParser.service.ts`)
2. `messages.thread_unread_counter_parser_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ConversationUnreadState (`src/threadUnreadCounterParserCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/thread-unread-counter-parser-core-engine.test.ts`

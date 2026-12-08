# Janela de Estado A Escrever — Normalização e Análise (Núcleo Base) (`messages.typing_presence_window_parser_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `parser`
- **Versão:** 1.0.0 | **Prioridade:** 95

Normalização determinística de formato e protocolo para janela de estado a escrever no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.typing_presence_window_parser_core_engine.core_engine` — Normalizador e Analisador de TypingPresenceEntry (`src/typingPresenceWindowParserCoreEngineParser.service.ts`)
2. `messages.typing_presence_window_parser_core_engine.batch_audit` — Auditoria e Consolidação em Lote de TypingPresenceEntry (`src/typingPresenceWindowParserCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/typing-presence-window-parser-core-engine.test.ts`

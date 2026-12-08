# Guardião de Anexos de Conversa — Normalização e Análise (Núcleo Base) (`messages.attachment_sanitizer_parser_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `parser`
- **Versão:** 1.0.0 | **Prioridade:** 95

Normalização determinística de formato e protocolo para guardião de anexos de conversa no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.attachment_sanitizer_parser_core_engine.core_engine` — Normalizador e Analisador de ChatAttachmentMeta (`src/attachmentSanitizerParserCoreEngineParser.service.ts`)
2. `messages.attachment_sanitizer_parser_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ChatAttachmentMeta (`src/attachmentSanitizerParserCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/attachment-sanitizer-parser-core-engine.test.ts`

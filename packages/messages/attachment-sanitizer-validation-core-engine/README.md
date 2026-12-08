# Guardião de Anexos de Conversa — Validação Estrita (Núcleo Base) (`messages.attachment_sanitizer_validation_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `validator`
- **Versão:** 1.0.0 | **Prioridade:** 95

Validação estrutural e rejeição segura de entradas inválidas para guardião de anexos de conversa no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.attachment_sanitizer_validation_core_engine.core_engine` — Validação Estrita de ChatAttachmentMeta (`src/attachmentSanitizerValidationCoreEngineValidator.service.ts`)
2. `messages.attachment_sanitizer_validation_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ChatAttachmentMeta (`src/attachmentSanitizerValidationCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/attachment-sanitizer-validation-core-engine.test.ts`

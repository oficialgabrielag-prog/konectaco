# Guardião de Anexos de Conversa — Agregação de Métricas (Núcleo Base) (`messages.attachment_sanitizer_rollup_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `analytics_rollup`
- **Versão:** 1.0.0 | **Prioridade:** 95

Consolidação matemática de contadores reais para guardião de anexos de conversa no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.attachment_sanitizer_rollup_core_engine.core_engine` — Agregador de Métricas de ChatAttachmentMeta (`src/attachmentSanitizerRollupCoreEngineRollup.service.ts`)
2. `messages.attachment_sanitizer_rollup_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ChatAttachmentMeta (`src/attachmentSanitizerRollupCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/attachment-sanitizer-rollup-core-engine.test.ts`

# Guardião de Anexos de Conversa — Quotas e Anti-Abuso (Núcleo Base) (`messages.attachment_sanitizer_quota_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `quota_buffer`
- **Versão:** 1.0.0 | **Prioridade:** 95

Controlo de capacidade e janela anti-rajada para guardião de anexos de conversa no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.attachment_sanitizer_quota_core_engine.core_engine` — Controlador de Quotas de ChatAttachmentMeta (`src/attachmentSanitizerQuotaCoreEngineQuota.service.ts`)
2. `messages.attachment_sanitizer_quota_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ChatAttachmentMeta (`src/attachmentSanitizerQuotaCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/attachment-sanitizer-quota-core-engine.test.ts`

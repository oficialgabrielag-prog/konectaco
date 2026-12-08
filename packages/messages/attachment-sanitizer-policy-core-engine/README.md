# Guardião de Anexos de Conversa — Políticas de Acesso (Núcleo Base) (`messages.attachment_sanitizer_policy_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `policy_matrix`
- **Versão:** 1.0.0 | **Prioridade:** 95

Matriz de permissões e privacidade verificável para guardião de anexos de conversa no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.attachment_sanitizer_policy_core_engine.core_engine` — Matriz de Políticas de ChatAttachmentMeta (`src/attachmentSanitizerPolicyCoreEnginePolicy.service.ts`)
2. `messages.attachment_sanitizer_policy_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ChatAttachmentMeta (`src/attachmentSanitizerPolicyCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/attachment-sanitizer-policy-core-engine.test.ts`

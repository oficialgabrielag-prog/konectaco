# Guardião de Anexos de Conversa — Ciclo de Estados (Núcleo Base) (`messages.attachment_sanitizer_lifecycle_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `state_machine`
- **Versão:** 1.0.0 | **Prioridade:** 95

Transições auditáveis de estado sem regressões inválidas para guardião de anexos de conversa no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.attachment_sanitizer_lifecycle_core_engine.core_engine` — Máquina de Estados de ChatAttachmentMeta (`src/attachmentSanitizerLifecycleCoreEngineStateMachine.service.ts`)
2. `messages.attachment_sanitizer_lifecycle_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ChatAttachmentMeta (`src/attachmentSanitizerLifecycleCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/attachment-sanitizer-lifecycle-core-engine.test.ts`

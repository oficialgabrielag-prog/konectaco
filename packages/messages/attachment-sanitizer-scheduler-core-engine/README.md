# Guardião de Anexos de Conversa — Fila e Agendamento (Núcleo Base) (`messages.attachment_sanitizer_scheduler_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `scheduler_queue`
- **Versão:** 1.0.0 | **Prioridade:** 95

Agendamento priorizado e controlo de tentativas para guardião de anexos de conversa no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.attachment_sanitizer_scheduler_core_engine.core_engine` — Fila Prioritária de ChatAttachmentMeta (`src/attachmentSanitizerSchedulerCoreEngineScheduler.service.ts`)
2. `messages.attachment_sanitizer_scheduler_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ChatAttachmentMeta (`src/attachmentSanitizerSchedulerCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/attachment-sanitizer-scheduler-core-engine.test.ts`

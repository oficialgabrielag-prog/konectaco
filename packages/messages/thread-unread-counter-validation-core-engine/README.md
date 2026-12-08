# Contador de Mensagens Não Lidas — Validação Estrita (Núcleo Base) (`messages.thread_unread_counter_validation_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `validator`
- **Versão:** 1.0.0 | **Prioridade:** 95

Validação estrutural e rejeição segura de entradas inválidas para contador de mensagens não lidas no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.thread_unread_counter_validation_core_engine.core_engine` — Validação Estrita de ConversationUnreadState (`src/threadUnreadCounterValidationCoreEngineValidator.service.ts`)
2. `messages.thread_unread_counter_validation_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ConversationUnreadState (`src/threadUnreadCounterValidationCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/thread-unread-counter-validation-core-engine.test.ts`

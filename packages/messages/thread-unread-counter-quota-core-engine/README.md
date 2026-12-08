# Contador de Mensagens Não Lidas — Quotas e Anti-Abuso (Núcleo Base) (`messages.thread_unread_counter_quota_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `quota_buffer`
- **Versão:** 1.0.0 | **Prioridade:** 95

Controlo de capacidade e janela anti-rajada para contador de mensagens não lidas no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.thread_unread_counter_quota_core_engine.core_engine` — Controlador de Quotas de ConversationUnreadState (`src/threadUnreadCounterQuotaCoreEngineQuota.service.ts`)
2. `messages.thread_unread_counter_quota_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ConversationUnreadState (`src/threadUnreadCounterQuotaCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/thread-unread-counter-quota-core-engine.test.ts`

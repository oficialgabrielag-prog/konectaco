# Contador de Mensagens Não Lidas — Políticas de Acesso (Núcleo Base) (`messages.thread_unread_counter_policy_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `policy_matrix`
- **Versão:** 1.0.0 | **Prioridade:** 95

Matriz de permissões e privacidade verificável para contador de mensagens não lidas no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.thread_unread_counter_policy_core_engine.core_engine` — Matriz de Políticas de ConversationUnreadState (`src/threadUnreadCounterPolicyCoreEnginePolicy.service.ts`)
2. `messages.thread_unread_counter_policy_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ConversationUnreadState (`src/threadUnreadCounterPolicyCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/thread-unread-counter-policy-core-engine.test.ts`

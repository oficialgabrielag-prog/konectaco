# Janela de Estado A Escrever — Quotas e Anti-Abuso (Núcleo Base) (`messages.typing_presence_window_quota_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `quota_buffer`
- **Versão:** 1.0.0 | **Prioridade:** 95

Controlo de capacidade e janela anti-rajada para janela de estado a escrever no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.typing_presence_window_quota_core_engine.core_engine` — Controlador de Quotas de TypingPresenceEntry (`src/typingPresenceWindowQuotaCoreEngineQuota.service.ts`)
2. `messages.typing_presence_window_quota_core_engine.batch_audit` — Auditoria e Consolidação em Lote de TypingPresenceEntry (`src/typingPresenceWindowQuotaCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/typing-presence-window-quota-core-engine.test.ts`

# Janela de Estado A Escrever — Políticas de Acesso (Núcleo Base) (`messages.typing_presence_window_policy_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `policy_matrix`
- **Versão:** 1.0.0 | **Prioridade:** 95

Matriz de permissões e privacidade verificável para janela de estado a escrever no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.typing_presence_window_policy_core_engine.core_engine` — Matriz de Políticas de TypingPresenceEntry (`src/typingPresenceWindowPolicyCoreEnginePolicy.service.ts`)
2. `messages.typing_presence_window_policy_core_engine.batch_audit` — Auditoria e Consolidação em Lote de TypingPresenceEntry (`src/typingPresenceWindowPolicyCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/typing-presence-window-policy-core-engine.test.ts`

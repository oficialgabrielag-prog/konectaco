# Máquina de Estados Editorial de Publicações (`posts.post_editorial_lifecycle`)

- **Domínio:** Publicações (`posts` → Supabase `social`)
- **Padrão Arquitetural:** `state_machine`
- **Versão:** 1.0.0 | **Prioridade:** 95

Gere transições seguras entre rascunho, agendamento, publicação ativa, revisão e arquivo.

## Funcionalidades Implementadas e Testadas
1. `posts.post_editorial_lifecycle.core_engine` — Máquina de Estados de PostLifecycleRecord (`src/postEditorialLifecycleStateMachine.service.ts`)
2. `posts.post_editorial_lifecycle.batch_audit` — Auditoria e Consolidação em Lote de PostLifecycleRecord (`src/postEditorialLifecycleBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/post-editorial-lifecycle.test.ts`

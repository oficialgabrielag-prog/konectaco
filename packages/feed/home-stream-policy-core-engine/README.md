# Stream Principal — Políticas de Acesso (Núcleo Base) (`feed.home_stream_policy_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `policy_matrix`
- **Versão:** 1.0.0 | **Prioridade:** 98

Matriz de permissões e privacidade verificável para stream principal no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.home_stream_policy_core_engine.core_engine` — Matriz de Políticas de HomeFeedEntry (`src/homeStreamPolicyCoreEnginePolicy.service.ts`)
2. `feed.home_stream_policy_core_engine.batch_audit` — Auditoria e Consolidação em Lote de HomeFeedEntry (`src/homeStreamPolicyCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/home-stream-policy-core-engine.test.ts`

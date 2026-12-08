# Filtro de Palavras e Perfis Silenciados — Políticas de Acesso (Núcleo Base) (`feed.mute_filter_policy_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `policy_matrix`
- **Versão:** 1.0.0 | **Prioridade:** 98

Matriz de permissões e privacidade verificável para filtro de palavras e perfis silenciados no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.mute_filter_policy_core_engine.core_engine` — Matriz de Políticas de FeedMuteRule (`src/muteFilterPolicyCoreEnginePolicy.service.ts`)
2. `feed.mute_filter_policy_core_engine.batch_audit` — Auditoria e Consolidação em Lote de FeedMuteRule (`src/muteFilterPolicyCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/mute-filter-policy-core-engine.test.ts`

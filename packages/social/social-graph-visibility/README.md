# Matriz de Privacidade e Visibilidade Social (`social.social_graph_visibility`)

- **Domínio:** Social (`social` → Supabase `social`)
- **Padrão Arquitetural:** `policy_matrix`
- **Versão:** 1.0.0 | **Prioridade:** 95

Determina se um utilizador pode visualizar, comentar ou partilhar com base em bloqueios, seguidores e visibilidade.

## Funcionalidades Implementadas e Testadas
1. `social.social_graph_visibility.core_engine` — Matriz de Políticas de SocialAccessContext (`src/socialGraphVisibilityPolicy.service.ts`)
2. `social.social_graph_visibility.batch_audit` — Auditoria e Consolidação em Lote de SocialAccessContext (`src/socialGraphVisibilityBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/social-graph-visibility.test.ts`

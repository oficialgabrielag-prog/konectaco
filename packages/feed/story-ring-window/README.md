# Janela Temporal de Estados e Destaques (`feed.story_ring_window`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `quota_buffer`
- **Versão:** 1.0.0 | **Prioridade:** 94

Controla expiração de 24 horas, ordem de visualização não lida e deduplicação de estados ativos.

## Funcionalidades Implementadas e Testadas
1. `feed.story_ring_window.core_engine` — Controlador de Quotas de StoryWindowEntry (`src/storyRingWindowQuota.service.ts`)
2. `feed.story_ring_window.batch_audit` — Auditoria e Consolidação em Lote de StoryWindowEntry (`src/storyRingWindowBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/story-ring-window.test.ts`

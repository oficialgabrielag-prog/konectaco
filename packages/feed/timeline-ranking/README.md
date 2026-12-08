# Motor de Ordenação Cronológica e Afinidade (`feed.timeline_ranking`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `scorer`
- **Versão:** 1.0.0 | **Prioridade:** 98

Calcula relevância de publicações no feed respeitando recência, afinidade de comunidade e diversidade de autores.

## Funcionalidades Implementadas e Testadas
1. `feed.timeline_ranking.core_engine` — Motor de Pontuação de TimelinePostCandidate (`src/timelineRankingScorer.service.ts`)
2. `feed.timeline_ranking.batch_audit` — Auditoria e Consolidação em Lote de TimelinePostCandidate (`src/timelineRankingBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/timeline-ranking.test.ts`

# Pontuador Ponderado de Júri de Desafios (`challenges.challenge_jury_scorer`)

- **Domínio:** Desafios (`challenges` → Supabase `social`)
- **Padrão Arquitetural:** `scorer`
- **Versão:** 1.0.0 | **Prioridade:** 83

Agrega critérios de inovação, viabilidade e impacto social em Angola para classificação justa de ideias.

## Funcionalidades Implementadas e Testadas
1. `challenges.challenge_jury_scorer.core_engine` — Motor de Pontuação de ChallengeEvaluation (`src/challengeJuryScorerScorer.service.ts`)
2. `challenges.challenge_jury_scorer.batch_audit` — Auditoria e Consolidação em Lote de ChallengeEvaluation (`src/challengeJuryScorerBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/challenge-jury-scorer.test.ts`

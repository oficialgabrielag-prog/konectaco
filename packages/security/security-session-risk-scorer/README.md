# Avaliador Determinístico de Risco de Sessão (`security.security_session_risk_scorer`)

- **Domínio:** Segurança (`security` → Supabase `security`)
- **Padrão Arquitetural:** `scorer`
- **Versão:** 1.0.0 | **Prioridade:** 94

Pontua anomalias de tentativa repetida, alteração súbita de dispositivo e bloqueios preventivos.

## Funcionalidades Implementadas e Testadas
1. `security.security_session_risk_scorer.core_engine` — Motor de Pontuação de SessionRiskSignal (`src/securitySessionRiskScorerScorer.service.ts`)
2. `security.security_session_risk_scorer.batch_audit` — Auditoria e Consolidação em Lote de SessionRiskSignal (`src/securitySessionRiskScorerBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/security-session-risk-scorer.test.ts`

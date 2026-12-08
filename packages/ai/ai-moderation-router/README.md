# Roteador de Confiança para Moderação Assistida por IA (`ai.ai_moderation_router`)

- **Domínio:** Inteligência Artificial (`ai` → Supabase `ai`)
- **Padrão Arquitetural:** `policy_matrix`
- **Versão:** 1.0.0 | **Prioridade:** 90

Classifica respostas de modelos Gemini em aprovação automática, revisão humana ou bloqueio preventivo.

## Funcionalidades Implementadas e Testadas
1. `ai.ai_moderation_router.core_engine` — Matriz de Políticas de AiModerationDecision (`src/aiModerationRouterPolicy.service.ts`)
2. `ai.ai_moderation_router.batch_audit` — Auditoria e Consolidação em Lote de AiModerationDecision (`src/aiModerationRouterBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/ai-moderation-router.test.ts`

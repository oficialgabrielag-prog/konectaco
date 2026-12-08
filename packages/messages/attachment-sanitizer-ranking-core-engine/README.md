# Guardião de Anexos de Conversa — Pontuação e Prioridade (Núcleo Base) (`messages.attachment_sanitizer_ranking_core_engine`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `scorer`
- **Versão:** 1.0.0 | **Prioridade:** 95

Pontuação determinística baseada em sinais reais para guardião de anexos de conversa no domínio messages.

## Funcionalidades Implementadas e Testadas
1. `messages.attachment_sanitizer_ranking_core_engine.core_engine` — Motor de Pontuação de ChatAttachmentMeta (`src/attachmentSanitizerRankingCoreEngineScorer.service.ts`)
2. `messages.attachment_sanitizer_ranking_core_engine.batch_audit` — Auditoria e Consolidação em Lote de ChatAttachmentMeta (`src/attachmentSanitizerRankingCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/attachment-sanitizer-ranking-core-engine.test.ts`

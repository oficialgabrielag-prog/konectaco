# Tendências Locais Angola — Validação Estrita (Núcleo Base) (`feed.trending_angola_validation_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `validator`
- **Versão:** 1.0.0 | **Prioridade:** 98

Validação estrutural e rejeição segura de entradas inválidas para tendências locais angola no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.trending_angola_validation_core_engine.core_engine` — Validação Estrita de TrendingTopicWindow (`src/trendingAngolaValidationCoreEngineValidator.service.ts`)
2. `feed.trending_angola_validation_core_engine.batch_audit` — Auditoria e Consolidação em Lote de TrendingTopicWindow (`src/trendingAngolaValidationCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/trending-angola-validation-core-engine.test.ts`

# Filtro de Palavras e Perfis Silenciados — Validação Estrita (Núcleo Base) (`feed.mute_filter_validation_core_engine`)

- **Domínio:** Feed (`feed` → Supabase `social`)
- **Padrão Arquitetural:** `validator`
- **Versão:** 1.0.0 | **Prioridade:** 98

Validação estrutural e rejeição segura de entradas inválidas para filtro de palavras e perfis silenciados no domínio feed.

## Funcionalidades Implementadas e Testadas
1. `feed.mute_filter_validation_core_engine.core_engine` — Validação Estrita de FeedMuteRule (`src/muteFilterValidationCoreEngineValidator.service.ts`)
2. `feed.mute_filter_validation_core_engine.batch_audit` — Auditoria e Consolidação em Lote de FeedMuteRule (`src/muteFilterValidationCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/mute-filter-validation-core-engine.test.ts`

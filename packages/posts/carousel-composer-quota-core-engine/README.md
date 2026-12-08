# Compositor de Carrossel Multimédia — Quotas e Anti-Abuso (Núcleo Base) (`posts.carousel_composer_quota_core_engine`)

- **Domínio:** Publicações (`posts` → Supabase `social`)
- **Padrão Arquitetural:** `quota_buffer`
- **Versão:** 1.0.0 | **Prioridade:** 97

Controlo de capacidade e janela anti-rajada para compositor de carrossel multimédia no domínio posts.

## Funcionalidades Implementadas e Testadas
1. `posts.carousel_composer_quota_core_engine.core_engine` — Controlador de Quotas de PostCarouselSlide (`src/carouselComposerQuotaCoreEngineQuota.service.ts`)
2. `posts.carousel_composer_quota_core_engine.batch_audit` — Auditoria e Consolidação em Lote de PostCarouselSlide (`src/carouselComposerQuotaCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/carousel-composer-quota-core-engine.test.ts`

# Compositor de Carrossel Multimédia — Ciclo de Estados (Núcleo Base) (`posts.carousel_composer_lifecycle_core_engine`)

- **Domínio:** Publicações (`posts` → Supabase `social`)
- **Padrão Arquitetural:** `state_machine`
- **Versão:** 1.0.0 | **Prioridade:** 97

Transições auditáveis de estado sem regressões inválidas para compositor de carrossel multimédia no domínio posts.

## Funcionalidades Implementadas e Testadas
1. `posts.carousel_composer_lifecycle_core_engine.core_engine` — Máquina de Estados de PostCarouselSlide (`src/carouselComposerLifecycleCoreEngineStateMachine.service.ts`)
2. `posts.carousel_composer_lifecycle_core_engine.batch_audit` — Auditoria e Consolidação em Lote de PostCarouselSlide (`src/carouselComposerLifecycleCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/carousel-composer-lifecycle-core-engine.test.ts`

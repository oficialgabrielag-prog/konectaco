# Compositor de Carrossel Multimédia — Políticas de Acesso (Núcleo Base) (`posts.carousel_composer_policy_core_engine`)

- **Domínio:** Publicações (`posts` → Supabase `social`)
- **Padrão Arquitetural:** `policy_matrix`
- **Versão:** 1.0.0 | **Prioridade:** 97

Matriz de permissões e privacidade verificável para compositor de carrossel multimédia no domínio posts.

## Funcionalidades Implementadas e Testadas
1. `posts.carousel_composer_policy_core_engine.core_engine` — Matriz de Políticas de PostCarouselSlide (`src/carouselComposerPolicyCoreEnginePolicy.service.ts`)
2. `posts.carousel_composer_policy_core_engine.batch_audit` — Auditoria e Consolidação em Lote de PostCarouselSlide (`src/carouselComposerPolicyCoreEngineBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/carousel-composer-policy-core-engine.test.ts`

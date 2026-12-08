# Índice Determinístico de Interação Comunitária (`analytics.engagement_score`)

- **Domínio:** Analytics (`analytics` → Supabase `infrastructure`)
- **Versão:** 1.0.0
- **Estado:** active

Cálculo transparente de pontuação de interação a partir de métricas reais de publicações, comentários e partilhas.

## Funcionalidades
### `analytics.community_health_index` — Cálculo de Índice de Interação Real
Calcula taxa de interação normalizada a partir de contagens verificadas sem usar dados fictícios.
- **Implementação:** `src/engagementScore.service.ts`
- **Testes:** `tests/engagementScore.test.ts`
- **Critérios de aceitação:**
  - Rejeitar contagens negativas ou não finitas
  - Calcular pontuação ponderada determinística para ranking e relatórios reais

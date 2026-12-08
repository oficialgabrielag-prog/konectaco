# Perfil de Preferências de Acessibilidade (`accessibility.a11y_preferences`)

- **Domínio:** Acessibilidade (`accessibility` → Supabase `core`)
- **Versão:** 1.0.0
- **Estado:** active

Normalização segura e geração de estilos de leitura e navegação acessível para a KONECTA.

## Funcionalidades
### `accessibility.reading_profile` — Normalização de Preferências de Leitura e Contraste
Limita escala tipográfica, espaçamento de linha, alto contraste e redução de movimento em intervalos seguros.
- **Implementação:** `src/a11yProfile.service.ts`
- **Testes:** `tests/a11yProfile.test.ts`
- **Critérios de aceitação:**
  - Limitar escala de fonte entre 0.85 e 1.60
  - Garantir valores padrão seguros para entradas parciais ou inválidas
  - Emitir atributos semânticos para leitor online e interface principal

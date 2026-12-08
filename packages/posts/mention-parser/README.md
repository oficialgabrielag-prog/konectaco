# Extrator de Menções e Hashtags (`posts.mention_parser`)

- **Domínio:** Publicações (`posts` → Supabase `social`)
- **Versão:** 1.0.0
- **Estado:** active

Analisador determinístico de @menções e #hashtags em publicações e comentários.

## Funcionalidades
### `posts.mention_and_hashtag_extractor` — Extração Única de @Menções e #Hashtags
Identifica utilizadores mencionados e tópicos em texto normalizando em minúsculas sem duplicados.
- **Implementação:** `src/mentionParser.service.ts`
- **Testes:** `tests/mentionParser.test.ts`
- **Critérios de aceitação:**
  - Extrair menções únicas ignorando pontuação adjacente
  - Extrair hashtags válidas e limitar a 20 por publicação

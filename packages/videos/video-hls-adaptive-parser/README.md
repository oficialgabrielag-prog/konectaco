# Analisador de Perfis Adaptativos de Vídeo (`videos.video_hls_adaptive_parser`)

- **Domínio:** Vídeos (`videos` → Supabase `reels`)
- **Padrão Arquitetural:** `parser`
- **Versão:** 1.0.0 | **Prioridade:** 92

Seleciona variante de resolução Cloudinary adequada à largura de banda móvel angolana.

## Funcionalidades Implementadas e Testadas
1. `videos.video_hls_adaptive_parser.core_engine` — Normalizador e Analisador de AdaptiveVideoVariant (`src/videoHlsAdaptiveParserParser.service.ts`)
2. `videos.video_hls_adaptive_parser.batch_audit` — Auditoria e Consolidação em Lote de AdaptiveVideoVariant (`src/videoHlsAdaptiveParserBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/video-hls-adaptive-parser.test.ts`

# Validador de Faixas de Áudio e Licenciamento (`music.music_track_studio_validator`)

- **Domínio:** Música (`music` → Supabase `reels`)
- **Padrão Arquitetural:** `validator`
- **Versão:** 1.0.0 | **Prioridade:** 90

Valida BPM, duração, créditos de artista e estado de sincronização de faixas no estúdio musical.

## Funcionalidades Implementadas e Testadas
1. `music.music_track_studio_validator.core_engine` — Validação Estrita de MusicTrackMetadata (`src/musicTrackStudioValidatorValidator.service.ts`)
2. `music.music_track_studio_validator.batch_audit` — Auditoria e Consolidação em Lote de MusicTrackMetadata (`src/musicTrackStudioValidatorBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/music-track-studio-validator.test.ts`

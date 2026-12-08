# Fila de Sincronização Áudio-Vídeo de Reels (`reels.reel_audio_sync_scheduler`)

- **Domínio:** Reels (`reels` → Supabase `reels`)
- **Padrão Arquitetural:** `scheduler_queue`
- **Versão:** 1.0.0 | **Prioridade:** 91

Agenda tarefas de corte, compensação de latência de áudio e geração de miniaturas por prioridade.

## Funcionalidades Implementadas e Testadas
1. `reels.reel_audio_sync_scheduler.core_engine` — Fila Prioritária de ReelSyncJob (`src/reelAudioSyncSchedulerScheduler.service.ts`)
2. `reels.reel_audio_sync_scheduler.batch_audit` — Auditoria e Consolidação em Lote de ReelSyncJob (`src/reelAudioSyncSchedulerBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/reel-audio-sync-scheduler.test.ts`

# Controlo de Quotas de Notas de Voz e Anexos (`messages.voice_note_quota_guard`)

- **Domínio:** Mensagens (`messages` → Supabase `messaging`)
- **Padrão Arquitetural:** `quota_buffer`
- **Versão:** 1.0.0 | **Prioridade:** 90

Limita rajadas de mensagens multimédia e valida duração máxima de notas de voz em conversas.

## Funcionalidades Implementadas e Testadas
1. `messages.voice_note_quota_guard.core_engine` — Controlador de Quotas de VoiceMessageQuota (`src/voiceNoteQuotaGuardQuota.service.ts`)
2. `messages.voice_note_quota_guard.batch_audit` — Auditoria e Consolidação em Lote de VoiceMessageQuota (`src/voiceNoteQuotaGuardBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/voice-note-quota-guard.test.ts`

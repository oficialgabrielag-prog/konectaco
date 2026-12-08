# Agrupador Anti-Ruído de Notificações Web Push (`notifications.notification_digest_coalescer`)

- **Domínio:** Notificações (`notifications` → Supabase `infrastructure`)
- **Padrão Arquitetural:** `quota_buffer`
- **Versão:** 1.0.0 | **Prioridade:** 86

Agrupa notificações semelhantes numa janela curta para evitar sobrecarga de alertas no dispositivo.

## Funcionalidades Implementadas e Testadas
1. `notifications.notification_digest_coalescer.core_engine` — Controlador de Quotas de NotificationBurstItem (`src/notificationDigestCoalescerQuota.service.ts`)
2. `notifications.notification_digest_coalescer.batch_audit` — Auditoria e Consolidação em Lote de NotificationBurstItem (`src/notificationDigestCoalescerBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/notification-digest-coalescer.test.ts`

# Validador de Anexos e Metadados de Publicação (`posts.post_attachment_guard`)

- **Domínio:** Publicações (`posts` → Supabase `social`)
- **Padrão Arquitetural:** `validator`
- **Versão:** 1.0.0 | **Prioridade:** 96

Valida dimensões, formatos MIME Cloudinary, legendas alternativas e limites de galeria em publicações.

## Funcionalidades Implementadas e Testadas
1. `posts.post_attachment_guard.core_engine` — Validação Estrita de PostMediaAttachment (`src/postAttachmentGuardValidator.service.ts`)
2. `posts.post_attachment_guard.batch_audit` — Auditoria e Consolidação em Lote de PostMediaAttachment (`src/postAttachmentGuardBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/post-attachment-guard.test.ts`

# Validador de Catálogo Bibliográfico e ISBN (`digital_library.library_isbn_catalog_validator`)

- **Domínio:** Biblioteca Digital (`digital_library` → Supabase `library`)
- **Padrão Arquitetural:** `validator`
- **Versão:** 1.0.0 | **Prioridade:** 85

Valida ISBN-10/ISBN-13, idioma, categoria editorial e integridade de ficheiros PDF na Biblioteca Digital.

## Funcionalidades Implementadas e Testadas
1. `digital_library.library_isbn_catalog_validator.core_engine` — Validação Estrita de DigitalBookEntry (`src/libraryIsbnCatalogValidatorValidator.service.ts`)
2. `digital_library.library_isbn_catalog_validator.batch_audit` — Auditoria e Consolidação em Lote de DigitalBookEntry (`src/libraryIsbnCatalogValidatorBatchAudit.service.ts`)
- **Suíte de Testes:** `tests/library-isbn-catalog-validator.test.ts`

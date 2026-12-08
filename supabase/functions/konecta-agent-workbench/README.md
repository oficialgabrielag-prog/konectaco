# KONECTA Agent Workbench — Edge Function v1

Admin-only Supabase Edge Function (`verify_jwt = true`) for proposing and reviewing code patches.

## Actions
- `status`
- `create_proposal`
- `list_proposals`
- `get_proposal`
- `review_proposal`
- `export_patch`

## Security
- Verifies the caller's Supabase user session and administrator role server-side.
- Allows only the 12 known agent keys, but rejects agents that are paused or not execution-enabled. CYBER GUARD remains paused.
- Maximum 8 source files, only under `src/`, no SQL files, 60 KB per file, 200 KB total, and 8 proposals per hour per administrator.
- Rejects environment files, secret-like paths, private keys and selected credential patterns.
- Accepts only existing selected file paths in the diff; blocks path traversal, file creation/deletion and renames.
- Stores only the generated patch and a manifest containing file path, byte count and SHA-256; source text is not persisted.
- Stores proposal/review/export audit events.
- Proposal and event tables have RLS enabled; anon/authenticated have no table privileges; service_role is used only server-side.
- Approvals with risk flags are rejected; export is possible only after approval and only returns the patch.
- No code execution, test/build runner, production write or deploy capability.

## Required server secrets
- `SUPABASE_URL`
- `SUPABASE_SECRET_KEYS` with `default`, or `SUPABASE_SERVICE_ROLE_KEY`
- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

Selected source code is sent to Cloudflare Workers AI to generate a patch. Never upload secrets, `.env` files or personal data. A disposable build executor remains a separate future component.

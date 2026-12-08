// @ts-nocheck
/* =========================================================
   supabase/functions/email-confirm/index.ts

   Passo 2 do double opt-in: valida o token (comparando o hash),
   verifica a expiração e passa o estado para "active".
   Deploy: supabase functions deploy email-confirm --no-verify-jwt

   Opcional: SITE_URL (redireciona para ?email_confirmed=1|0)
   ========================================================= */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const sha256Hex = async (value: string) => {
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value)
  );
  return [...new Uint8Array(buf)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
};

Deno.serve(async (req) => {
  const siteUrl = Deno.env.get("SITE_URL");

  const finish = (ok: boolean, message: string) => {
    if (siteUrl) {
      return Response.redirect(
        `${siteUrl.replace(/\/$/, "")}/?email_confirmed=${ok ? 1 : 0}`,
        302
      );
    }
    return new Response(
      `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KONECTA</title><body style="font-family:sans-serif;text-align:center;padding:3rem 1rem"><h2>${message}</h2>`,
      {
        status: ok ? 200 : 400,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      }
    );
  };

  try {
    const token = new URL(req.url).searchParams.get("token") || "";
    if (!/^[a-f0-9]{64}$/.test(token)) {
      return finish(false, "Link de confirmação inválido.");
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );

    const tokenHash = await sha256Hex(token);

    // Atualização atómica: só confirma se o token existe, não expirou e está pendente.
    const { data, error } = await supabase
      .from("email_subscribers")
      .update({
        status: "active",
        consented_at: new Date().toISOString(),
        confirmation_token_hash: null,
        confirmation_expires_at: null,
      })
      .eq("confirmation_token_hash", tokenHash)
      .eq("status", "pending")
      .gt("confirmation_expires_at", new Date().toISOString())
      .select("id");

    if (error) return finish(false, "Não foi possível confirmar agora.");
    if (!data || data.length === 0) {
      return finish(false, "Link inválido ou expirado. Pede um novo.");
    }

    return finish(true, "Subscrição confirmada. Obrigado!");
  } catch {
    return finish(false, "Não foi possível confirmar agora.");
  }
});

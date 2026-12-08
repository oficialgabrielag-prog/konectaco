// @ts-nocheck
/* =========================================================
   supabase/functions/email-subscribe/index.ts

   Passo 1 do double opt-in: regista o email como "pending",
   guarda apenas o HASH do token e envia o link de confirmação.
   Deploy: supabase functions deploy email-subscribe --no-verify-jwt

   Secrets: RESEND_API_KEY, RESEND_FROM_EMAIL
   Opcional: CONSENT_IP_SALT, POLICY_VERSION
   ========================================================= */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

const sha256Hex = async (value: string) => {
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value)
  );
  return [...new Uint8Array(buf)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
};

async function verifyTurnstile(token: string, secret: string, remoteIp?: string) {
  if (!token || !secret) return false;
  const form = new FormData();
  form.set("secret", secret);
  form.set("response", token);
  if (remoteIp) form.set("remoteip", remoteIp);
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: form,
  });
  if (!response.ok) return false;
  const result = await response.json().catch(() => ({}));
  return result.success === true && ["konectaangola.online", "www.konectaangola.online", "localhost", "127.0.0.1"].includes(String(result.hostname || ""));
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!
  );

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const respond = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const resendKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail = Deno.env.get("RESEND_FROM_EMAIL");
    const turnstileSecret = Deno.env.get("TURNSTILE_SECRET_KEY");

    if (!resendKey || !fromEmail) {
      return respond({ error: "Configuração do Resend incompleta." }, 500);
    }

    const body = await req.json().catch(() => ({}));
    if (!turnstileSecret) return respond({ error: "Proteção anti-bot não configurada no servidor." }, 503);
    const clientIp = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
    const captchaOk = await verifyTurnstile(String(body.turnstileToken || ""), turnstileSecret, clientIp || undefined);
    if (!captchaOk) return respond({ error: "Verificação de segurança inválida ou expirada. Tenta novamente." }, 403);
    const email = String(body.email || "").trim().toLowerCase();
    const firstName = String(body.first_name || "").trim().slice(0, 100) || null;
    const lastName = String(body.last_name || "").trim().slice(0, 100) || null;
    const consentSource =
      String(body.consent_source || "web").trim().slice(0, 50);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return respond({ error: "Email inválido." }, 400);
    }

    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Se houver sessão, associa a subscrição ao utilizador autenticado.
    let userId: string | null = null;
    const bearer = (req.headers.get("Authorization") || "")
      .replace("Bearer ", "")
      .trim();
    if (bearer && bearer !== anonKey) {
      const { data } = await supabase.auth.getUser(bearer);
      userId = data?.user?.id ?? null;
    }

    const { data: existing } = await supabase
      .from("email_subscribers")
      .select("id, status")
      .ilike("email", email)
      .maybeSingle();

    // Resposta genérica: não revela se o email já estava subscrito.
    const genericOk = {
      success: true,
      message: "Se o email for válido, enviámos um link de confirmação.",
    };

    if (existing?.status === "active") return respond(genericOk);
    if (existing && ["bounced", "complained"].includes(existing.status)) {
      return respond(genericOk);
    }

    const rawToken = [...crypto.getRandomValues(new Uint8Array(32))]
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    const tokenHash = await sha256Hex(rawToken);
    const expiresAt = new Date(Date.now() + TOKEN_TTL_MS).toISOString();

    const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
    const ipHash = ip
      ? await sha256Hex(`${Deno.env.get("CONSENT_IP_SALT") || ""}${ip}`)
      : null;

    const payload = {
      email,
      first_name: firstName,
      last_name: lastName,
      status: "pending",
      consent_source: consentSource,
      consent_ip_hash: ipHash,
      policy_version: Deno.env.get("POLICY_VERSION") || null,
      confirmation_token_hash: tokenHash,
      confirmation_expires_at: expiresAt,
      unsubscribed_at: null,
      ...(userId ? { user_id: userId } : {}),
    };

    const { error: writeError } = existing
      ? await supabase.from("email_subscribers").update(payload).eq("id", existing.id)
      : await supabase.from("email_subscribers").insert(payload);

    if (writeError) {
      return respond({ error: "Não foi possível registar a subscrição." }, 500);
    }

    const link = `${supabaseUrl}/functions/v1/email-confirm?token=${rawToken}`;
    const greeting = firstName ? `Olá, ${escapeHtml(firstName)}!` : "Olá!";

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: `KONECTA <${fromEmail}>`,
        to: [email],
        subject: "Confirma a tua subscrição na KONECTA",
        text: `${firstName ? `Olá, ${firstName}!` : "Olá!"}\n\nObrigado por quereres acompanhar a KONECTA. Para confirmares que este endereço de email é teu e ativares a subscrição, abre o link: ${link}\n\nEste link é válido durante 24 horas. Se não pediste esta subscrição, podes ignorar esta mensagem.\n\nKONECTA — Ligamos-te ao que importa.\nhttps://konectaangola.online`,
        html: `<!doctype html>
<html lang="pt">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>Confirma a tua subscrição | KONECTA</title>
</head>
<body style="margin:0;padding:0;background-color:#f3f6fb;font-family:Arial,Helvetica,sans-serif;color:#172033;">
  <div style="display:none;font-size:1px;color:#f3f6fb;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;">
    Só falta confirmares o teu email para receberes novidades da KONECTA.
  </div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f3f6fb;padding:32px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;background:#ffffff;border:1px solid #e5eaf2;border-radius:18px;overflow:hidden;">
        <tr><td align="center" style="padding:0;background:#0b1f3a;">
          <a href="https://konectaangola.online" target="_blank" style="display:block;text-decoration:none;">
            <img src="https://pub-1254e1eb3a2d4f5c862358bd53521486.r2.dev/Emails/file_0000000048e081f4b8e6153888da12ba.png" width="600" alt="KONECTA — Ligamos-te ao que importa" style="display:block;width:100%;max-width:600px;height:auto;border:0;outline:none;text-decoration:none;" />
          </a>
          <div style="padding:17px 20px 19px;color:#ffffff;font-size:12px;line-height:1.5;letter-spacing:2px;text-transform:uppercase;font-weight:700;">Ligamos-te ao que importa</div>
        </td></tr>
        <tr><td style="padding:38px 34px 18px;">
          <div style="width:54px;height:54px;line-height:54px;text-align:center;border-radius:50%;background:#eaf2ff;color:#1877F2;font-size:27px;margin:0 0 22px;">✉</div>
          <p style="margin:0 0 12px;color:#1877F2;font-size:12px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;">Confirmação de subscrição</p>
          <h1 style="margin:0 0 17px;color:#172033;font-size:29px;line-height:1.2;font-weight:800;">Estamos quase ligados!</h1>
          <p style="margin:0 0 15px;color:#344054;font-size:16px;line-height:1.7;">${greeting}</p>
          <p style="margin:0 0 25px;color:#526174;font-size:15px;line-height:1.75;">Obrigado por quereres acompanhar a <strong style="color:#172033;">KONECTA</strong>. Para confirmares que este endereço de email é teu e começares a receber as nossas novidades, notícias e conteúdos, basta clicares no botão abaixo.</p>
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 22px;"><tr><td align="center" bgcolor="#1877F2" style="border-radius:10px;">
            <a href="${link}" target="_blank" style="display:inline-block;padding:16px 30px;border:1px solid #1877F2;border-radius:10px;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;">CONFIRMAR SUBSCRIÇÃO</a>
          </td></tr></table>
          <p style="margin:0 0 8px;color:#718096;font-size:12px;line-height:1.6;">O botão não funciona? Copia e cola este endereço no teu navegador:</p>
          <p style="margin:0 0 25px;word-break:break-all;font-size:12px;line-height:1.6;"><a href="${link}" style="color:#1877F2;text-decoration:underline;">${link}</a></p>
          <div style="padding:15px 17px;background:#f6f8fc;border:1px solid #e8edf5;border-radius:10px;">
            <p style="margin:0;color:#657286;font-size:12px;line-height:1.7;"><strong style="color:#344054;">Por segurança:</strong> este link é válido durante 24 horas e só pode ser utilizado uma vez. Se não pediste esta subscrição, ignora esta mensagem — não receberás emails.</p>
          </div>
        </td></tr>
        <tr><td align="center" style="padding:24px 28px 28px;background:#fbfcfe;border-top:1px solid #edf1f7;">
          <p style="margin:0 0 8px;color:#344054;font-size:13px;font-weight:700;">KONECTA</p>
          <p style="margin:0 0 12px;color:#8792a2;font-size:12px;line-height:1.6;">Ligamos-te ao que importa.</p>
          <a href="https://konectaangola.online" style="color:#1877F2;font-size:12px;text-decoration:none;">konectaangola.online</a>
          <p style="margin:14px 0 0;color:#a0a9b6;font-size:11px;line-height:1.5;">Esta é uma mensagem automática. Por favor, não respondas a este email.</p>
        </td></tr>
      </table>
      <p style="margin:18px 0 0;color:#a0a9b6;font-size:11px;line-height:1.5;text-align:center;">© KONECTA. Todos os direitos reservados.</p>
    </td></tr>
  </table>
</body>
</html>`,
      }),
    });

    if (!response.ok) {
      return respond({ error: "Não foi possível enviar o email de confirmação." }, 502);
    }

    return respond(genericOk);
  } catch (error) {
    return respond({ error: String(error) }, 500);
  }
});

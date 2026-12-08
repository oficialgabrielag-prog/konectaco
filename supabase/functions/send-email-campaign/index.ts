import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, "Content-Type": "application/json" },
    });

  try {
    if (req.method !== "POST") return json({ error: "Método não permitido." }, 405);

    const authorization = req.headers.get("Authorization");
    if (!authorization) return json({ error: "Sessão não encontrada." }, 401);

    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const resendKey = Deno.env.get("RESEND_API_KEY");
    const from = Deno.env.get("RESEND_FROM_EMAIL");

    if (!url || !anon || !service) return json({ error: "Configuração Supabase incompleta." }, 500);
    if (!resendKey || !from) return json({ error: "Falta configurar RESEND_API_KEY ou RESEND_FROM_EMAIL nos secrets da Edge Function." }, 500);

    const userClient = createClient(url, anon, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser();
    if (authError || !authData.user) return json({ error: "Sessão inválida. Entra novamente na KONECTA." }, 401);

    const { data: admin, error: adminError } = await userClient.rpc("is_konecta_admin");
    if (adminError) return json({ error: "Não foi possível validar as permissões administrativas.", details: adminError.message }, 403);
    if (admin !== true) return json({ error: "Apenas administradores podem enviar campanhas." }, 403);

    const { subject, html } = await req.json();
    if (typeof subject !== "string" || !subject.trim() || typeof html !== "string" || !html.trim()) {
      return json({ error: "Assunto e conteúdo HTML são obrigatórios." }, 400);
    }
    if (subject.length > 200 || html.length > 100000) return json({ error: "A campanha excede o limite permitido." }, 400);

    const adminClient = createClient(url, service, { auth: { persistSession: false } });
    const { data: subscribers, error: listError } = await adminClient
      .from("email_subscribers")
      .select("id,email,status,consented_at,unsubscribed_at")
      .eq("status", "active")
      .not("consented_at", "is", null)
      .is("unsubscribed_at", null)
      .limit(5000);

    if (listError) return json({ error: "Erro ao consultar subscritores.", details: listError.message }, 500);

    const unique = [...new Map((subscribers || [])
      .filter((s: {email: string}) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email))
      .map((s: {id: string,email: string}) => [s.email.toLowerCase(), s])).values()];

    if (!unique.length) return json({ error: "Não existem subscritores ativos com consentimento confirmado." }, 400);

    let sent = 0;
    const failures: string[] = [];
    for (const subscriber of unique) {
      try {
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: "Bearer " + resendKey, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: "KONECTA <" + from + ">",
            to: [subscriber.email],
            subject: subject.trim(),
            html,
            headers: {
              "List-Unsubscribe": "<https://www.konectaangola.online/cancelar-inscricao>",
              "List-Unsubscribe-Post": "List-Unsubscribe=One-Click"
            }
          })
        });
        if (response.ok) {
          sent++;
        } else {
          const detail = await response.text();
          failures.push(subscriber.email + ": " + detail.slice(0, 180));
        }
      } catch (e) {
        failures.push(subscriber.email + ": " + String(e).slice(0, 180));
      }
    }

    return json({
      success: failures.length === 0,
      total: unique.length,
      sent,
      failed: failures.length,
      failures: failures.slice(0, 10)
    });
  } catch (e) {
    console.error("send-email-campaign error:", e);
    return json({ error: "Erro interno ao processar campanha.", details: String(e) }, 500);
  }
});

// @ts-nocheck
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Método não permitido." }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ error: "Configuração do servidor Supabase incompleta." }, 500);
    }

    const authHeader = req.headers.get("Authorization") ?? "";
    const jwt = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (!jwt) {
      return jsonResponse({ error: "Token de autenticação obrigatório." }, 401);
    }

    // 1. Validate caller session using user JWT client
    const userClient = createClient(supabaseUrl, anonKey || serviceRoleKey, {
      global: { headers: { Authorization: `Bearer ${jwt}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: userData, error: userErr } = await userClient.auth.getUser(jwt);
    const caller = userData?.user;
    if (userErr || !caller) {
      return jsonResponse({ error: "Sessão inválida ou expirada." }, 401);
    }

    // 2. Strictly verify admin privilege via is_konecta_admin() RPC + user_roles table (NEVER user_metadata)
    const serviceClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    let isAdmin = false;
    try {
      const { data: rpcAdmin } = await userClient.rpc("is_konecta_admin");
      if (rpcAdmin === true) isAdmin = true;
    } catch {
      // Fallback to explicit user_roles check below
    }

    if (!isAdmin) {
      const { data: roleRows } = await serviceClient
        .from("user_roles")
        .select("role")
        .eq("user_id", caller.id)
        .in("role", ["admin", "super_admin"])
        .limit(1);
      isAdmin = Array.isArray(roleRows) && roleRows.length > 0;
    }

    if (!isAdmin) {
      return jsonResponse({ error: "Acesso reservado a administradores autorizados." }, 403);
    }

    // 3. Parse and validate request payload
    const payload = await req.json();
    const title = String(payload?.title || "").trim().slice(0, 140);
    const body = String(payload?.body || "").trim().slice(0, 2000);
    const messageType = String(payload?.messageType || "official_notice");
    const targetScope = String(payload?.targetScope || "all");
    const recipientIdsInput = Array.isArray(payload?.recipientIds) ? payload.recipientIds : [];
    const groupFilter = payload?.groupFilter && typeof payload.groupFilter === "object" ? payload.groupFilter : {};
    const actionUrl = typeof payload?.actionUrl === "string" && payload.actionUrl.trim()
      ? payload.actionUrl.trim().slice(0, 500)
      : null;
    const sendPush = Boolean(payload?.sendPush);

    if (!title || !body) {
      return jsonResponse({ error: "Título e mensagem são obrigatórios." }, 400);
    }

    const allowedMessageTypes = new Set([
      "individual",
      "broadcast",
      "group",
      "official_notice",
      "platform_update",
    ]);
    const allowedScopes = new Set(["individual", "group", "all"]);
    if (!allowedMessageTypes.has(messageType) || !allowedScopes.has(targetScope)) {
      return jsonResponse({ error: "Tipo ou âmbito de envio inválido." }, 400);
    }

    // 4. Resolve real recipient user IDs
    let targetUserIds: string[] = [];

    if (targetScope === "individual") {
      targetUserIds = Array.from(
        new Set(
          recipientIdsInput
            .map((id: unknown) => String(id || "").trim())
            .filter(Boolean)
        )
      );
    } else if (targetScope === "group") {
      const segment = String(groupFilter?.segment || "all").trim();
      if (segment === "organizations") {
        const { data: orgOwners } = await serviceClient
          .from("organizations")
          .select("owner_id");
        targetUserIds = Array.from(
          new Set((orgOwners || []).map((o: any) => o.owner_id).filter(Boolean))
        );
      } else {
        let query = serviceClient.from("profiles").select("user_id, is_verified, province");
        if (segment === "verified") query = query.eq("is_verified", true);
        if (segment === "unverified") query = query.eq("is_verified", false);
        if (groupFilter?.province) query = query.eq("province", String(groupFilter.province));
        const { data: profs } = await query;
        targetUserIds = Array.from(
          new Set((profs || []).map((p: any) => p.user_id).filter(Boolean))
        );
      }
    } else {
      const { data: allProfiles } = await serviceClient
        .from("profiles")
        .select("user_id")
        .neq("account_status", "removed");
      targetUserIds = Array.from(
        new Set((allProfiles || []).map((p: any) => p.user_id).filter(Boolean))
      );
    }

    if (targetUserIds.length === 0) {
      return jsonResponse({ error: "Nenhum destinatário encontrado para o grupo selecionado." }, 400);
    }

    const nowIso = new Date().toISOString();

    // 5. Persist admin_messages record
    const { data: insertedMsg, error: msgErr } = await serviceClient
      .from("admin_messages")
      .insert({
        sender_id: caller.id,
        title,
        body,
        message_type: messageType,
        target_scope: targetScope,
        target_filter: targetScope === "group" ? groupFilter : {},
        action_url: actionUrl,
        send_push: sendPush,
        recipient_count: targetUserIds.length,
        created_at: nowIso,
      })
      .select("*")
      .single();

    if (msgErr || !insertedMsg) {
      return jsonResponse({ error: msgErr?.message || "Erro ao gravar mensagem administrativa." }, 500);
    }

    // 6. Create notifications + recipient rows in batches
    const notifType =
      messageType === "platform_update"
        ? "platform_update"
        : messageType === "official_notice"
          ? "official_notice"
          : "admin_message";

    const notificationIdMap = new Map<string, string>();
    const chunkSize = 200;

    for (let i = 0; i < targetUserIds.length; i += chunkSize) {
      const chunk = targetUserIds.slice(i, i + chunkSize);
      const notifRows = chunk.map((uid) => ({
        user_id: uid,
        actor_id: caller.id,
        title,
        body,
        notification_type: notifType,
        target_type: "admin_message",
        target_id: insertedMsg.id,
        created_at: nowIso,
      }));

      const { data: createdNotifs } = await serviceClient
        .from("notifications")
        .insert(notifRows)
        .select("id, user_id");

      for (const n of createdNotifs || []) {
        if (n?.user_id && n?.id) {
          notificationIdMap.set(n.user_id, n.id);
        }
      }

      const recipientRows = chunk.map((uid) => ({
        message_id: insertedMsg.id,
        recipient_id: uid,
        notification_id: notificationIdMap.get(uid) || null,
        delivered_at: nowIso,
        created_at: nowIso,
      }));

      await serviceClient.from("admin_message_recipients").insert(recipientRows);
    }

    // 7. Trigger Web Push via send-push when requested
    let pushDispatched = 0;
    if (sendPush) {
      const { data: activeDevices } = await serviceClient
        .from("push_devices")
        .select("user_id")
        .in("user_id", targetUserIds)
        .eq("enabled", true);

      const pushUserIds = Array.from(
        new Set((activeDevices || []).map((d: any) => d.user_id).filter(Boolean))
      );

      await Promise.allSettled(
        pushUserIds.map(async (uid) => {
          const resp = await fetch(`${supabaseUrl}/functions/v1/send-push`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${serviceRoleKey}`,
            },
            body: JSON.stringify({
              user_id: uid,
              title,
              body,
              url: actionUrl || "/notifications",
            }),
          });
          if (resp.ok) pushDispatched += 1;
        })
      );
    }

    return jsonResponse({
      success: true,
      message: insertedMsg,
      recipientCount: targetUserIds.length,
      pushDispatched,
    });
  } catch (err: any) {
    return jsonResponse({ error: err?.message || "Erro interno ao enviar mensagem administrativa." }, 500);
  }
});

import { supabase } from '../../lib/supabaseClient';

function wrapArray<T>(arr: T[]) {
  const result: any = arr;
  result.data = arr;
  return result;
}

export const notificationsService = {
  async list(): Promise<any> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { data: wrapArray([]), error: null };

    const [notifsRes, adminRecipRes] = await Promise.all([
      supabase
        .from('notifications')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(120),
      supabase
        .from('admin_message_recipients')
        .select('id, message_id, recipient_id, notification_id, read_at, created_at, admin_messages(id, sender_id, title, body, category, action_url, created_at)')
        .eq('recipient_id', user.id)
        .order('created_at', { ascending: false })
        .limit(60)
    ]);

    const notifs = Array.isArray(notifsRes.data) ? notifsRes.data : [];
    const error = notifsRes.error && (!adminRecipRes.data || adminRecipRes.data.length === 0) ? notifsRes.error : null;

    if (notifsRes.error) {
      console.warn('Aviso ao ler notificações:', notifsRes.error);
    }

    const adminRecips = Array.isArray(adminRecipRes.data) ? adminRecipRes.data : [];
    const seenNotifIds = new Set(notifs.map((n: any) => n.id).filter(Boolean));
    const seenAdminMsgIds = new Set(
      notifs
        .filter((n: any) => (n.target_type === 'admin_message' || n.notification_type === 'admin_message') && n.target_id)
        .map((n: any) => n.target_id)
    );

    const syntheticAdminItems: any[] = [];
    for (const rec of adminRecips) {
      const msg = Array.isArray(rec.admin_messages) ? rec.admin_messages[0] : rec.admin_messages;
      if (!msg) continue;
      if (rec.notification_id && seenNotifIds.has(rec.notification_id)) continue;
      if (seenAdminMsgIds.has(msg.id)) continue;
      seenAdminMsgIds.add(msg.id);

      const notifType =
        msg.category === 'official_notice'
          ? 'official_notice'
          : msg.category === 'platform_update'
            ? 'platform_update'
            : 'admin_message';

      syntheticAdminItems.push({
        id: `adm_${rec.id}`,
        _admin_recipient_id: rec.id,
        user_id: user.id,
        actor_id: msg.sender_id || null,
        title: msg.title || 'Comunicado Oficial KONECTA',
        body: msg.body || '',
        target_type: 'admin_message',
        target_id: msg.id,
        action_url: msg.action_url || null,
        read_at: rec.read_at || null,
        notification_type: notifType,
        created_at: msg.created_at || rec.created_at || new Date().toISOString()
      });
    }

    const combined = [...notifs, ...syntheticAdminItems].sort(
      (a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    );

    const actorIds = Array.from(new Set(combined.map((n: any) => n.actor_id).filter(Boolean)));
    const actorsMap: Record<string, any> = {};

    if (actorIds.length > 0) {
      const { data: profs } = await supabase
        .from('profiles')
        .select('*')
        .in('user_id', actorIds);

      (profs || []).forEach((p: any) => {
        actorsMap[p.user_id] = {
          id: p.user_id,
          user_id: p.user_id,
          display_name: p.display_name || p.username || 'Membro',
          full_name: p.display_name || p.username || 'Membro',
          avatar_url: p.avatar_url,
          username: p.username
        };
      });
    }

    const formatted = combined.map((n: any) => ({
      id: n.id,
      user_id: n.user_id,
      actor_id: n.actor_id,
      actor: actorsMap[n.actor_id] || null,
      title: n.title,
      message: n.body,
      body: n.body,
      target_type: n.target_type,
      target_id: n.target_id,
      action_url: n.action_url || null,
      read_at: n.read_at,
      read: Boolean(n.read_at),
      type: n.notification_type || n.type || 'system',
      notification_type: n.notification_type || n.type || 'system',
      created_at: n.created_at
    }));

    return { data: wrapArray(formatted), error };
  },

  async markAllAsRead(): Promise<any> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { success: false, error: 'Não autenticado' };

    const nowIso = new Date().toISOString();
    const { error } = await supabase
      .from('notifications')
      .update({ read_at: nowIso })
      .eq('user_id', user.id)
      .is('read_at', null);

    try {
      await supabase
        .from('admin_message_recipients')
        .update({ read_at: nowIso })
        .eq('recipient_id', user.id)
        .is('read_at', null);
    } catch {}

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('konecta-notifications-updated'));
    }

    return { success: !error, error };
  },

  async markAsRead(id: string): Promise<any> {
    const nowIso = new Date().toISOString();
    const { data: { user } } = await supabase.auth.getUser();

    if (id.startsWith('adm_')) {
      const recipId = id.slice(4);
      const { error } = await supabase
        .from('admin_message_recipients')
        .update({ read_at: nowIso })
        .eq('id', recipId);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('konecta-notifications-updated'));
      }
      return { success: !error, error };
    }

    const { error } = await supabase
      .from('notifications')
      .update({ read_at: nowIso })
      .eq('id', id);

    if (user?.id) {
      try {
        await supabase
          .from('admin_message_recipients')
          .update({ read_at: nowIso })
          .eq('recipient_id', user.id)
          .eq('notification_id', id)
          .is('read_at', null);
      } catch {}
    }

    return { success: !error, error };
  }
};

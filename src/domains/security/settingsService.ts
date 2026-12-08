import { supabase } from '../../lib/supabaseClient';

function wrapObject(obj: any) {
  if (!obj) return obj;
  const result: any = { ...obj };
  result.data = obj;
  return result;
}

export const settingsService = {
  async get(): Promise<any> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { data: null, error: 'Não autenticado' };

    const { data, error } = await supabase
      .from('user_settings')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();

    return { data: wrapObject(data || {}), error };
  },

  async update(payload: any): Promise<any> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { success: false, error: 'Não autenticado' };

    const { data: existing } = await supabase
      .from('user_settings')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();

    const mergedPrivacy = {
      ...(existing?.privacy_settings || {}),
      ...(payload.privacy_settings || {})
    };

    const upsertData: any = {
      user_id: user.id,
      privacy_settings: mergedPrivacy,
      updated_at: new Date().toISOString()
    };

    if (payload.language !== undefined) upsertData.language = payload.language;
    if (payload.timezone !== undefined) upsertData.timezone = payload.timezone;
    if (payload.email_notifications !== undefined) upsertData.email_notifications = payload.email_notifications;
    if (payload.push_notifications !== undefined) upsertData.push_notifications = payload.push_notifications;

    const { error } = await supabase
      .from('user_settings')
      .upsert(upsertData, { onConflict: 'user_id' });

    return { success: !error, error };
  },

  async getNotificationPreferences(): Promise<any> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { data: null, error: 'Não autenticado' };

    const { data, error } = await supabase
      .from('notification_preferences')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();

    return { data: wrapObject(data || {}), error };
  },

  async updateNotificationPreferences(prefs: any): Promise<any> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { success: false, error: 'Não autenticado' };

    const { error } = await supabase
      .from('notification_preferences')
      .upsert(
        {
          user_id: user.id,
          ...prefs,
          updated_at: new Date().toISOString()
        },
        { onConflict: 'user_id' }
      );

    return { success: !error, error };
  }
};

import { supabase } from '../../lib/supabaseClient';

function wrapArray<T>(arr: T[]) {
  const result: any = arr;
  result.data = arr;
  return result;
}

export const blocksService = {
  async list(): Promise<any> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { data: wrapArray([]), error: null };

    const { data, error } = await supabase
      .from('user_blocks')
      .select('*')
      .eq('blocker_id', user.id);

    if (error || !data || data.length === 0) return { data: wrapArray([]), error };

    const blockedUserIds = data.map((b: any) => b.blocked_id);
    const { data: profs } = await supabase.from('profiles').select('*').in('user_id', blockedUserIds);

    const profMap: Record<string, any> = {};
    (profs || []).forEach((p: any) => {
      profMap[p.user_id] = p;
    });

    const formatted = data.map((b: any) => ({
      id: `${b.blocker_id}_${b.blocked_id}`,
      blocked_id: b.blocked_id,
      created_at: b.created_at,
      profiles: profMap[b.blocked_id] || { user_id: b.blocked_id, display_name: 'Utilizador Bloqueado' }
    }));

    return { data: wrapArray(formatted), error };
  },

  async blockUser(targetUserId: string): Promise<any> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { success: false, error: 'Não autenticado' };
    if (!targetUserId || targetUserId === user.id) {
      return { success: false, error: 'Utilizador alvo inválido para bloqueio.' };
    }

    const { error } = await supabase
      .from('user_blocks')
      .insert({
        blocker_id: user.id,
        blocked_id: targetUserId,
        created_at: new Date().toISOString()
      });

    return { success: !error, error };
  },

  async unblockUser(targetUserId: string): Promise<any> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { success: false, error: 'Não autenticado' };

    const { error } = await supabase
      .from('user_blocks')
      .delete()
      .match({ blocker_id: user.id, blocked_id: targetUserId });

    return { success: !error, error };
  }
};

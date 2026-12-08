import { supabase } from '../../lib/supabaseClient';
import { sanitizeTextInput } from '../security/inputGuards';

function wrapArray<T>(arr: T[]) {
  const result: any = arr;
  result.data = arr;
  return result;
}

export const reportsService = {
  async create(data: { target_type: string; target_id: string; reason: string }): Promise<any> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { success: false, error: 'Não autenticado' };

    const cleanReason = sanitizeTextInput(data.reason, 500);
    if (!data.target_type || !data.target_id || !cleanReason) {
      return { success: false, error: 'Motivo e alvo da denúncia são obrigatórios.' };
    }

    const { error } = await supabase.from('reports').insert({
      reporter_id: user.id,
      target_type: data.target_type,
      target_id: data.target_id,
      reason: cleanReason,
      status: 'open',
      created_at: new Date().toISOString()
    });

    return { success: !error, error };
  },

  async update(id: string, data: any): Promise<any> {
    const { error } = await supabase.from('reports').update(data).eq('id', id);
    return { success: !error, error };
  },

  async list(): Promise<any> {
    const { data, error } = await supabase.from('reports').select('*').order('created_at', { ascending: false });
    return { data: wrapArray(data || []), error };
  }
};

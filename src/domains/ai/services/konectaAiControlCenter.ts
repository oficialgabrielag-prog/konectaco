import { supabase } from '../../../lib/supabaseClient';

export type KonectaAIAgent = {
  agent_key: string;
  name: string;
  purpose: string;
  description: string;
  status: 'active' | 'paused' | 'maintenance' | string;
  execution_enabled: boolean;
  model?: string;
  permissions?: Record<string, unknown>;
};

export type KonectaAITask = {
  id: string;
  agent_key: string;
  title: string;
  status: string;
  priority: number;
  created_at: string;
  result?: { draft?: string; provider?: string; model?: string; knowledge_documents_used?: number; knowledge_document_slugs?: string[] } | null;
  error_message?: string | null;
};

export type KonectaAIApproval = {
  id: string;
  agent_key: string;
  action_type: string;
  description: string;
  status: string;
  requested_at: string;
};

export type KonectaAISnapshot = {
  system_enabled: boolean;
  execution_mode: string;
  agents_registered: number;
  agents_ready: number;
  agents_paused: number;
  queued_tasks: number;
  running_tasks: number;
  completed_tasks: number;
  failed_tasks: number;
  pending_approvals: number;
  approved_knowledge_documents: number;
  model: string;
  external_actions_enabled: boolean;
};

async function invoke<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('konecta-ai-control-center', { body });
  if (error) throw new Error(error.message || 'Não foi possível contactar o centro de controlo de IA.');
  if (!data?.ok) throw new Error(data?.error || 'O centro de controlo devolveu uma resposta inválida.');
  return data as T;
}

export const konectaAiControlCenter = {
  status: () => invoke<{ ok: true; snapshot: KonectaAISnapshot }>({ action: 'status' }),
  agents: () => invoke<{ ok: true; agents: KonectaAIAgent[] }>({ action: 'agents' }),
  tasks: () => invoke<{ ok: true; tasks: KonectaAITask[] }>({ action: 'tasks' }),
  approvals: () => invoke<{ ok: true; approvals: KonectaAIApproval[] }>({ action: 'approvals' }),
  preview: (agent_key: string, prompt: string) => invoke<{
    ok: true;
    task_id: string;
    agent_key: string;
    draft: string;
    provider: string;
    model: string;
    preview_only: true;
    knowledge_documents_used: number;
    knowledge_document_slugs: string[];
  }>({ action: 'draft', agent_key, prompt, title: 'Pré-visualização manual' }),
  enqueue: (agent_key: string, title: string, prompt: string) => invoke<{
    ok: true;
    task: { id: string; status: string; title: string };
    executed: false;
    note: string;
  }>({ action: 'enqueue', agent_key, title, prompt, priority: 5 }),
  cancelTask: (task_id: string) => invoke<{ ok: true; task: { id: string; status: string; title: string } }>({ action: 'cancel_task', task_id }),
};

import type { PlatformDomain, PlatformModule, RegistryStatus } from '../lib/platformRegistry';

export interface DomainDefinition {
  domain: PlatformDomain;
  label: string;
  description: string;
  existingModules: string[];
}

export const KONECTA_DOMAINS: readonly DomainDefinition[] = [
  {
    domain: 'core',
    label: 'Core',
    description: 'Autenticação, perfis, sessão, presença online e navegação principal.',
    existingModules: ['auth', 'profiles', 'user_presence', 'onboarding', 'i18n']
  },
  {
    domain: 'social',
    label: 'Social',
    description: 'Feed principal, publicações, reações, comentários, partilha, ideias, projetos e eventos.',
    existingModules: ['posts', 'post_media', 'post_comments', 'post_reactions', 'ideas', 'projects', 'events', 'challenges']
  },
  {
    domain: 'reels',
    label: 'Reels & Áudio',
    description: 'Vídeos curtos verticais, estúdio de música, faixas e reprodutor de áudio.',
    existingModules: ['reels', 'reel_comments', 'reel_reactions', 'music_studio', 'music_tracks']
  },
  {
    domain: 'messaging',
    label: 'Messaging',
    description: 'Conversas privadas em tempo real, anexos multimédia, áudio e marcadores de leitura.',
    existingModules: ['conversations', 'conversation_members', 'messages']
  },
  {
    domain: 'communities',
    label: 'Communities',
    description: 'Comunidades temáticas, membros, anúncios, regras e feeds de comunidade.',
    existingModules: ['communities', 'community_members', 'community_announcements', 'community_rules']
  },
  {
    domain: 'organizations',
    label: 'Organizations',
    description: 'Páginas institucionais, igrejas, movimentos, documentos e publicações organizacionais.',
    existingModules: ['organizations', 'organization_members', 'organization_posts', 'organization_documents']
  },
  {
    domain: 'library',
    label: 'Library',
    description: 'Biblioteca digital, livros de autores, capítulos, leitor online e avaliações.',
    existingModules: ['author_books', 'book_chapters', 'book_reviews', 'online_book_reader']
  },
  {
    domain: 'commerce',
    label: 'Commerce & Plans',
    description: 'Planos de subscrição, pedidos de subscrição e gestão de benefícios.',
    existingModules: ['subscription_plans', 'subscription_requests', 'user_subscriptions']
  },
  {
    domain: 'ai',
    label: 'AI & Moderation',
    description: 'Moderação automatizada de texto/imagem/vídeo e fluxos assistidos via Google AI / Edge.',
    existingModules: ['moderate-content', 'moderation_service']
  },
  {
    domain: 'security',
    label: 'Security & Verification',
    description: 'Verificação de identidade Didit, validação de entradas, denúncias e bloqueios.',
    existingModules: ['profile_verification_requests', 'organization_verification_requests', 'reports', 'input_guards']
  },
  {
    domain: 'admin',
    label: 'Administration',
    description: 'Painel administrativo, fila de moderação, métricas, gestão de verificação e catálogo modular.',
    existingModules: ['admin_console', 'moderation_queue', 'platform_registry_console']
  },
  {
    domain: 'infrastructure',
    label: 'Infrastructure',
    description: 'Supabase client, Realtime, Cloudinary, PWA/Service Worker, Web Push e catálogo modular.',
    existingModules: ['supabase_client', 'realtime_service', 'cloudinary_media', 'pwa_sw', 'web_push', 'platform_registry']
  }
] as const;

export interface BaselineModuleBlueprint {
  module_key: string;
  name: string;
  description: string;
  domain: PlatformDomain;
  status: RegistryStatus;
  version: string;
}

export const BASELINE_KONECTA_MODULES: readonly BaselineModuleBlueprint[] = [
  {
    module_key: 'core.auth_profiles',
    name: 'Autenticação e Perfis',
    description: 'Gestão de contas Supabase Auth, perfis públicos, seguidores e presença.',
    domain: 'core',
    status: 'active',
    version: '1.0.0'
  },
  {
    module_key: 'social.feed_posts',
    name: 'Feed e Publicações',
    description: 'Criação, listagem paginada, comentários, reações e multimédia de publicações.',
    domain: 'social',
    status: 'active',
    version: '1.0.0'
  },
  {
    module_key: 'reels.video_music',
    name: 'Reels e Estúdio Musical',
    description: 'Vídeos verticais curtos e faixas de áudio sincronizadas via Cloudinary.',
    domain: 'reels',
    status: 'active',
    version: '1.0.0'
  },
  {
    module_key: 'messaging.realtime_chat',
    name: 'Mensagens Privadas em Tempo Real',
    description: 'Conversas privadas, anexos e sincronização via Supabase Realtime.',
    domain: 'messaging',
    status: 'active',
    version: '1.0.0'
  },
  {
    module_key: 'library.digital_books',
    name: 'Biblioteca Digital e Leitor Online',
    description: 'Publicação de livros, capítulos, PDFs e leitura integrada.',
    domain: 'library',
    status: 'active',
    version: '1.0.0'
  },
  {
    module_key: 'security.input_guards',
    name: 'Guarda de Validação e Sanitização',
    description: 'Validação estrita de chaves, versões SemVer, URLs HTTPS e sanitização de entradas.',
    domain: 'security',
    status: 'active',
    version: '1.0.0'
  },
  {
    module_key: 'infrastructure.platform_registry',
    name: 'Catálogo Modular da Plataforma',
    description: 'Registo oficial de módulos, funcionalidades e dependências no Supabase.',
    domain: 'infrastructure',
    status: 'active',
    version: '1.0.0'
  }
] as const;

export function getDomainDefinition(domain: PlatformDomain): DomainDefinition | undefined {
  return KONECTA_DOMAINS.find((item) => item.domain === domain);
}

/**
 * Verifica se já existe módulo equivalente antes de registar um novo módulo,
 * prevenindo duplicação estrutural no catálogo.
 */
export function findEquivalentModule(
  existingModules: Pick<PlatformModule, 'module_key' | 'name' | 'domain'>[],
  candidate: { module_key: string; name: string; domain: PlatformDomain }
): Pick<PlatformModule, 'module_key' | 'name' | 'domain'> | undefined {
  const normKey = candidate.module_key.trim().toLowerCase();
  const normName = candidate.name.trim().toLowerCase();

  return existingModules.find(
    (mod) =>
      mod.module_key.trim().toLowerCase() === normKey ||
      (mod.domain === candidate.domain && mod.name.trim().toLowerCase() === normName)
  );
}

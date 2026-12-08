import type { PlatformDomain } from '../lib/platformRegistry';

export type EcosystemDomainKey =
  | 'core'
  | 'social'
  | 'feed'
  | 'posts'
  | 'reels'
  | 'videos'
  | 'music'
  | 'messages'
  | 'calls'
  | 'communities'
  | 'organizations'
  | 'events'
  | 'challenges'
  | 'digital_library'
  | 'book_reader'
  | 'projects'
  | 'commerce'
  | 'payments'
  | 'profiles'
  | 'auth'
  | 'security'
  | 'moderation'
  | 'notifications'
  | 'ai'
  | 'admin'
  | 'analytics'
  | 'infrastructure'
  | 'accessibility'
  | 'i18n'
  | 'integrations';

export interface EcosystemDomainSpec {
  id: number;
  key: EcosystemDomainKey;
  label: string;
  supabaseDomain: PlatformDomain;
  packageDir: string;
  existingFiles: string[];
  description: string;
}

export const ECOSYSTEM_30_DOMAINS: readonly EcosystemDomainSpec[] = [
  { id: 1, key: 'core', label: 'Core', supabaseDomain: 'core', packageDir: 'packages/core', existingFiles: ['src/App.tsx', 'src/main.tsx', 'src/types.ts'], description: 'Núcleo da aplicação, bootstrap e contratos centrais.' },
  { id: 2, key: 'social', label: 'Social', supabaseDomain: 'social', packageDir: 'packages/social', existingFiles: ['src/pages/Explore.tsx', 'src/pages/Search.tsx'], description: 'Grafo social, seguidores, descoberta e interações.' },
  { id: 3, key: 'feed', label: 'Feed', supabaseDomain: 'social', packageDir: 'packages/feed', existingFiles: ['src/pages/Home.tsx'], description: 'Agregação, paginação e sincronização do feed principal.' },
  { id: 4, key: 'posts', label: 'Publicações', supabaseDomain: 'social', packageDir: 'packages/posts', existingFiles: ['src/components/PostCard.tsx', 'src/components/PostCreationBox.tsx', 'src/pages/PostDetail.tsx'], description: 'Criação, edição, partilha, anexos e comentários de publicações.' },
  { id: 5, key: 'reels', label: 'Reels', supabaseDomain: 'reels', packageDir: 'packages/reels', existingFiles: ['src/pages/Reels.tsx', 'src/components/ReelPreviewCard.tsx'], description: 'Feed vertical de vídeos curtos, reações e saves.' },
  { id: 6, key: 'videos', label: 'Vídeos', supabaseDomain: 'reels', packageDir: 'packages/videos', existingFiles: ['src/lib/cloudinary.ts'], description: 'Processamento, posters, previews e streaming Cloudinary.' },
  { id: 7, key: 'music', label: 'Música', supabaseDomain: 'reels', packageDir: 'packages/music', existingFiles: ['src/components/MusicStudio.tsx', 'src/components/MusicManager.tsx', 'src/components/ModernAudioPlayer.tsx'], description: 'Estúdio musical, faixas, sincronização em reels e player.' },
  { id: 8, key: 'messages', label: 'Mensagens', supabaseDomain: 'messaging', packageDir: 'packages/messages', existingFiles: ['src/pages/Messages.tsx'], description: 'Conversas privadas em tempo real, multimédia e leitura.' },
  { id: 9, key: 'calls', label: 'Chamadas', supabaseDomain: 'messaging', packageDir: 'packages/calls', existingFiles: [], description: 'Sinalização e sessões de áudio/vídeo em tempo real.' },
  { id: 10, key: 'communities', label: 'Comunidades', supabaseDomain: 'communities', packageDir: 'packages/communities', existingFiles: ['src/pages/Communities.tsx', 'src/pages/Community.tsx', 'src/pages/CommunityDetail.tsx', 'src/pages/CommunityFeedPage.tsx', 'src/pages/CommunitySettings.tsx'], description: 'Comunidades temáticas, regras, anúncios e moderação local.' },
  { id: 11, key: 'organizations', label: 'Organizações', supabaseDomain: 'organizations', packageDir: 'packages/organizations', existingFiles: ['src/pages/Organizations.tsx', 'src/pages/OrganizationDetail.tsx'], description: 'Entidades institucionais, membros, documentos e comunicados.' },
  { id: 12, key: 'events', label: 'Eventos', supabaseDomain: 'social', packageDir: 'packages/events', existingFiles: ['src/pages/Events.tsx'], description: 'Agenda de eventos, presenças e inscrições.' },
  { id: 13, key: 'challenges', label: 'Desafios', supabaseDomain: 'social', packageDir: 'packages/challenges', existingFiles: ['src/pages/Challenges.tsx', 'src/pages/CreateIdea.tsx', 'src/pages/IdeaDetail.tsx'], description: 'Desafios de inovação e ideias submetidas.' },
  { id: 14, key: 'digital_library', label: 'Biblioteca Digital', supabaseDomain: 'library', packageDir: 'packages/digital_library', existingFiles: ['src/pages/DigitalLibrary.tsx'], description: 'Catálogo de livros, uploads PDF, capítulos e avaliações.' },
  { id: 15, key: 'book_reader', label: 'Leitor de Livros', supabaseDomain: 'library', packageDir: 'packages/book_reader', existingFiles: ['src/components/OnlineBookReader.tsx'], description: 'Leitor online interativo de livros e documentos.' },
  { id: 16, key: 'projects', label: 'Projetos', supabaseDomain: 'social', packageDir: 'packages/projects', existingFiles: ['src/pages/Projects.tsx', 'src/pages/ProjectDetail.tsx'], description: 'Gestão colaborativa de projetos, candidaturas, tarefas e marcos.' },
  { id: 17, key: 'commerce', label: 'Comércio', supabaseDomain: 'commerce', packageDir: 'packages/commerce', existingFiles: ['src/pages/Plans.tsx', 'src/pages/Pricing.tsx'], description: 'Planos, benefícios comerciais e marketplace de autores.' },
  { id: 18, key: 'payments', label: 'Pagamentos', supabaseDomain: 'commerce', packageDir: 'packages/payments', existingFiles: [], description: 'Formatação em Kwanzas (AOA), referências e validação de comprovativos.' },
  { id: 19, key: 'profiles', label: 'Perfis', supabaseDomain: 'core', packageDir: 'packages/profiles', existingFiles: ['src/pages/Profile.tsx', 'src/pages/PublicProfile.tsx', 'src/components/UserBadges.tsx'], description: 'Perfis de utilizador, avatares, capas e selos.' },
  { id: 20, key: 'auth', label: 'Autenticação', supabaseDomain: 'core', packageDir: 'packages/auth', existingFiles: ['src/pages/Login.tsx', 'src/pages/Register.tsx'], description: 'Autenticação Supabase, gestão de sessão e onboarding.' },
  { id: 21, key: 'security', label: 'Segurança', supabaseDomain: 'security', packageDir: 'packages/security', existingFiles: ['src/domains/security/inputGuards.ts', 'src/domains/security/blocksService.ts', 'src/pages/Verification.tsx'], description: 'Validação estrita, bloqueios, verificação de identidade e RLS.' },
  { id: 22, key: 'moderation', label: 'Moderação', supabaseDomain: 'ai', packageDir: 'packages/moderation', existingFiles: ['src/lib/moderation.ts', 'supabase/functions/moderate-content/index.ts'], description: 'Moderação preventiva, denúncias e fila de revisão.' },
  { id: 23, key: 'notifications', label: 'Notificações', supabaseDomain: 'infrastructure', packageDir: 'packages/notifications', existingFiles: ['src/pages/Notifications.tsx', 'src/hooks/useWebPush.ts', 'supabase/functions/send-push/index.ts'], description: 'Alertas em tempo real, menções e Web Push.' },
  { id: 24, key: 'ai', label: 'Inteligência Artificial', supabaseDomain: 'ai', packageDir: 'packages/ai', existingFiles: ['src/lib/moderation.ts'], description: 'Serviços Google AI Studio / Gemini integrados.' },
  { id: 25, key: 'admin', label: 'Administração', supabaseDomain: 'admin', packageDir: 'packages/admin', existingFiles: ['src/pages/Admin.tsx', 'src/domains/admin/components/PlatformRegistryPanel.tsx'], description: 'Consola de administração, verificação e catálogo modular.' },
  { id: 26, key: 'analytics', label: 'Analytics', supabaseDomain: 'infrastructure', packageDir: 'packages/analytics', existingFiles: ['src/pages/Dashboard.tsx', 'src/domains/analytics/statsService.ts'], description: 'Métricas reais da plataforma e agregadores de atividade.' },
  { id: 27, key: 'infrastructure', label: 'Infraestrutura', supabaseDomain: 'infrastructure', packageDir: 'packages/infrastructure', existingFiles: ['src/lib/supabaseClient.ts', 'src/lib/realtime.ts', 'src/lib/platformRegistry.ts', 'src/sw.ts'], description: 'Clientes base, realtime, PWA, registo modular e CLI de expansão.' },
  { id: 28, key: 'accessibility', label: 'Acessibilidade', supabaseDomain: 'core', packageDir: 'packages/accessibility', existingFiles: [], description: 'Preferências de contraste, escala tipográfica e leitura assistida.' },
  { id: 29, key: 'i18n', label: 'Internacionalização', supabaseDomain: 'core', packageDir: 'packages/i18n', existingFiles: ['src/i18n/pt.ts', 'src/i18n/en.ts', 'src/context/LanguageContext.tsx'], description: 'Traduções, formatação regional PT-AO e variantes linguísticas.' },
  { id: 30, key: 'integrations', label: 'Integrações', supabaseDomain: 'infrastructure', packageDir: 'packages/integrations', existingFiles: ['src/lib/googleDrive.ts', 'src/components/GoogleDrivePickerModal.tsx', 'src/components/KonectaCompanyPlatforms.tsx'], description: 'Google Drive, Didit, Cloudinary e ecossistema KONECTA.' }
] as const;

export function getEcosystemDomain(key: string): EcosystemDomainSpec | undefined {
  return ECOSYSTEM_30_DOMAINS.find((d) => d.key === key);
}

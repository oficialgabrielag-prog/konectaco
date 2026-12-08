import { ECOSYSTEM_30_DOMAINS, type EcosystemDomainKey } from '../../src/domains/ecosystem';
import type { DomainCapabilityTemplate, FeaturePattern, PlannedModuleCandidate } from './types';

/**
 * Pesos de prioridade alinhados com a estratégia KONECTA Angola:
 * Alta prioridade: social/feed/posts, reels/videos/music, messages/calls,
 * communities/organizations/events, security/moderation, ai, biblioteca.
 * Baixa prioridade: payments/commerce.
 */
export const DOMAIN_PRIORITY_WEIGHTS: Record<EcosystemDomainKey, number> = {
  social: 96,
  feed: 98,
  posts: 97,
  reels: 95,
  videos: 92,
  music: 90,
  messages: 95,
  calls: 91,
  communities: 92,
  organizations: 89,
  events: 88,
  security: 94,
  moderation: 94,
  ai: 90,
  digital_library: 85,
  book_reader: 84,
  notifications: 86,
  projects: 84,
  challenges: 83,
  profiles: 85,
  auth: 87,
  analytics: 78,
  admin: 79,
  infrastructure: 80,
  accessibility: 76,
  i18n: 74,
  integrations: 75,
  core: 82,
  commerce: 35,
  payments: 30
};

const CORE_DOMAIN_TEMPLATES: readonly DomainCapabilityTemplate[] = [
  // Social, Feed & Posts (High Priority)
  {
    subsystem: 'timeline_ranking',
    titlePt: 'Motor de Ordenação Cronológica e Afinidade',
    summaryPt: 'Calcula relevância de publicações no feed respeitando recência, afinidade de comunidade e diversidade de autores.',
    pattern: 'scorer',
    entityName: 'TimelinePostCandidate',
    primaryFields: ['postId', 'authorId', 'ageMinutes', 'affinityScore', 'interactionCount'],
    states: ['candidate', 'scored', 'promoted', 'suppressed'],
    rules: ['Pontuação base decai exponencialmente após 24h', 'Autor repetido consecutivo recebe fator de diversificação'],
    priority: 98
  },
  {
    subsystem: 'story_ring_window',
    titlePt: 'Janela Temporal de Estados e Destaques',
    summaryPt: 'Controla expiração de 24 horas, ordem de visualização não lida e deduplicação de estados ativos.',
    pattern: 'quota_buffer',
    entityName: 'StoryWindowEntry',
    primaryFields: ['storyId', 'authorId', 'expiresAtMs', 'viewed'],
    states: ['active', 'viewed', 'expired', 'archived'],
    rules: ['Estados expiram após 86400s', 'Autores com itens não vistos precedem itens já visualizados'],
    priority: 94
  },
  {
    subsystem: 'post_attachment_guard',
    titlePt: 'Validador de Anexos e Metadados de Publicação',
    summaryPt: 'Valida dimensões, formatos MIME Cloudinary, legendas alternativas e limites de galeria em publicações.',
    pattern: 'validator',
    entityName: 'PostMediaAttachment',
    primaryFields: ['mediaUrl', 'mimeType', 'byteSize', 'width', 'height', 'altText'],
    states: ['pending', 'validated', 'rejected'],
    rules: ['Apenas URLs HTTPS confiáveis', 'Tamanho máximo controlado por tipo de média'],
    priority: 96
  },
  {
    subsystem: 'post_editorial_lifecycle',
    titlePt: 'Máquina de Estados Editorial de Publicações',
    summaryPt: 'Gere transições seguras entre rascunho, agendamento, publicação ativa, revisão e arquivo.',
    pattern: 'state_machine',
    entityName: 'PostLifecycleRecord',
    primaryFields: ['postId', 'authorId', 'currentState', 'visibility'],
    states: ['draft', 'scheduled', 'published', 'under_review', 'archived'],
    rules: ['Publicação arquivada não regressa diretamente a rascunho sem restauração', 'Moderação pode mover published para under_review'],
    priority: 95
  },
  {
    subsystem: 'social_graph_visibility',
    titlePt: 'Matriz de Privacidade e Visibilidade Social',
    summaryPt: 'Determina se um utilizador pode visualizar, comentar ou partilhar com base em bloqueios, seguidores e visibilidade.',
    pattern: 'policy_matrix',
    entityName: 'SocialAccessContext',
    primaryFields: ['viewerId', 'ownerId', 'isBlocked', 'isFollower', 'visibility'],
    states: ['allowed', 'restricted_followers', 'blocked_denied'],
    rules: ['Bloqueio mútuo nega sempre leitura e interação', 'Perfil privado exige relação de seguidor aprovada'],
    priority: 95
  },
  // Reels, Videos & Music (High Priority)
  {
    subsystem: 'reel_retention_scorer',
    titlePt: 'Avaliador de Retenção e Conclusão de Reels',
    summaryPt: 'Mede taxa real de conclusão, repetições e partilhas de vídeos curtos sem métricas artificiais.',
    pattern: 'scorer',
    entityName: 'ReelPlaybackSample',
    primaryFields: ['reelId', 'durationMs', 'watchedMs', 'completedLoops', 'shares'],
    states: ['sampled', 'high_retention', 'low_retention'],
    rules: ['Tempo assistido normalizado à duração real do vídeo', 'Rejeita amostras negativas ou duração zero'],
    priority: 95
  },
  {
    subsystem: 'video_hls_adaptive_parser',
    titlePt: 'Analisador de Perfis Adaptativos de Vídeo',
    summaryPt: 'Seleciona variante de resolução Cloudinary adequada à largura de banda móvel angolana.',
    pattern: 'parser',
    entityName: 'AdaptiveVideoVariant',
    primaryFields: ['manifestLine', 'bandwidthKbps', 'width', 'height', 'codec'],
    states: ['parsed', 'selected_sd', 'selected_hd'],
    rules: ['Prioriza estabilidade em redes 3G/4G abaixo de 1200 kbps', 'Valida largura e altura positivas'],
    priority: 92
  },
  {
    subsystem: 'music_track_studio_validator',
    titlePt: 'Validador de Faixas de Áudio e Licenciamento',
    summaryPt: 'Valida BPM, duração, créditos de artista e estado de sincronização de faixas no estúdio musical.',
    pattern: 'validator',
    entityName: 'MusicTrackMetadata',
    primaryFields: ['trackId', 'title', 'artistName', 'durationSec', 'bpm', 'audioUrl'],
    states: ['uploaded', 'verified', 'published', 'muted'],
    rules: ['BPM válido entre 40 e 240', 'Duração mínima de 3 segundos e URL HTTPS obrigatória'],
    priority: 90
  },
  {
    subsystem: 'reel_audio_sync_scheduler',
    titlePt: 'Fila de Sincronização Áudio-Vídeo de Reels',
    summaryPt: 'Agenda tarefas de corte, compensação de latência de áudio e geração de miniaturas por prioridade.',
    pattern: 'scheduler_queue',
    entityName: 'ReelSyncJob',
    primaryFields: ['jobId', 'reelId', 'offsetMs', 'priority', 'attempts'],
    states: ['queued', 'processing', 'completed', 'failed'],
    rules: ['Offset limitado entre -5000ms e +5000ms', 'Máximo de 3 tentativas com recuo exponencial'],
    priority: 91
  },
  // Messages & Calls (High Priority)
  {
    subsystem: 'message_delivery_fsm',
    titlePt: 'Máquina de Estados de Entrega e Leitura de Mensagens',
    summaryPt: 'Garante progressão monotónica de estados de mensagem: enviada, entregue e lida em tempo real.',
    pattern: 'state_machine',
    entityName: 'MessageReceiptState',
    primaryFields: ['messageId', 'conversationId', 'senderId', 'status'],
    states: ['queued', 'sent', 'delivered', 'read', 'deleted'],
    rules: ['Estado read nunca retrocede para delivered ou sent', 'Apenas remetente ou moderador pode marcar deleted'],
    priority: 95
  },
  {
    subsystem: 'call_webrtc_signaling_fsm',
    titlePt: 'Controlador de Sessão e Sinalização de Chamadas',
    summaryPt: 'Gere estados de chamada áudio/vídeo WebRTC, toques, aceitação, reconexão e encerramento limpo.',
    pattern: 'state_machine',
    entityName: 'CallSessionState',
    primaryFields: ['callId', 'callerId', 'calleeId', 'mediaKind', 'status'],
    states: ['initiating', 'ringing', 'connected', 'reconnecting', 'ended', 'missed'],
    rules: ['Sessão ended é terminal e imutável', 'Transição para missed ocorre apenas a partir de initiating ou ringing'],
    priority: 93
  },
  {
    subsystem: 'voice_note_quota_guard',
    titlePt: 'Controlo de Quotas de Notas de Voz e Anexos',
    summaryPt: 'Limita rajadas de mensagens multimédia e valida duração máxima de notas de voz em conversas.',
    pattern: 'quota_buffer',
    entityName: 'VoiceMessageQuota',
    primaryFields: ['userId', 'conversationId', 'durationSec', 'byteSize'],
    states: ['within_quota', 'throttled', 'rejected'],
    rules: ['Notas de voz limitadas a 300 segundos', 'Respeita janela de envio por conversa'],
    priority: 90
  },
  // Communities, Organizations & Events (High Priority)
  {
    subsystem: 'community_role_matrix',
    titlePt: 'Matriz de Permissões e Cargos Comunitários',
    summaryPt: 'Avalia permissões de fundador, moderador e membro sobre anúncios, regras e moderação local.',
    pattern: 'policy_matrix',
    entityName: 'CommunityMemberPolicy',
    primaryFields: ['communityId', 'actorRole', 'targetAction', 'isSuspended'],
    states: ['permitted', 'denied_role', 'denied_suspended'],
    rules: ['Membro suspenso perde todas as permissões de escrita', 'Apenas owner ou admin altera regras da comunidade'],
    priority: 92
  },
  {
    subsystem: 'organization_verification_fsm',
    titlePt: 'Ciclo de Verificação Institucional e NIF',
    summaryPt: 'Controla estados de verificação de empresas, igrejas e movimentos desde submissão Didit até selo ativo.',
    pattern: 'state_machine',
    entityName: 'OrgVerificationWorkflow',
    primaryFields: ['organizationId', 'nif', 'paymentConfirmed', 'diditDecision'],
    states: ['unverified', 'payment_pending', 'verification_pending', 'verified', 'rejected'],
    rules: ['Selo verified exige aprovação Didit e pagamento confirmado', 'Rejeição limpa privilégios verificados'],
    priority: 89
  },
  {
    subsystem: 'event_attendance_rollup',
    titlePt: 'Agregador de Presenças e Lotação de Eventos',
    summaryPt: 'Calcula confirmações válidas, lista de espera e taxa de ocupação real de eventos comunitários.',
    pattern: 'analytics_rollup',
    entityName: 'EventAttendanceSnapshot',
    primaryFields: ['eventId', 'capacity', 'confirmedCount', 'waitlistCount', 'checkedInCount'],
    states: ['open', 'near_capacity', 'full', 'closed'],
    rules: ['Confirmados nunca ultrapassam lotação física configurada', 'Check-in validado não excede confirmados'],
    priority: 88
  },
  // Security, Moderation & AI (High Priority)
  {
    subsystem: 'moderation_strike_fsm',
    titlePt: 'Escalonamento de Penalizações e Recursos de Moderação',
    summaryPt: 'Processa alertas, suspensões temporárias, revisões de apelo e reposição de conta de forma auditável.',
    pattern: 'state_machine',
    entityName: 'ModerationCaseWorkflow',
    primaryFields: ['caseId', 'targetUserId', 'severity', 'strikeCount'],
    states: ['reported', 'triaged', 'action_applied', 'appealed', 'resolved', 'dismissed'],
    rules: ['Recurso só pode ser aberto após action_applied', 'Cada decisão exige motivo registado'],
    priority: 94
  },
  {
    subsystem: 'security_session_risk_scorer',
    titlePt: 'Avaliador Determinístico de Risco de Sessão',
    summaryPt: 'Pontua anomalias de tentativa repetida, alteração súbita de dispositivo e bloqueios preventivos.',
    pattern: 'scorer',
    entityName: 'SessionRiskSignal',
    primaryFields: ['userId', 'failedAttempts', 'newDevice', 'reportedBurst', 'verifiedAccount'],
    states: ['low_risk', 'step_up_required', 'high_risk_blocked'],
    rules: ['Tentativas falhadas consecutivas elevam risco linearmente', 'Conta verificada reduz falso positivo dentro de limites'],
    priority: 94
  },
  {
    subsystem: 'ai_moderation_router',
    titlePt: 'Roteador de Confiança para Moderação Assistida por IA',
    summaryPt: 'Classifica respostas de modelos Gemini em aprovação automática, revisão humana ou bloqueio preventivo.',
    pattern: 'policy_matrix',
    entityName: 'AiModerationDecision',
    primaryFields: ['contentId', 'toxicityScore', 'spamScore', 'confidence', 'humanOverride'],
    states: ['auto_approve', 'human_review', 'auto_hold'],
    rules: ['Baixa confiança encaminha sempre para revisão humana', 'Override humano prevalece sobre score automático'],
    priority: 90
  },
  // Digital Library & Book Reader
  {
    subsystem: 'library_isbn_catalog_validator',
    titlePt: 'Validador de Catálogo Bibliográfico e ISBN',
    summaryPt: 'Valida ISBN-10/ISBN-13, idioma, categoria editorial e integridade de ficheiros PDF na Biblioteca Digital.',
    pattern: 'validator',
    entityName: 'DigitalBookEntry',
    primaryFields: ['bookId', 'title', 'isbn', 'pageCount', 'pdfUrl'],
    states: ['draft', 'cataloged', 'published'],
    rules: ['ISBN-13 deve conter 13 dígitos com dígito verificador válido', 'PDF deve apontar para URL HTTPS segura'],
    priority: 85
  },
  {
    subsystem: 'book_reader_bookmark_rollup',
    titlePt: 'Sincronizador de Progresso e Marcadores de Leitura',
    summaryPt: 'Calcula percentagem real de leitura por capítulo/página e consolida marcadores do leitor online.',
    pattern: 'analytics_rollup',
    entityName: 'ReadingProgressMetric',
    primaryFields: ['bookId', 'userId', 'currentPage', 'totalPages', 'minutesRead'],
    states: ['not_started', 'reading', 'completed'],
    rules: ['Página atual limitada entre 0 e totalPages', 'Conclusão atingida apenas aos 100%'],
    priority: 84
  },
  // Projects, Challenges, Notifications, Profiles, Auth, Analytics, Infra, A11y, i18n, Integrations, Core
  {
    subsystem: 'project_milestone_fsm',
    titlePt: 'Gestor de Marcos e Candidaturas de Projetos',
    summaryPt: 'Controla estados de candidatura, aprovação em equipa e entrega verificável de marcos em projetos.',
    pattern: 'state_machine',
    entityName: 'ProjectMilestoneItem',
    primaryFields: ['projectId', 'milestoneId', 'ownerId', 'dueEpochMs'],
    states: ['proposed', 'in_progress', 'submitted', 'approved', 'reopened'],
    rules: ['Aprovação requer estado prévio submitted', 'Reabertura preserva histórico de submissão'],
    priority: 84
  },
  {
    subsystem: 'challenge_jury_scorer',
    titlePt: 'Pontuador Ponderado de Júri de Desafios',
    summaryPt: 'Agrega critérios de inovação, viabilidade e impacto social em Angola para classificação justa de ideias.',
    pattern: 'scorer',
    entityName: 'ChallengeEvaluation',
    primaryFields: ['submissionId', 'innovation', 'feasibility', 'socialImpact', 'execution'],
    states: ['evaluated', 'finalist', 'ineligible'],
    rules: ['Cada critério é limitado de 0 a 10', 'Média ponderada normalizada para escala 0..100'],
    priority: 83
  },
  {
    subsystem: 'notification_digest_coalescer',
    titlePt: 'Agrupador Anti-Ruído de Notificações Web Push',
    summaryPt: 'Agrupa notificações semelhantes numa janela curta para evitar sobrecarga de alertas no dispositivo.',
    pattern: 'quota_buffer',
    entityName: 'NotificationBurstItem',
    primaryFields: ['recipientId', 'groupKey', 'actorId', 'timestampMs'],
    states: ['coalesced', 'ready_dispatch', 'suppressed'],
    rules: ['Máximo de 1 envio push por grupo em janela de 60s', 'Atores duplicados na mesma janela são deduplicados'],
    priority: 86
  },
  {
    subsystem: 'profile_completeness_rollup',
    titlePt: 'Auditor de Integridade e Completude de Perfil',
    summaryPt: 'Calcula preenchimento real de biografia, avatar, província e interesses sem métricas fictícias.',
    pattern: 'analytics_rollup',
    entityName: 'ProfileCompletenessInput',
    primaryFields: ['userId', 'hasAvatar', 'hasBio', 'hasProvince', 'skillsCount'],
    states: ['incomplete', 'basic', 'complete'],
    rules: ['Cada campo obrigatório contribui com peso fixo verificável', 'Percentagem final entre 0 e 100'],
    priority: 85
  },
  {
    subsystem: 'auth_token_claims_validator',
    titlePt: 'Validador Estrito de Claims e Sessão Supabase',
    summaryPt: 'Verifica expiração temporal, UUID de utilizador e papel administrativo antes de ações sensíveis.',
    pattern: 'validator',
    entityName: 'AuthSessionClaim',
    primaryFields: ['userId', 'email', 'role', 'expiresAtSec'],
    states: ['valid', 'expired', 'invalid_claims'],
    rules: ['UUID v4 válido obrigatório', 'Rejeita sessões com expiração no passado'],
    priority: 87
  },
  {
    subsystem: 'i18n_pt_ao_formatter',
    titlePt: 'Formatador Regional e Pluralizador PT-AO',
    summaryPt: 'Normaliza datas relativas, numerais e flexões de plural em Português de Angola e Inglês.',
    pattern: 'parser',
    entityName: 'LocaleMessageSpec',
    primaryFields: ['locale', 'singular', 'plural', 'count'],
    states: ['formatted', 'fallback_pt'],
    rules: ['Count igual a 1 usa singular e restantes usam plural', 'Locale padrão é pt-AO'],
    priority: 74
  },
  {
    subsystem: 'accessibility_contrast_validator',
    titlePt: 'Verificador de Rácio de Contraste WCAG AA/AAA',
    summaryPt: 'Calcula luminância relativa e rácio de contraste entre cores hexadecimais de interface.',
    pattern: 'scorer',
    entityName: 'ColorContrastPair',
    primaryFields: ['foregroundHex', 'backgroundHex', 'largeText'],
    states: ['passes_aaa', 'passes_aa', 'fails_contrast'],
    rules: ['Texto normal exige contraste mínimo 4.5:1', 'Texto grande exige contraste mínimo 3.0:1'],
    priority: 76
  },
  {
    subsystem: 'integrations_webhook_verifier',
    titlePt: 'Normalizador e Guardião de Webhooks Externos',
    summaryPt: 'Valida janela anti-replay, idempotência por chave de evento e assinatura em integrações externas.',
    pattern: 'validator',
    entityName: 'WebhookEnvelope',
    primaryFields: ['eventId', 'provider', 'timestampSec', 'signatureHex'],
    states: ['accepted', 'duplicate_ignored', 'rejected_stale'],
    rules: ['Janela máxima de tolerância de 300 segundos', 'Eventos já vistos são sinalizados para idempotência'],
    priority: 75
  },
  {
    subsystem: 'infrastructure_circuit_breaker',
    titlePt: 'Disjuntor de Resiliência para Serviços Externos',
    summaryPt: 'Isola falhas consecutivas em serviços externos abrindo circuito temporário e permitindo meia-abertura segura.',
    pattern: 'state_machine',
    entityName: 'CircuitBreakerState',
    primaryFields: ['serviceKey', 'failureCount', 'lastFailureMs', 'cooldownMs'],
    states: ['closed', 'open', 'half_open'],
    rules: ['Abre circuito após atingir limite de falhas', 'Permite teste controlado após cooldown expirado'],
    priority: 80
  },
  // Commerce & Payments (Explicitly LOW Priority per specification)
  {
    subsystem: 'commerce_plan_eligibility_matrix',
    titlePt: 'Avaliador de Elegibilidade de Planos e Benefícios',
    summaryPt: 'Verifica limites de plano ativo sem centralizar a experiência social em monetização.',
    pattern: 'policy_matrix',
    entityName: 'PlanEntitlementContext',
    primaryFields: ['planTier', 'activeUntilMs', 'requestedQuota', 'isSuspended'],
    states: ['entitled', 'quota_exceeded', 'plan_expired'],
    rules: ['Subscrição expirada reverte para limites gratuitos padrão', 'Suspensão bloqueia benefícios pagos adicionais'],
    priority: 32
  }
];

interface DomainCatalogAxis {
  domain: EcosystemDomainKey;
  subsystems: Array<{
    slug: string;
    label: string;
    entity: string;
    fields: string[];
    states: string[];
    rules: string[];
  }>;
}

const DOMAIN_SUBSYSTEM_MATRIX: readonly DomainCatalogAxis[] = [
  {
    domain: 'feed',
    subsystems: [
      { slug: 'home_stream', label: 'Stream Principal', entity: 'HomeFeedEntry', fields: ['postId', 'authorId', 'recencyMin', 'engagement'], states: ['queued', 'ranked', 'rendered', 'hidden'], rules: ['Preserva ordem determinística por pontuação', 'Remove entradas duplicadas por ID'] },
      { slug: 'following_digest', label: 'Resumo de Seguidos', entity: 'FollowingFeedSlice', fields: ['viewerId', 'authorId', 'unreadCount', 'lastSeenMs'], states: ['fresh', 'catching_up', 'caught_up'], rules: ['Prioriza criadores não lidos recentemente', 'Respeita limite máximo por autor'] },
      { slug: 'trending_angola', label: 'Tendências Locais Angola', entity: 'TrendingTopicWindow', fields: ['topicTag', 'province', 'velocity', 'uniqueAuthors'], states: ['rising', 'peaking', 'cooling'], rules: ['Exige mínimo de autores únicos para evitar spam', 'Pondera velocidade recente sobre acumulado antigo'] },
      { slug: 'bookmark_sync', label: 'Sincronização de Guardados', entity: 'SavedFeedEntry', fields: ['userId', 'itemId', 'folderTag', 'savedAtMs'], states: ['saved', 'organized', 'removed'], rules: ['Deduplica itemId por utilizador', 'Ordena por data mais recente'] },
      { slug: 'mute_filter', label: 'Filtro de Palavras e Perfis Silenciados', entity: 'FeedMuteRule', fields: ['ownerId', 'mutedKeyword', 'mutedUserId', 'expiresAtMs'], states: ['active', 'expired', 'disabled'], rules: ['Aplica correspondência normalizada sem acentos', 'Regras expiradas não filtram'] }
    ]
  },
  {
    domain: 'posts',
    subsystems: [
      { slug: 'carousel_composer', label: 'Compositor de Carrossel Multimédia', entity: 'PostCarouselSlide', fields: ['slideIndex', 'cloudinaryId', 'aspectRatio', 'caption'], states: ['draft', 'ordered', 'published'], rules: ['Índice sequencial sem lacunas', 'Máximo de 10 slides por publicação'] },
      { slug: 'poll_engine', label: 'Motor de Sondagens em Publicações', entity: 'PostPollOption', fields: ['pollId', 'optionIndex', 'votesCount', 'closesAtMs'], states: ['open', 'closing_soon', 'closed'], rules: ['Sondagem exige 2 a 6 opções únicas', 'Votos encerram estritamente após closesAtMs'] },
      { slug: 'thread_linker', label: 'Encadeamento de Fios de Publicações', entity: 'ThreadNodeLink', fields: ['rootPostId', 'parentPostId', 'depth', 'authorId'], states: ['root', 'chained', 'locked'], rules: ['Profundidade limitada para leitura clara', 'Previne ciclos entre rootPostId e parentPostId'] },
      { slug: 'repost_attribution', label: 'Atribuição de Partilhas e Citações', entity: 'RepostAttribution', fields: ['sourcePostId', 'sharerId', 'quoteText', 'visibility'], states: ['shared', 'quoted', 'retracted'], rules: ['Preserva referência ao autor original', 'Citação respeita limite máximo de caracteres'] },
      { slug: 'comment_sorting', label: 'Ordenação de Comentários e Respostas', entity: 'PostCommentNode', fields: ['commentId', 'replyCount', 'likesCount', 'pinned'], states: ['pinned', 'top', 'collapsed'], rules: ['Comentário fixado aparece sempre em primeiro lugar', 'Empates resolvem por data descendente'] }
    ]
  },
  {
    domain: 'social',
    subsystems: [
      { slug: 'follow_requests', label: 'Gestão de Pedidos de Ligação', entity: 'FollowRequestEdge', fields: ['requesterId', 'targetId', 'mutualCount', 'createdAtMs'], states: ['pending', 'accepted', 'declined', 'blocked'], rules: ['Auto-seguimento é proibido', 'Bloqueio cancela pedidos pendentes'] },
      { slug: 'creator_discovery', label: 'Descoberta de Criadores e Inovadores', entity: 'CreatorRecommendation', fields: ['creatorId', 'province', 'topicOverlap', 'activeDays'], states: ['eligible', 'featured', 'dismissed'], rules: ['Exige atividade verificada recente', 'Diversifica províncias angolanas nas sugestões'] },
      { slug: 'mutual_circles', label: 'Círculos e Listas de Proximidade', entity: 'SocialCircleEntry', fields: ['ownerId', 'circleKey', 'memberId', 'addedAtMs'], states: ['active', 'muted', 'removed'], rules: ['Membro único por círculo', 'Lista respeita teto operacional de membros'] },
      { slug: 'mention_routing', label: 'Roteamento de Menções Sociais', entity: 'MentionDispatchTarget', fields: ['sourceId', 'mentionedHandle', 'canNotify', 'depth'], states: ['resolved', 'suppressed_privacy', 'invalid_handle'], rules: ['Respeita preferências de privacidade do mencionado', 'Limita menções em massa por publicação'] },
      { slug: 'province_directory', label: 'Diretório Regional das 21 Províncias', entity: 'ProvinceHubIndex', fields: ['provinceCode', 'activeCreators', 'eventsCount', 'communitiesCount'], states: ['indexed', 'highlighted'], rules: ['Código de província validado contra lista oficial de Angola', 'Contagens devem ser inteiros não negativos'] }
    ]
  },
  {
    domain: 'reels',
    subsystems: [
      { slug: 'vertical_prefetch', label: 'Pré-Carregamento Inteligente de Reels', entity: 'ReelPrefetchWindow', fields: ['currentIndex', 'bufferAhead', 'networkTier', 'bytesBudget'], states: ['idle', 'prefetching', 'throttled'], rules: ['Adapta janela de pré-carga à poupança de dados móveis', 'Limita memória simultânea de vídeos'] },
      { slug: 'duet_stitch_policy', label: 'Política de Duetos e Remixes', entity: 'ReelRemixPermission', fields: ['sourceReelId', 'creatorPolicy', 'requesterBlocked', 'audioCleared'], states: ['remix_allowed', 'audio_restricted', 'remix_denied'], rules: ['Bloqueio ou áudio restrito impede remix', 'Atribuição original é obrigatória'] },
      { slug: 'caption_timing', label: 'Sincronização de Legendas em Reels', entity: 'ReelCaptionCue', fields: ['startMs', 'endMs', 'text', 'trackLang'], states: ['valid', 'overlap_adjusted', 'rejected'], rules: ['endMs estritamente maior que startMs', 'Texto sanitizado sem tags inseguras'] },
      { slug: 'loop_analytics', label: 'Medidor de Repetição e Partilha', entity: 'ReelLoopMetric', fields: ['reelId', 'playStarts', 'fullLoops', 'savesCount'], states: ['recording', 'aggregated'], rules: ['Taxa de loop calculada por playStarts > 0', 'Impede contagens negativas'] }
    ]
  },
  {
    domain: 'videos',
    subsystems: [
      { slug: 'cloudinary_preset', label: 'Construtor de Transformações Cloudinary', entity: 'VideoTransformProfile', fields: ['publicId', 'maxWidth', 'qualityMode', 'format'], states: ['configured', 'low_data', 'hd_ready'], rules: ['Usa apenas formato auto/mp4 e qualidade limitada', 'Rejeita publicId com travessia de caminho'] },
      { slug: 'poster_frame_picker', label: 'Seletor de Fotograma de Capa', entity: 'VideoPosterFrame', fields: ['videoDurationSec', 'offsetSec', 'width', 'height'], states: ['selected', 'fallback_start'], rules: ['offsetSec limitado ao intervalo [0, videoDurationSec]', 'Mantém proporção válida'] },
      { slug: 'chunk_upload_tracker', label: 'Rastreador de Carregamento por Partes', entity: 'VideoUploadChunkState', fields: ['uploadId', 'totalParts', 'completedParts', 'totalBytes'], states: ['uploading', 'assembling', 'completed', 'aborted'], rules: ['Partes completadas são únicas e dentro de 1..totalParts', 'Aborta se exceder tamanho máximo'] },
      { slug: 'chapter_markers', label: 'Marcadores de Capítulos de Vídeo', entity: 'VideoChapterCue', fields: ['title', 'startSec', 'endSec', 'index'], states: ['ordered', 'invalid_range'], rules: ['Capítulos ordenados monotonicamente sem sobreposição', 'Título obrigatório não vazio'] }
    ]
  },
  {
    domain: 'music',
    subsystems: [
      { slug: 'beat_grid_quantizer', label: 'Quantizador de Compasso e BPM', entity: 'BeatGridMeasure', fields: ['bpm', 'timeSignature', 'offsetMs', 'bars'], states: ['aligned', 'drifted'], rules: ['BPM entre 40 e 240', 'Intervalo de batida calculado exatamente em ms'] },
      { slug: 'lrc_lyrics_parser', label: 'Analisador de Letras Sincronizadas LRC', entity: 'LrcLyricLine', fields: ['timestampMs', 'lyricLine', 'sectionTag'], states: ['parsed', 'sorted', 'empty_ignored'], rules: ['Converte etiquetas [mm:ss.xx] para milissegundos', 'Ordena versos cronologicamente'] },
      { slug: 'playlist_queue_manager', label: 'Gestor de Fila e Aleatoriedade Musical', entity: 'MusicQueueTrack', fields: ['trackId', 'position', 'durationSec', 'repeatMode'], states: ['queued', 'playing', 'played'], rules: ['Previne duplicados na fila imediata', 'Suporta repeat none, one e all'] },
      { slug: 'waveform_normalizer', label: 'Normalizador de Picos de Onda Sonora', entity: 'AudioWaveformSample', fields: ['bucketCount', 'peakAmplitude', 'rmsDb'], states: ['normalized', 'clipped_guarded'], rules: ['Normaliza amplitudes entre 0 e 1', 'Limita quantidade de barras de visualização'] }
    ]
  },
  {
    domain: 'messages',
    subsystems: [
      { slug: 'thread_unread_counter', label: 'Contador de Mensagens Não Lidas', entity: 'ConversationUnreadState', fields: ['conversationId', 'lastReadAtMs', 'incomingCount', 'muted'], states: ['unread', 'clear', 'muted_unread'], rules: ['Mensagens próprias não incrementam não lidas', 'Leitura limpa contador atomicamente'] },
      { slug: 'typing_presence_window', label: 'Janela de Estado A Escrever', entity: 'TypingPresenceEntry', fields: ['conversationId', 'userId', 'expiresAtMs'], states: ['typing', 'expired'], rules: ['Indicador expira automaticamente após 5 segundos', 'Ignora eventos expirados'] },
      { slug: 'dm_privacy_gate', label: 'Portão de Privacidade de Mensagens Diretas', entity: 'DmEligibilityCheck', fields: ['senderId', 'recipientPolicy', 'isBlocked', 'shareCommunity'], states: ['open', 'request_folder', 'blocked'], rules: ['Bloqueio impede envio', 'Modo apenas seguidores encaminha desconhecidos para pedidos'] },
      { slug: 'attachment_sanitizer', label: 'Guardião de Anexos de Conversa', entity: 'ChatAttachmentMeta', fields: ['kind', 'url', 'mimeType', 'sizeBytes'], states: ['allowed', 'rejected_type', 'rejected_size'], rules: ['Bloqueia executáveis e scripts', 'Exige URL HTTPS Cloudinary ou storage verificado'] }
    ]
  },
  {
    domain: 'calls',
    subsystems: [
      { slug: 'ice_candidate_filter', label: 'Filtro e Validador de Candidatos ICE', entity: 'RtcIceCandidateInfo', fields: ['foundation', 'protocol', 'port', 'candidateType'], states: ['valid', 'rejected'], rules: ['Porta válida entre 1 e 65535', 'Protocolo apenas udp ou tcp'] },
      { slug: 'room_participant_cap', label: 'Controlador de Participantes em Sala', entity: 'CallRoomParticipant', fields: ['roomId', 'userId', 'audioEnabled', 'videoEnabled'], states: ['admitted', 'waitlisted', 'removed'], rules: ['Respeita limite máximo simultâneo da sala', 'Garante unicidade por userId'] },
      { slug: 'mos_quality_estimator', label: 'Estimador de Qualidade MOS da Chamada', entity: 'CallNetworkTelemetry', fields: ['rttMs', 'jitterMs', 'packetLossPct'], states: ['excellent', 'fair', 'degraded'], rules: ['Calcula R-factor determinístico no intervalo 1.0..4.5', 'Sinaliza degradação acima de 5% de perda'] },
      { slug: 'heartbeat_timeout_guard', label: 'Vigia de Batimento e Queda de Ligação', entity: 'CallHeartbeatRecord', fields: ['participantId', 'lastPingMs', 'timeoutMs'], states: ['alive', 'stale', 'disconnected'], rules: ['Marca stale após metade do timeout', 'Desliga sessão limpa ao ultrapassar timeoutMs'] }
    ]
  },
  {
    domain: 'communities',
    subsystems: [
      { slug: 'rule_slug_registry', label: 'Registo Estruturado de Regras Comunitárias', entity: 'CommunityRuleItem', fields: ['ruleIndex', 'title', 'severity', 'description'], states: ['active', 'archived'], rules: ['Numeração sequencial única', 'Título obrigatório entre 3 e 120 caracteres'] },
      { slug: 'join_screening_fsm', label: 'Fluxo de Admissão em Comunidades Privadas', entity: 'CommunityJoinApplication', fields: ['communityId', 'applicantId', 'answersCount', 'reviewerId'], states: ['pending', 'approved', 'declined', 'withdrawn'], rules: ['Aprovação ou recusa requer reviewerId', 'Candidato pode retirar pedido apenas em pending'] },
      { slug: 'announcement_pin_guard', label: 'Gestor de Anúncios Fixados', entity: 'CommunityAnnouncementPin', fields: ['announcementId', 'pinnedOrder', 'expiresAtMs'], states: ['pinned', 'expired', 'unpinned'], rules: ['Máximo de 3 anúncios fixados em simultâneo', 'Anúncio expirado liberta vaga automaticamente'] },
      { slug: 'slow_mode_throttle', label: 'Modo Lento em Discussões Comunitárias', entity: 'SlowModeWindow', fields: ['communityId', 'userId', 'cooldownSec', 'lastPostMs'], states: ['allowed', 'cooldown_active'], rules: ['Bloqueia novas mensagens antes de cooldownSec', 'Moderadores podem estar isentos por política'] }
    ]
  },
  {
    domain: 'organizations',
    subsystems: [
      { slug: 'member_invite_lifecycle', label: 'Ciclo de Convites Institucionais', entity: 'OrgMemberInvite', fields: ['orgId', 'inviteeEmail', 'assignedRole', 'expiresAtMs'], states: ['sent', 'accepted', 'expired', 'revoked'], rules: ['Convite expirado não pode ser aceite', 'Cargo atribuído validado contra papéis institucionais'] },
      { slug: 'document_archive_acl', label: 'Controlo de Acesso a Documentos Oficiais', entity: 'OrgDocumentPolicy', fields: ['documentId', 'visibility', 'viewerRole', 'verifiedOnly'], states: ['accessible', 'restricted_members', 'restricted_admins'], rules: ['Documentos internos exigem vínculo ativo na organização', 'Atas confidenciais restritas a direção/admin'] },
      { slug: 'official_bulletin_queue', label: 'Fila de Comunicados Oficiais', entity: 'OrgBulletinItem', fields: ['orgId', 'bulletinId', 'priority', 'publishedAtMs'], states: ['draft', 'approved', 'broadcasted'], rules: ['Comunicado oficial exige aprovação de representante', 'Ordena boletins por prioridade e data'] },
      { slug: 'angola_nif_validator', label: 'Validador de NIF e Registo Institucional', entity: 'OrganizationFiscalId', fields: ['nif', 'entityType', 'province'], states: ['valid', 'invalid_format'], rules: ['NIF angolano validado em 9 ou 10 dígitos ou alfanumérico institucional', 'Normaliza espaços e maiúsculas'] }
    ]
  },
  {
    domain: 'events',
    subsystems: [
      { slug: 'rsvp_capacity_guard', label: 'Gestor de Inscrições e Lista de Espera', entity: 'EventRsvpTicket', fields: ['eventId', 'userId', 'seatsRequested', 'capacityRemaining'], states: ['confirmed', 'waitlisted', 'cancelled'], rules: ['Lugares solicitados positivos e limitados por reserva', 'Cancelamento promove o primeiro da lista de espera'] },
      { slug: 'schedule_conflict_detector', label: 'Detetor de Conflitos de Agenda', entity: 'EventTimeSlot', fields: ['eventId', 'startMs', 'endMs', 'timezone'], states: ['available', 'overlaps'], rules: ['endMs deve ser posterior a startMs', 'Deteta interseções entre intervalos na agenda do utilizador'] },
      { slug: 'checkin_badge_verifier', label: 'Verificador de Presença no Local', entity: 'EventCheckInPass', fields: ['ticketCode', 'eventId', 'checkedInAtMs'], states: ['valid_checkin', 'already_used', 'invalid_code'], rules: ['Impede dupla validação do mesmo bilhete', 'Valida formato do código'] }
    ]
  },
  {
    domain: 'security',
    subsystems: [
      { slug: 'password_entropy_guard', label: 'Avaliador de Robustez de Palavra-Passe', entity: 'PasswordStrengthReport', fields: ['length', 'hasUpper', 'hasDigit', 'hasSymbol'], states: ['weak', 'acceptable', 'strong'], rules: ['Comprimento mínimo estrito de 8 caracteres', 'Penaliza sequências triviais repetitivas'] },
      { slug: 'url_ssrf_allowlist', label: 'Guardião de URLs Contra Redirecionamentos Inseguros', entity: 'OutboundUrlCheck', fields: ['rawUrl', 'hostname', 'protocol'], states: ['safe_https', 'blocked_private_ip', 'blocked_protocol'], rules: ['Permite apenas HTTPS', 'Bloqueia localhost, endereços privados RFC1918 e javascript:'] },
      { slug: 'block_list_enforcement', label: 'Aplicação Transversal de Bloqueios', entity: 'UserBlockMatrix', fields: ['actorId', 'targetId', 'blockedPairsCount'], states: ['clear', 'blocked'], rules: ['Bloqueio é bidirecional para visibilidade e mensagens', 'Auto-bloqueio rejeitado'] },
      { slug: 'audit_log_redactor', label: 'Redator de Segredos em Registos Técnicos', entity: 'LogRedactionSample', fields: ['rawPayload', 'redactedKeysCount'], states: ['raw', 'sanitized', 'redacted'], rules: ['Mascara tokens JWT, chaves API e palavras-passe antes de registar', 'Preserva chaves estruturais sem expor segredos'] }
    ]
  },
  {
    domain: 'moderation',
    subsystems: [
      { slug: 'report_dedup_queue', label: 'Deduplicador de Denúncias por Alvo', entity: 'ModerationReportKey', fields: ['reporterId', 'targetType', 'targetId', 'reasonCode'], states: ['opened', 'duplicate_suppressed', 'escalated'], rules: ['Um utilizador não cria denúncias repetidas para o mesmo alvo aberto', 'Múltiplos denunciantes elevam prioridade da fila'] },
      { slug: 'keyword_risk_scanner', label: 'Classificador Léxico de Risco Preventivo', entity: 'ContentTextSample', fields: ['text', 'matchedTermsCount', 'severityScore'], states: ['clean', 'flagged_review', 'high_severity'], rules: ['Normaliza unicode e pontuação disfarçada', 'Calcula pontuação objetiva por gravidade'] },
      { slug: 'appeal_sla_tracker', label: 'Controlador de Prazo de Recursos de Moderação', entity: 'ModerationAppealTicket', fields: ['appealId', 'submittedAtMs', 'slaHours', 'status'], states: ['pending', 'within_sla', 'overdue', 'decided'], rules: ['Marca overdue quando ultrapassa slaHours', 'Encerramento limpa fila pendente'] },
      { slug: 'cooldown_penalty_calc', label: 'Calculadora de Suspensão Progressiva', entity: 'StrikePenaltyInput', fields: ['priorStrikes', 'severityLevel'], states: ['warning', 'temp_mute', 'suspended'], rules: ['Escala duração em horas conforme reincidência verificada', 'Nunca aplica sanção sem motivo'] }
    ]
  },
  {
    domain: 'ai',
    subsystems: [
      { slug: 'gemini_context_window', label: 'Empacotador de Contexto para Gemini', entity: 'AiContextMessage', fields: ['role', 'content', 'priority', 'estimatedTokens'], states: ['included', 'trimmed'], rules: ['Garante mensagens de sistema preservadas primeiro', 'Respeita teto de orçamento de tokens'] },
      { slug: 'summary_quality_guard', label: 'Validador de Resumos e Recomendações IA', entity: 'AiSummaryOutput', fields: ['text', 'sourceLength', 'maxRatio'], states: ['accepted', 'too_verbose', 'empty_rejected'], rules: ['Rejeita saídas vazias ou alucinações fora do tamanho esperado', 'Limpa caracteres de controlo'] },
      { slug: 'embedding_batch_planner', label: 'Agrupador de Lotes de Vetorização', entity: 'EmbeddingWorkItem', fields: ['docId', 'textLength', 'domain'], states: ['batched', 'oversized_split'], rules: ['Limita cada lote ao máximo de itens e caracteres da API', 'Mantém mapeamento fiel de IDs'] }
    ]
  },
  {
    domain: 'digital_library',
    subsystems: [
      { slug: 'chapter_ordering_validator', label: 'Validador de Sequência de Capítulos', entity: 'BookChapterRecord', fields: ['chapterNumber', 'title', 'wordCount'], states: ['valid', 'gap_detected'], rules: ['Capítulos numerados a partir de 1 sem duplicados', 'Calcula tempo estimado de leitura real'] },
      { slug: 'book_rating_aggregator', label: 'Agregador Ponderado de Avaliações de Livros', entity: 'BookReviewRating', fields: ['bookId', 'stars', 'verifiedReader'], states: ['counted', 'rejected_range'], rules: ['Aceita apenas classificações inteiras de 1 a 5 estrelas', 'Calcula média arredondada e distribuição'] },
      { slug: 'author_royalty_ledger', label: 'Registo Transparente de Leituras de Autor', entity: 'BookReadSession', fields: ['bookId', 'readerId', 'pagesRead', 'qualified'], states: ['qualified', 'too_short'], rules: ['Contabiliza apenas sessões acima do limiar mínimo de páginas', 'Preveni contagem repetida simultânea'] }
    ]
  },
  {
    domain: 'book_reader',
    subsystems: [
      { slug: 'pagination_layout_calc', label: 'Calculador de Paginação Dinâmica do Leitor', entity: 'ReaderViewportSpec', fields: ['totalChars', 'charsPerLine', 'linesPerPage'], states: ['calculating', 'paginated', 'overflow'], rules: ['Calcula número exato de páginas sem divisão por zero', 'Mapeia índice de página para intervalo de texto'] },
      { slug: 'highlight_range_guard', label: 'Validador de Sublinhados e Notas Pessoais', entity: 'ReaderHighlightAnchor', fields: ['chapterId', 'startOffset', 'endOffset', 'note'], states: ['saved', 'invalid_offsets'], rules: ['endOffset estritamente maior que startOffset', 'Limita tamanho de nota pessoal'] },
      { slug: 'offline_chapter_cache_plan', label: 'Planeador de Leitura Offline por Capítulos', entity: 'OfflineChapterManifest', fields: ['chapterId', 'byteSize', 'priority'], states: ['pinned', 'evicted'], rules: ['Respeita quota máxima configurada em megabytes', 'Mantém capítulo atual e próximo prioritários'] }
    ]
  },
  {
    domain: 'projects',
    subsystems: [
      { slug: 'application_dedup_guard', label: 'Guarda Anti-Duplicação de Candidaturas', entity: 'ProjectApplicationKey', fields: ['projectId', 'applicantId', 'roleSlug'], states: ['eligible', 'duplicate_blocked'], rules: ['Impede segunda candidatura ativa para o mesmo projeto', 'Valida papel pretendido'] },
      { slug: 'kanban_column_transition', label: 'Controlador de Fluxo Kanban de Tarefas', entity: 'ProjectTaskCard', fields: ['taskId', 'column', 'assigneeId', 'wipLimit'], states: ['backlog', 'doing', 'review', 'done'], rules: ['Respeita limite WIP da coluna doing', 'Conclusão exige passagem ou revisão válida'] }
    ]
  },
  {
    domain: 'challenges',
    subsystems: [
      { slug: 'submission_deadline_guard', label: 'Controlador de Prazos de Submissão de Ideias', entity: 'ChallengeSubmissionWindow', fields: ['challengeId', 'submittedAtMs', 'opensAtMs', 'closesAtMs'], states: ['accepted_on_time', 'not_open_yet', 'deadline_passed'], rules: ['Rejeita submissões antes da abertura ou após fecho', 'Regista diferença temporal exata'] },
      { slug: 'team_roster_validator', label: 'Validador de Equipa Participante em Desafios', entity: 'ChallengeTeamRoster', fields: ['teamId', 'memberIds', 'maxMembers'], states: ['valid_team', 'oversized', 'duplicate_member'], rules: ['Remove ou sinaliza membros duplicados', 'Respeita limite máximo por desafio'] }
    ]
  },
  {
    domain: 'notifications',
    subsystems: [
      { slug: 'quiet_hours_evaluator', label: 'Avaliador de Horário Silencioso Fuso Angola', entity: 'QuietHoursSchedule', fields: ['hourLocalWat', 'quietStart', 'quietEnd', 'urgent'], states: ['deliver_now', 'defer_quiet_hours'], rules: ['Suporta janelas noturnas que cruzam a meia-noite (ex: 22h..07h)', 'Alertas críticos de segurança ignoram silêncio'] },
      { slug: 'web_push_payload_shaper', label: 'Formatador Seguro de Payloads Web Push', entity: 'PushNotificationDraft', fields: ['title', 'body', 'targetRoute', 'badgeCount'], states: ['ready', 'truncated'], rules: ['Garante rotas internas começando por /', 'Trunca título e corpo dentro do limite Web Push'] }
    ]
  },
  {
    domain: 'profiles',
    subsystems: [
      { slug: 'username_handle_normalizer', label: 'Normalizador de Identificadores de Perfil (@handle)', entity: 'ProfileHandleCandidate', fields: ['rawHandle'], states: ['available_syntax', 'reserved_blocked', 'invalid_syntax'], rules: ['Apenas letras minúsculas, números e underscore (3..30)', 'Bloqueia nomes reservados do sistema como admin ou suporte'] },
      { slug: 'badge_expiry_evaluator', label: 'Verificador de Vigência de Selo Verificado', entity: 'VerifiedBadgeRecord', fields: ['isVerified', 'verifiedUntilMs', 'nowMs'], states: ['badge_active', 'badge_expired', 'unverified'], rules: ['Selo só é ativo se verifiedUntilMs > nowMs', 'Sinaliza expiração automática sem acesso direto à BD'] }
    ]
  },
  {
    domain: 'auth',
    subsystems: [
      { slug: 'otp_rate_window', label: 'Limitador de Pedidos de Recuperação e OTP', entity: 'AuthOtpAttempt', fields: ['accountKey', 'attemptCount', 'windowStartMs'], states: ['allowed', 'locked_cooldown'], rules: ['Bloqueia após excesso de tentativas na janela', 'Calcula tempo restante de espera'] },
      { slug: 'redirect_origin_guard', label: 'Validador de Origens Seguras Pós-Login', entity: 'PostLoginRedirect', fields: ['nextPath'], states: ['safe_internal', 'fallback_root'], rules: ['Aceita apenas caminhos relativos internos sem //', 'Previne open-redirect malicioso'] }
    ]
  },
  {
    domain: 'analytics',
    subsystems: [
      { slug: 'retention_cohort_calc', label: 'Calculadora de Coortes Reais de Retenção', entity: 'CohortRetentionBucket', fields: ['cohortSize', 'retainedUsers', 'dayOffset'], states: ['collecting', 'computed', 'archived'], rules: ['Retenção em % calculada sobre cohortSize > 0', 'Impede retenção superior a 100%'] },
      { slug: 'funnel_dropoff_rollup', label: 'Medidor de Conversão por Etapas Reais', entity: 'FunnelStageMetric', fields: ['stageName', 'enteredCount', 'completedCount'], states: ['healthy', 'bottleneck'], rules: ['completedCount limitado a enteredCount', 'Identifica etapa de maior perda'] }
    ]
  },
  {
    domain: 'infrastructure',
    subsystems: [
      { slug: 'catalog_dependency_dag', label: 'Verificador Acíclico de Dependências Modulares', entity: 'ModuleDependencyEdge', fields: ['fromKey', 'toKey', 'dependencyType'], states: ['acyclic_ok', 'cycle_detected'], rules: ['Deteta dependências circulares via busca em profundidade', 'Impede auto-dependência'] },
      { slug: 'retry_backoff_planner', label: 'Planeador de Recuo Exponencial com Jitter', entity: 'RetryAttemptPolicy', fields: ['attempt', 'baseDelayMs', 'maxDelayMs'], states: ['retry_scheduled', 'exhausted'], rules: ['Crescimento exponencial limitado a maxDelayMs', 'Rejeita tentativas negativas'] }
    ]
  },
  {
    domain: 'accessibility',
    subsystems: [
      { slug: 'keyboard_focus_trap', label: 'Gestor de Ordem de Foco por Teclado', entity: 'FocusableElementItem', fields: ['id', 'tabIndex', 'disabled', 'visible'], states: ['focusable', 'skipped'], rules: ['Ignora elementos ocultos ou desativados', 'Ordena tabIndex positivo antes de 0'] },
      { slug: 'aria_live_announcer', label: 'Fila de Anúncios para Leitores de Ecrã', entity: 'AriaLiveMessage', fields: ['message', 'politeness', 'dedupKey'], states: ['queued', 'deduplicated'], rules: ['Normaliza mensagens para polite ou assertive', 'Evita repetição imediata do mesmo anúncio'] }
    ]
  },
  {
    domain: 'i18n',
    subsystems: [
      { slug: 'locale_currency_number', label: 'Formatador Numérico e Métrico Regional', entity: 'RegionalNumberFormat', fields: ['value', 'locale', 'decimals'], states: ['raw', 'formatted', 'fallback'], rules: ['Suporta pt-AO e en-US de forma determinística', 'Rejeita valores NaN ou infinitos'] },
      { slug: 'translation_key_auditor', label: 'Auditor de Chaves de Tradução em Falta', entity: 'TranslationParityCheck', fields: ['baseKeys', 'targetKeys'], states: ['complete_parity', 'missing_keys'], rules: ['Identifica chaves presentes em pt e ausentes em en ou vice-versa', 'Garante integridade antes do build'] }
    ]
  },
  {
    domain: 'integrations',
    subsystems: [
      { slug: 'didit_decision_mapper', label: 'Mapeador Oficial de Decisões Didit v3', entity: 'DiditWebhookDecision', fields: ['rawDecision', 'paymentStatus'], states: ['approved', 'verification_pending', 'in_review', 'rejected', 'subscription_expired'], rules: ['Aprovação final exige Didit approved e pagamento pago', 'Mapeia todos os estados oficiais sem ambiguidade'] },
      { slug: 'google_drive_mime_filter', label: 'Filtro de Ficheiros Seguros do Google Drive', entity: 'DriveImportedFile', fields: ['fileId', 'mimeType', 'sizeBytes'], states: ['allowed', 'unsupported_mime'], rules: ['Aceita apenas PDF, documentos e imagens permitidas', 'Valida tamanho máximo de importação'] }
    ]
  },
  {
    domain: 'core',
    subsystems: [
      { slug: 'route_guard_resolver', label: 'Resolvedor de Acesso e Guardas de Rota', entity: 'AppRouteAccessInput', fields: ['routePath', 'isAuthenticated', 'isAdmin', 'requiresAuth'], states: ['allow', 'redirect_login', 'redirect_home'], rules: ['Rotas admin exigem sessão autenticada e papel admin', 'Rotas protegidas redirecionam anónimos para /login'] },
      { slug: 'app_health_selfcheck', label: 'Verificador de Integridade de Configuração Base', entity: 'RuntimeConfigProbe', fields: ['supabaseUrl', 'cloudinaryCloud', 'appVersion'], states: ['healthy', 'degraded_config'], rules: ['Valida URL HTTPS do Supabase e identificador não vazio', 'Nunca expõe tokens secretos no diagnóstico'] }
    ]
  },
  {
    domain: 'commerce',
    subsystems: [
      { slug: 'subscription_tier_window', label: 'Calculadora de Vigência de Subscrição', entity: 'SubscriptionPeriodInput', fields: ['startedAtMs', 'durationDays', 'nowMs'], states: ['active', 'expiring_soon', 'expired'], rules: ['Calcula dias restantes com precisão diária', 'Sinaliza expiração nos últimos 5 dias'] }
    ]
  },
  {
    domain: 'payments',
    subsystems: [
      { slug: 'mc_express_ref_validator', label: 'Validador de Referência de Pagamento Angola', entity: 'PaymentReferenceInput', fields: ['entityCode', 'referenceDigits', 'amountAoa'], states: ['valid_ref', 'invalid_ref'], rules: ['Referência de 9 dígitos e entidade de 5 dígitos', 'Montante positivo em Kwanzas'] }
    ]
  }
];

const OPERATIONAL_FACETS: readonly {
  facetSlug: string;
  facetLabel: string;
  pattern: FeaturePattern;
  ruleSuffix: string;
}[] = [
  {
    facetSlug: 'validation',
    facetLabel: 'Validação Estrita',
    pattern: 'validator',
    ruleSuffix: 'Validação estrutural e rejeição segura de entradas inválidas'
  },
  {
    facetSlug: 'lifecycle',
    facetLabel: 'Ciclo de Estados',
    pattern: 'state_machine',
    ruleSuffix: 'Transições auditáveis de estado sem regressões inválidas'
  },
  {
    facetSlug: 'ranking',
    facetLabel: 'Pontuação e Prioridade',
    pattern: 'scorer',
    ruleSuffix: 'Pontuação determinística baseada em sinais reais'
  },
  {
    facetSlug: 'quota',
    facetLabel: 'Quotas e Anti-Abuso',
    pattern: 'quota_buffer',
    ruleSuffix: 'Controlo de capacidade e janela anti-rajada'
  },
  {
    facetSlug: 'policy',
    facetLabel: 'Políticas de Acesso',
    pattern: 'policy_matrix',
    ruleSuffix: 'Matriz de permissões e privacidade verificável'
  },
  {
    facetSlug: 'parser',
    facetLabel: 'Normalização e Análise',
    pattern: 'parser',
    ruleSuffix: 'Normalização determinística de formato e protocolo'
  },
  {
    facetSlug: 'scheduler',
    facetLabel: 'Fila e Agendamento',
    pattern: 'scheduler_queue',
    ruleSuffix: 'Agendamento priorizado e controlo de tentativas'
  },
  {
    facetSlug: 'rollup',
    facetLabel: 'Agregação de Métricas',
    pattern: 'analytics_rollup',
    ruleSuffix: 'Consolidação matemática de contadores reais'
  }
];

const VERTICAL_PARTITIONS: readonly {
  partitionSlug: string;
  partitionLabel: string;
}[] = [
  { partitionSlug: 'core_engine', partitionLabel: 'Núcleo Base' },
  { partitionSlug: 'luanda_hub', partitionLabel: 'Perfil Regional Luanda' },
  { partitionSlug: 'provincial_sync', partitionLabel: 'Sincronização Provincial' },
  { partitionSlug: 'mobile_low_data', partitionLabel: 'Otimização Rede Móvel' },
  { partitionSlug: 'realtime_stream', partitionLabel: 'Fluxo em Tempo Real' },
  { partitionSlug: 'offline_cache', partitionLabel: 'Resiliência Offline' },
  { partitionSlug: 'audit_trail', partitionLabel: 'Trilho de Auditoria' },
  { partitionSlug: 'accessibility_bridge', partitionLabel: 'Ponte de Acessibilidade' },
  { partitionSlug: 'moderation_guard', partitionLabel: 'Escudo de Moderação' },
  { partitionSlug: 'discovery_index', partitionLabel: 'Índice de Descoberta' },
  { partitionSlug: 'batch_worker', partitionLabel: 'Processamento em Lote' },
  { partitionSlug: 'edge_contract', partitionLabel: 'Contrato Edge API' },
  { partitionSlug: 'creator_studio', partitionLabel: 'Estúdio de Criadores' },
  { partitionSlug: 'community_governance', partitionLabel: 'Governação Comunitária' },
  { partitionSlug: 'institutional_portal', partitionLabel: 'Portal Institucional' },
  { partitionSlug: 'academic_campus', partitionLabel: 'Ecossistema Académico' },
  { partitionSlug: 'civic_transparency', partitionLabel: 'Transparência Cívica' },
  { partitionSlug: 'telemetry_health', partitionLabel: 'Integridade Operacional' },
  { partitionSlug: 'archive_snapshot', partitionLabel: 'Arquivo Histórico' },
  { partitionSlug: 'federated_sync', partitionLabel: 'Sincronização Distribuída' }
];

const EXPANSION_SEGMENTS = [
  'v1', 'v2', 'stage_a', 'stage_b', 'tier_1', 'tier_2', 'lane_alpha', 'lane_beta',
  'shard_north', 'shard_south', 'shard_center', 'shard_east', 'cluster_1', 'cluster_2',
  'slot_fast', 'slot_safe', 'gate_primary', 'gate_secondary', 'pipe_ingest', 'pipe_query',
  'pipe_dispatch', 'pipe_verify', 'zone_public', 'zone_members', 'zone_curated', 'zone_verified'
];

function getSupabaseDomain(domain: EcosystemDomainKey) {
  return ECOSYSTEM_30_DOMAINS.find((d) => d.key === domain)?.supabaseDomain || 'other';
}

function normalizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeKeyPart(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Constrói uma fila ordenada por prioridade real de domínio, começando pelas
 * especificações base de alta densidade e avançando de forma determinística
 * sem colisões nem duplicados.
 */
export function getOrderedInitialBlueprints(): PlannedModuleCandidate[] {
  const orderedCore = [...CORE_DOMAIN_TEMPLATES].sort((a, b) => b.priority - a.priority);
  const candidates: PlannedModuleCandidate[] = [];
  let cursor = 0;

  // Map each template to its matching ecosystem domain
  const resolveDomainFromSubsystem = (sub: string): EcosystemDomainKey => {
    if (sub.startsWith('timeline') || sub.startsWith('story')) return 'feed';
    if (sub.startsWith('post_')) return 'posts';
    if (sub.startsWith('social_')) return 'social';
    if (sub.startsWith('reel_')) return 'reels';
    if (sub.startsWith('video_')) return 'videos';
    if (sub.startsWith('music_')) return 'music';
    if (sub.startsWith('message_') || sub.startsWith('voice_')) return 'messages';
    if (sub.startsWith('call_')) return 'calls';
    if (sub.startsWith('community_')) return 'communities';
    if (sub.startsWith('organization_')) return 'organizations';
    if (sub.startsWith('event_')) return 'events';
    if (sub.startsWith('moderation_')) return 'moderation';
    if (sub.startsWith('security_')) return 'security';
    if (sub.startsWith('ai_')) return 'ai';
    if (sub.startsWith('library_')) return 'digital_library';
    if (sub.startsWith('book_reader_')) return 'book_reader';
    if (sub.startsWith('project_')) return 'projects';
    if (sub.startsWith('challenge_')) return 'challenges';
    if (sub.startsWith('notification_')) return 'notifications';
    if (sub.startsWith('profile_')) return 'profiles';
    if (sub.startsWith('auth_')) return 'auth';
    if (sub.startsWith('i18n_')) return 'i18n';
    if (sub.startsWith('accessibility_')) return 'accessibility';
    if (sub.startsWith('integrations_')) return 'integrations';
    if (sub.startsWith('infrastructure_')) return 'infrastructure';
    if (sub.startsWith('commerce_')) return 'commerce';
    return 'core';
  };

  for (const tpl of orderedCore) {
    const domain = resolveDomainFromSubsystem(tpl.subsystem);
    const slug = normalizeSlug(tpl.subsystem);
    const key = `${domain}.${normalizeKeyPart(tpl.subsystem)}`;
    candidates.push({
      cursorIndex: cursor++,
      domain,
      supabaseDomain: getSupabaseDomain(domain),
      moduleSlug: slug,
      module_key: key,
      name: tpl.titlePt,
      description: tpl.summaryPt,
      version: '1.0.0',
      status: 'active',
      pattern: tpl.pattern,
      entityName: tpl.entityName,
      primaryFields: tpl.primaryFields,
      states: tpl.states,
      rules: tpl.rules,
      priority: tpl.priority
    });
  }

  // Layer 2: Priority-sorted domain subsystems x operational facets x vertical partitions
  const sortedAxes = [...DOMAIN_SUBSYSTEM_MATRIX].sort(
    (a, b) => (DOMAIN_PRIORITY_WEIGHTS[b.domain] ?? 50) - (DOMAIN_PRIORITY_WEIGHTS[a.domain] ?? 50)
  );

  for (const partition of VERTICAL_PARTITIONS) {
    for (const axis of sortedAxes) {
      for (const sub of axis.subsystems) {
        for (const facet of OPERATIONAL_FACETS) {
          const slug = normalizeSlug(`${sub.slug}-${facet.facetSlug}-${partition.partitionSlug}`);
          const moduleKey = `${axis.domain}.${normalizeKeyPart(sub.slug)}_${normalizeKeyPart(facet.facetSlug)}_${normalizeKeyPart(partition.partitionSlug)}`;
          candidates.push({
            cursorIndex: cursor++,
            domain: axis.domain,
            supabaseDomain: getSupabaseDomain(axis.domain),
            moduleSlug: slug,
            module_key: moduleKey,
            name: `${sub.label} — ${facet.facetLabel} (${partition.partitionLabel})`,
            description: `${facet.ruleSuffix} para ${sub.label.toLowerCase()} no domínio ${axis.domain}.`,
            version: '1.0.0',
            status: 'active',
            pattern: facet.pattern,
            entityName: sub.entity,
            primaryFields: sub.fields,
            states: sub.states,
            rules: sub.rules,
            priority: DOMAIN_PRIORITY_WEIGHTS[axis.domain] ?? 70
          });
        }
      }
    }
  }

  return candidates;
}

const INITIAL_BLUEPRINTS_CACHE = getOrderedInitialBlueprints();

/**
 * Resolve determinístico até à escala completa de 500.000 ficheiros / 1.000.000 funcionalidades,
 * respeitando a ordem prioritária e garantindo unicidade matemática por índice de cursor.
 */
export function resolveModuleCandidateAtCursor(cursorIndex: number): PlannedModuleCandidate {
  if (cursorIndex < INITIAL_BLUEPRINTS_CACHE.length) {
    return INITIAL_BLUEPRINTS_CACHE[cursorIndex];
  }

  const sortedAxes = [...DOMAIN_SUBSYSTEM_MATRIX].sort(
    (a, b) => (DOMAIN_PRIORITY_WEIGHTS[b.domain] ?? 50) - (DOMAIN_PRIORITY_WEIGHTS[a.domain] ?? 50)
  );
  const flatSubs: Array<{ domain: EcosystemDomainKey; sub: (typeof sortedAxes)[number]['subsystems'][number] }> = [];
  for (const axis of sortedAxes) {
    for (const sub of axis.subsystems) {
      flatSubs.push({ domain: axis.domain, sub });
    }
  }

  const offset = cursorIndex - INITIAL_BLUEPRINTS_CACHE.length;
  const subIdx = offset % flatSubs.length;
  const facetIdx = Math.floor(offset / flatSubs.length) % OPERATIONAL_FACETS.length;
  const partIdx =
    Math.floor(offset / (flatSubs.length * OPERATIONAL_FACETS.length)) % VERTICAL_PARTITIONS.length;
  const segCycle = Math.floor(
    offset / (flatSubs.length * OPERATIONAL_FACETS.length * VERTICAL_PARTITIONS.length)
  );
  const segTag = segCycle < EXPANSION_SEGMENTS.length ? EXPANSION_SEGMENTS[segCycle] : `wave_${segCycle + 1}`;

  const { domain, sub } = flatSubs[subIdx];
  const facet = OPERATIONAL_FACETS[facetIdx];
  const partition = VERTICAL_PARTITIONS[partIdx];

  const moduleSlug = normalizeSlug(
    `${sub.slug}-${facet.facetSlug}-${partition.partitionSlug}-${segTag}`
  );
  const moduleKey = `${domain}.${normalizeKeyPart(sub.slug)}_${normalizeKeyPart(facet.facetSlug)}_${normalizeKeyPart(partition.partitionSlug)}_${normalizeKeyPart(segTag)}`;

  return {
    cursorIndex,
    domain,
    supabaseDomain: getSupabaseDomain(domain),
    moduleSlug,
    module_key: moduleKey,
    name: `${sub.label} — ${facet.facetLabel} (${partition.partitionLabel} · ${segTag.toUpperCase()})`,
    description: `${facet.ruleSuffix} aplicada a ${sub.label.toLowerCase()} [${partition.partitionLabel} / ${segTag}].`,
    version: '1.0.0',
    status: 'active',
    pattern: facet.pattern,
    entityName: sub.entity,
    primaryFields: sub.fields,
    states: sub.states,
    rules: sub.rules,
    priority: DOMAIN_PRIORITY_WEIGHTS[domain] ?? 70
  };
}

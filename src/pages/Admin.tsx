import React, { Suspense, lazy, useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { supabase } from '../lib/supabaseClient';
import { d1Client } from '../lib/d1Client';
import { Report, MusicTrack } from '../types';
import { MusicManager } from '../components/MusicManager';
import { MusicTrackPickerModal } from '../components/MusicTrackPickerModal';
import { PostAudioPlayer } from '../components/PostAudioPlayer';
import { useT } from '../i18n/LanguageContext';
import { useToast } from '../context/UIContext';
import { DEFAULT_PUBLIC_APP_URL, getPublicAppUrl } from '../lib/share';
import { uploadMediaToCloudinary } from '../lib/cloudinary';
import { ModernPublishProgressModal } from '../components/ModernPublishProgressModal';

const PlatformRegistryPanel = lazy(() =>
  import('../domains/admin/components/PlatformRegistryPanel').then((m) => ({
    default: m.PlatformRegistryPanel
  }))
);
const PostsRlsDiagnosticPanel = lazy(() =>
  import('../domains/admin/components/PostsRlsDiagnosticPanel').then((m) => ({
    default: m.PostsRlsDiagnosticPanel
  }))
);
const AdminEngagementCharts = lazy(() =>
  import('../domains/admin/components/AdminEngagementCharts').then((m) => ({
    default: m.AdminEngagementCharts
  }))
);
const AdminUsersPanel = lazy(() =>
  import('../domains/admin/components/AdminUsersPanel').then((m) => ({
    default: m.AdminUsersPanel
  }))
);
const AdminModerationPanel = lazy(() =>
  import('../domains/admin/components/AdminModerationPanel').then((m) => ({
    default: m.AdminModerationPanel
  }))
);
const AdminMessagingPanel = lazy(() =>
  import('../domains/admin/components/AdminMessagingPanel').then((m) => ({
    default: m.AdminMessagingPanel
  }))
);
const EmailCampaigns = lazy(() =>
  import('../domains/admin/components/EmailCampaigns').then((m) => ({
    default: m.EmailCampaigns
  }))
);
const KonectaAIAgentsPanel = lazy(() =>
  import('../domains/ai/components/KonectaAIAgentsPanel').then((m) => ({
    default: m.KonectaAIAgentsPanel
  }))
);
const AgentOperationsCenter = lazy(() =>
  import('../domains/ai/components/AgentOperationsCenter').then((m) => ({
    default: m.AgentOperationsCenter
  }))
);
const AgentWorkspacePanel = lazy(() =>
  import('../domains/ai/components/AgentWorkspacePanel').then((m) => ({
    default: m.AgentWorkspacePanel
  }))
);
import {
  ShieldCheck,
  CheckCircle,
  XCircle,
  Clock,
  User,
  Users,
  Building,
  CreditCard,
  FileText,
  ExternalLink,
  Plus,
  Loader2,
  Eye,
  AlertCircle,
  ToggleLeft,
  ToggleRight,
  Edit2,
  Star,
  Check,
  RefreshCw,
  Ban,
  Megaphone,
  Link2,
  Trash2,
  Globe,
  Copy,
  Flag,
  MessageSquare,
  Activity,
  Music,
  Smartphone,
  Mail,
  Code2
} from 'lucide-react';
import { KonectaApkAdmin } from '../components/KonectaAppDownloads';
import { RealContentMediaPreview } from '../components/RealContentMediaPreview';
import {
  RealDashboardIcon,
  RealCommunitiesIcon,
  RealOrgShieldCrestIcon,
  RealVerificationSealIcon,
  RealMessagesIcon,
  RealMegaphoneIcon
} from '../components/RealisticIcons';

interface AdminProps {
  user: any;
  onOpenAuth: () => void;
  onNavigateTab?: (tab: string) => void;
}

export const Admin: React.FC<AdminProps> = ({ user, onOpenAuth, onNavigateTab }) => {
  const t = useT();
  const { showToast } = useToast();

  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<
    'dashboard' | 'metrics' | 'users' | 'moderation' | 'reports' | 'verification_plans' | 'messages' | 'email_campaigns' | 'news' | 'music' | 'registry' | 'rls_debug' | 'apk' | 'ai_agents' | 'operations' | 'agent_workspace'
  >('dashboard');

  // Sub-tabs for "Verificação e Planos"
  const [verifSubTab, setVerifSubTab] = useState<'personal' | 'org' | 'sub_requests' | 'plans_mgmt' | 'active_subs'>('personal');

  // System Metrics (strictly real Supabase data)
  const [metrics, setMetrics] = useState({
    users: 0,
    activeUsers: 0,
    posts: 0,
    reels: 0,
    organizations: 0,
    ideas: 0,
    projects: 0,
    challenges: 0,
    communities: 0,
    events: 0,
    reports: 0,
    pendingVerifications: 0,
    pendingModeration: 0
  });
  const [recentActivity, setRecentActivity] = useState<any[]>([]);
  const [engagementRefreshTick, setEngagementRefreshTick] = useState(0);

  // Reports
  const [reports, setReports] = useState<Report[]>([]);
  const [moderationQueue, setModerationQueue] = useState<any[]>([]);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  // Verification & Subscriptions state
  const [verificationRequests, setVerificationRequests] = useState<{ profiles: any[]; organizations: any[] }>({
    profiles: [],
    organizations: []
  });
  const [subscriptionRequests, setSubscriptionRequests] = useState<any[]>([]);
  const [allPlans, setAllPlans] = useState<any[]>([]);
  const [activeSubscriptions, setActiveSubscriptions] = useState<any[]>([]);
  const [loadingVerifData, setLoadingVerifData] = useState(false);

  // Inspector modal state
  const [inspectItem, setInspectItem] = useState<{
    type: 'profile' | 'organization' | 'subscription';
    data: any;
  } | null>(null);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [loadingSignedUrl, setLoadingSignedUrl] = useState<string | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [processingReview, setProcessingReview] = useState(false);

  // Admin Plan Management Modal
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [planFormName, setPlanFormName] = useState('');
  const [planFormDesc, setPlanFormDesc] = useState('');
  const [planFormPrice, setPlanFormPrice] = useState('15000');
  const [planFormDuration, setPlanFormDuration] = useState('30');
  const [planFormBenefits, setPlanFormBenefits] = useState('');
  const [planFormLimits, setPlanFormLimits] = useState('');
  const [planFormFeatured, setPlanFormFeatured] = useState(false);
  const [savingPlan, setSavingPlan] = useState(false);

  // Admin Footer Pins (platform_pins) & Platform Link State
  const [platformNewsItems, setPlatformNewsItems] = useState<any[]>([]);
  const [platformLinkInput, setPlatformLinkInput] = useState(DEFAULT_PUBLIC_APP_URL);
  const [savingPlatformLink, setSavingPlatformLink] = useState(false);
  const [editingNewsId, setEditingNewsId] = useState<string | null>(null);
  const [newsTitle, setNewsTitle] = useState('');
  const [newsSummary, setNewsSummary] = useState('');
  const [newsTag, setNewsTag] = useState('Novidade');
  const [newsLinkUrl, setNewsLinkUrl] = useState('');
  const [newsImageUrl, setNewsImageUrl] = useState('');
  const [uploadingNewsImage, setUploadingNewsImage] = useState(false);
  const [newsPriority, setNewsPriority] = useState<number>(5);
  const [newsDuration, setNewsDuration] = useState<'24h' | '3d' | '7d' | '30d' | 'permanent'>('permanent');
  const [newsIsActive, setNewsIsActive] = useState(true);
  const [newsMusic, setNewsMusic] = useState<MusicTrack | null>(null);
  const [newsMusicSnippet, setNewsMusicSnippet] = useState<{ startMs: number; endMs?: number | null } | null>(null);
  const [showNewsMusicModal, setShowNewsMusicModal] = useState(false);
  const [savingNews, setSavingNews] = useState(false);
  const [newsLightboxUrl, setNewsLightboxUrl] = useState<string | null>(null);
  const [pinnableVideos, setPinnableVideos] = useState<any[]>([]);
  const [selectedNewsContentType, setSelectedNewsContentType] = useState<string | null>(null);
  const [selectedNewsContentId, setSelectedNewsContentId] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      checkAdminRole();
    } else {
      setIsAdmin(false);
      setLoading(false);
    }
  }, [user]);

  // Real-time synchronization for the administration panel
  useEffect(() => {
    if (!isAdmin) return;

    const channel = supabase
      .channel('admin_live_updates')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'content_moderation_queue' }, () => {
        fetchAllAdminData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reports' }, () => {
        fetchAllAdminData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'comment_reports' }, () => {
        fetchAllAdminData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'moderation_actions' }, () => {
        fetchAllAdminData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'moderation_appeals' }, () => {
        fetchAllAdminData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_presence' }, () => {
        fetchAllAdminData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'platform_pins' }, () => {
        fetchAllAdminData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'admin_messages' }, () => {
        setEngagementRefreshTick((prev) => prev + 1);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profile_verification_requests' }, () => {
        fetchAllAdminData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'organization_verification_requests' }, () => {
        fetchAllAdminData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'subscription_requests' }, () => {
        fetchAllAdminData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, () => {
        fetchAllAdminData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ideas' }, () => {
        setEngagementRefreshTick((prev) => prev + 1);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'idea_votes' }, () => {
        setEngagementRefreshTick((prev) => prev + 1);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'idea_comments' }, () => {
        setEngagementRefreshTick((prev) => prev + 1);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'post_comments' }, () => {
        setEngagementRefreshTick((prev) => prev + 1);
      })
      .subscribe();

    const handleNewsUpdated = async () => {
      try {
        const refreshed = await d1Client.platformNews.list(false);
        setPlatformNewsItems(refreshed.items || []);
      } catch {}
    };
    window.addEventListener('konecta-news-updated', handleNewsUpdated);

    return () => {
      supabase.removeChannel(channel);
      window.removeEventListener('konecta-news-updated', handleNewsUpdated);
    };
  }, [isAdmin]);

  const checkAdminRole = async () => {
    setLoading(true);
    try {
      const isAdminUser = await d1Client.isAdmin();
      setIsAdmin(isAdminUser);

      if (isAdminUser) {
        await fetchAllAdminData();
      }
    } catch (err: any) {
      console.warn('Aviso ao verificar permissão de admin:', err?.message || err);
      setIsAdmin(false);
    } finally {
      setLoading(false);
    }
  };

  const fetchAllAdminData = async () => {
    setLoadingVerifData(true);
    try {
      const results = await Promise.allSettled([
        d1Client.admin.getMetrics(),
        d1Client.reports.list(),
        d1Client.verification.listVerificationRequests(),
        d1Client.subscriptions.listSubscriptionRequests(),
        d1Client.subscriptions.listPlans(true), // include inactive
        d1Client.subscriptions.listUserSubscriptions(),
        d1Client.admin.getModerationQueue(),
        d1Client.platformNews.list(false)
      ]);

      const [metricsRes, reportsRes, verifRes, subRes, plansRes, activeSubsRes, modRes, newsRes] = results.map(r => 
        r.status === 'fulfilled' ? r.value : { data: null, error: r.reason }
      );

      // 1. Metrics & Recent Activity
      const mData = metricsRes?.data?.data || metricsRes?.data;
      if (mData && typeof mData === 'object') {
        setMetrics({
          users: Number(mData.users) || 0,
          activeUsers: Number(mData.activeUsers) || 0,
          posts: Number(mData.posts) || 0,
          reels: Number(mData.reels) || 0,
          organizations: Number(mData.organizations) || 0,
          ideas: Number(mData.ideas) || 0,
          projects: Number(mData.projects) || 0,
          challenges: Number(mData.challenges) || 0,
          communities: Number(mData.communities) || 0,
          events: Number(mData.events) || 0,
          reports: Number(mData.reports) || 0,
          pendingVerifications: Number(mData.pendingVerifications) || 0,
          pendingModeration: Number(mData.pendingModeration) || 0
        });
        setRecentActivity(Array.isArray(mData.recentActivity) ? mData.recentActivity : []);
      }

      // 2. Reports
      const rData = reportsRes?.data?.data || reportsRes?.data;
      if (Array.isArray(rData)) {
        setReports(rData);
      }

      // 3. Verification Requests
      const vData = verifRes?.data;
      if (vData && typeof vData === 'object') {
        setVerificationRequests({
          profiles: Array.isArray(vData.profiles) ? vData.profiles : [],
          organizations: Array.isArray(vData.organizations) ? vData.organizations : []
        });
      }

      // 4. Subscription Requests
      const sData = subRes?.data?.data || subRes?.data;
      if (Array.isArray(sData)) {
        setSubscriptionRequests(sData);
      }

      // 5. Plans
      const pData = plansRes?.data?.data || plansRes?.data;
      if (Array.isArray(pData)) {
        setAllPlans(pData);
      }

      // 6. Active Subscriptions
      const aData = activeSubsRes?.data?.data || activeSubsRes?.data;
      if (Array.isArray(aData)) {
        setActiveSubscriptions(aData);
      }

      // 7. Moderation Queue
      const modData = modRes?.data?.data || modRes?.data;
      if (Array.isArray(modData)) {
        setModerationQueue(modData);
      }

      // 8. Platform News & Official Link
      if (newsRes && typeof newsRes === 'object' && 'items' in newsRes) {
        setPlatformNewsItems(Array.isArray((newsRes as any).items) ? (newsRes as any).items : []);
        if ((newsRes as any).platformLink) {
          setPlatformLinkInput((newsRes as any).platformLink);
        }
      }

      // 9. Recent videos available for pinning to Destaques
      try {
        const { data: vidsData } = await supabase
          .from('videos')
          .select('id, author_id, video_url, thumbnail_url, created_at, posts!videos_post_id_fkey(body)')
          .order('created_at', { ascending: false })
          .limit(30);
        const rawVids = vidsData || [];
        const vidAuthors = Array.from(new Set(rawVids.map((v: any) => v.author_id).filter(Boolean)));
        let authorsMap: Record<string, string> = {};
        if (vidAuthors.length > 0) {
          const { data: profs } = await supabase
            .from('profiles')
            .select('user_id, full_name, display_name')
            .in('user_id', vidAuthors);
          for (const pr of profs || []) {
            if (pr?.user_id) authorsMap[pr.user_id] = pr.display_name || pr.full_name || 'Criador';
          }
        }
        setPinnableVideos(
          rawVids.map((v: any) => {
            const pObj = Array.isArray(v.posts) ? v.posts[0] : v.posts;
            return {
              ...v,
              caption: pObj?.body || '',
              author_name: authorsMap[v.author_id] || 'Criador Konecta',
            };
          })
        );
      } catch {}

      setLastUpdated(new Date());
      setEngagementRefreshTick((prev) => prev + 1);
    } catch (err: any) {
      console.warn('Aviso ao carregar dados de administração:', err?.message || err);
    } finally {
      setLoadingVerifData(false);
    }
  };

  const resetNewsForm = () => {
    setEditingNewsId(null);
    setNewsTitle('');
    setNewsSummary('');
    setNewsTag('Novidade');
    setNewsLinkUrl('');
    setNewsImageUrl('');
    setNewsPriority(5);
    setNewsDuration('permanent');
    setNewsIsActive(true);
    setNewsMusic(null);
    setNewsMusicSnippet(null);
    setSelectedNewsContentType(null);
    setSelectedNewsContentId(null);
  };

  const handleSavePlatformLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = platformLinkInput.trim();
    if (!cleaned) {
      showToast('Insira um URL válido para a plataforma.', 'error');
      return;
    }
    setSavingPlatformLink(true);
    try {
      const res = await d1Client.platformNews.updatePlatformLink(cleaned);
      if (res?.platformLink) setPlatformLinkInput(res.platformLink);
      showToast('Link oficial da plataforma atualizado em todo o site!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Erro ao atualizar o link oficial.', 'error');
    } finally {
      setSavingPlatformLink(false);
    }
  };

  const computeNewsExpiresAt = (dur: '24h' | '3d' | '7d' | '30d' | 'permanent'): string | null => {
    if (dur === 'permanent') return null;
    const hoursMap = { '24h': 24, '3d': 72, '7d': 168, '30d': 720 };
    return new Date(Date.now() + hoursMap[dur] * 3600 * 1000).toISOString();
  };

  const handleSaveNews = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsTitle.trim()) {
      showToast('O título da novidade é obrigatório.', 'error');
      return;
    }
    setSavingNews(true);
    try {
      const cleanUrl = newsLinkUrl.trim() || null;
      const payload: Record<string, any> = {
        title: newsTitle.trim(),
        summary: newsSummary.trim(),
        tag: newsTag.trim() || 'Novidade',
        link_url: cleanUrl,
        route: cleanUrl,
        image_url: newsImageUrl.trim() || null,
        music_track_id: newsMusic?.id || null,
        music_track: newsMusic || null,
        audio_url: newsMusic?.audio_url || null,
        music_start_ms: newsMusicSnippet?.startMs ?? 0,
        music_end_ms: newsMusicSnippet?.endMs ?? null,
        music_volume: 1,
        priority: Number(newsPriority) || 0,
        expires_at: computeNewsExpiresAt(newsDuration),
        is_active: newsIsActive
      };
      if (selectedNewsContentType && selectedNewsContentId) {
        payload.content_type = selectedNewsContentType;
        payload.content_id = selectedNewsContentId;
      }
      if (editingNewsId) {
        await d1Client.platformNews.update(editingNewsId, payload);
        showToast('Destaque atualizado no Supabase e rodapé geral!', 'success');
      } else {
        await d1Client.platformNews.create(payload);
        showToast('Destaque publicado no Supabase e rodapé geral!', 'success');
      }
      resetNewsForm();
      const refreshed = await d1Client.platformNews.list(false);
      setPlatformNewsItems(refreshed.items || []);
    } catch (err: any) {
      showToast(err?.message || 'Erro ao guardar destaque.', 'error');
    } finally {
      setSavingNews(false);
    }
  };

  const handleToggleNewsActive = async (item: any) => {
    try {
      await d1Client.platformNews.update(item.id, { is_active: !item.is_active });
      const refreshed = await d1Client.platformNews.list(false);
      setPlatformNewsItems(refreshed.items || []);
      showToast(item.is_active ? 'Novidade ocultada do rodapé.' : 'Novidade ativada no rodapé!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Erro ao alterar visibilidade.', 'error');
    }
  };

  const handleDeleteNews = async (id: string) => {
    try {
      await d1Client.platformNews.remove(id);
      const refreshed = await d1Client.platformNews.list(false);
      setPlatformNewsItems(refreshed.items || []);
      if (editingNewsId === id) resetNewsForm();
      showToast('Destaque removido.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Erro ao remover destaque.', 'error');
    }
  };

  // Resolve signed URL from private bucket
  const getOrFetchSignedUrl = async (path: string): Promise<string> => {
    if (!path) return '';
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    if (signedUrls[path]) return signedUrls[path];

    setLoadingSignedUrl(path);
    try {
      const signed = await d1Client.storage.getSignedDocumentUrl(path);
      setSignedUrls(prev => ({ ...prev, [path]: signed }));
      return signed;
    } finally {
      setLoadingSignedUrl(null);
    }
  };

  const handleOpenDoc = async (path: string) => {
    const url = await getOrFetchSignedUrl(path);
    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      showToast('Documento não encontrado ou indisponível.', 'error');
    }
  };

  const parseEvidenceMeta = (evidenceUrl: string) => {
    if (!evidenceUrl) return {};
    try {
      return JSON.parse(evidenceUrl);
    } catch {
      return { raw: evidenceUrl };
    }
  };

  const handleReviewVerification = async (decision: 'approved' | 'rejected' | 'badge_suspended' | 'reactivated') => {
    if (!inspectItem) return;
    setProcessingReview(true);
    try {
      const targetType = inspectItem.type === 'profile' ? 'profile' : 'organization';
      const requestId = inspectItem.data.id;
      const targetId = inspectItem.data.user_id || inspectItem.data.organization_id;

      if (decision === 'badge_suspended') {
        await d1Client.verification.suspendBadge(targetType, targetId, requestId, reviewNote);
        showToast('Selo de verificação suspenso com sucesso.', 'info');
      } else if (decision === 'reactivated') {
        await d1Client.verification.reactivateBadge(targetType, targetId, requestId);
        showToast('Selo de verificação reativado com sucesso!', 'success');
      } else {
        const res = await d1Client.verification.reviewVerification(
          requestId,
          targetType,
          decision,
          reviewNote,
          targetId
        );

        if (res.error) {
          throw new Error(typeof res.error === 'string' ? res.error : res.error.message || 'Erro ao processar revisão.');
        }

        showToast(`Pedido ${decision === 'approved' ? 'aprovado' : 'rejeitado'} com sucesso!`, 'success');
      }

      setInspectItem(null);
      setReviewNote('');
      fetchAllAdminData();
    } catch (e: any) {
      console.error(e);
      showToast('Erro: ' + (e.message || e), 'error');
    } finally {
      setProcessingReview(false);
    }
  };

  const handleReviewSubscription = async (decision: 'approved' | 'rejected') => {
    if (!inspectItem || inspectItem.type !== 'subscription') return;
    setProcessingReview(true);
    try {
      const requestId = inspectItem.data.id;
      const planId = inspectItem.data.plan_id;
      const userId = inspectItem.data.user_id;

      const res = await d1Client.subscriptions.reviewSubscriptionRequest(
        requestId,
        decision,
        reviewNote,
        planId,
        userId,
        inspectItem.data.subscription_plans?.duration_days || 30
      );

      if (res.error) {
        throw new Error(typeof res.error === 'string' ? res.error : res.error.message || 'Erro ao processar subscrição.');
      }

      showToast(`Subscrição ${decision === 'approved' ? 'aprovada e ativada' : 'rejeitada'} com sucesso!`, 'success');
      setInspectItem(null);
      setReviewNote('');
      fetchAllAdminData();
    } catch (e: any) {
      console.error(e);
      showToast('Erro: ' + (e.message || e), 'error');
    } finally {
      setProcessingReview(false);
    }
  };

  const handleTogglePlan = async (planId: string, currentActive: boolean) => {
    try {
      await d1Client.subscriptions.togglePlanActive(planId, !currentActive);
      showToast(`Plano ${!currentActive ? 'ativado' : 'desativado'} com sucesso!`, 'success');
      fetchAllAdminData();
    } catch (err: any) {
      showToast('Erro ao alterar estado do plano: ' + err.message, 'error');
    }
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planFormName.trim() || !planFormPrice) {
      showToast('Preencha os campos obrigatórios do plano.', 'error');
      return;
    }

    setSavingPlan(true);
    try {
      const benefitsArr = planFormBenefits.split('\n').map(b => b.trim()).filter(Boolean);

      if (editingPlanId) {
        await d1Client.subscriptions.updatePlan(editingPlanId, {
          name: planFormName.trim(),
          description: planFormDesc.trim(),
          price_amount: Number(planFormPrice),
          duration_days: Number(planFormDuration) || 30,
          benefits: benefitsArr,
          is_recommended: planFormFeatured
        });
        showToast('Plano atualizado com sucesso!', 'success');
      } else {
        await d1Client.subscriptions.createPlan({
          name: planFormName.trim(),
          description: planFormDesc.trim(),
          price_amount: Number(planFormPrice),
          currency: 'Kz',
          duration_days: Number(planFormDuration) || 30,
          benefits: benefitsArr,
          limits: planFormLimits.trim() || undefined,
          is_recommended: planFormFeatured,
          is_active: true
        });
        showToast('Novo plano criado com sucesso!', 'success');
      }

      setShowPlanModal(false);
      setEditingPlanId(null);
      setPlanFormName('');
      setPlanFormDesc('');
      setPlanFormPrice('15000');
      fetchAllAdminData();
    } catch (err: any) {
      showToast('Erro ao guardar plano: ' + err.message, 'error');
    } finally {
      setSavingPlan(false);
    }
  };

  const openEditPlan = (plan: any) => {
    setEditingPlanId(plan.id);
    setPlanFormName(plan.name || '');
    setPlanFormDesc(plan.description || '');
    setPlanFormPrice(String(plan.price_amount || 0));
    setPlanFormDuration(String(plan.duration_days || 30));
    setPlanFormBenefits(Array.isArray(plan.benefits) ? plan.benefits.join('\n') : '');
    setPlanFormLimits('');
    setPlanFormFeatured(Boolean(plan.is_recommended));
    setShowPlanModal(true);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-konecta-bg flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-konecta-navy"></div>
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="max-w-md mx-auto py-28 px-6 text-center">
        <div className="w-16 h-16 rounded-full bg-red-50 flex items-center justify-center mx-auto mb-4 border border-red-100">
          <RealOrgShieldCrestIcon size={34} />
        </div>
        <h2 className="text-2xl font-black text-konecta-navy mb-2">{t('admin.access_restricted')}</h2>
        <p className="text-gray-500 mb-8 text-sm leading-relaxed">
          {t('admin.access_restricted_desc')}
        </p>
        <button onClick={() => onNavigateTab ? onNavigateTab('home') : onOpenAuth()} className="btn-primary w-full text-xs py-3.5">
          {t('admin.back_home')} →
        </button>
      </div>
    );
  }

  const pendingReportsCount = reports.filter(r => r.status === 'open' || r.status === 'pending').length;
  const pendingVerifsCount = verificationRequests.profiles.length + verificationRequests.organizations.length;
  const pendingSubsCount = subscriptionRequests.length;
  const totalPendingModeration = Math.max(metrics.reports + metrics.pendingModeration, pendingReportsCount + moderationQueue.length);

  return (
    <div className="max-w-[1840px] mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-16 space-y-8">
      {activeTab === 'dashboard' ? (
        <>
          <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-gray-100 pb-8">
            <div>
              <div className="flex items-center gap-3">
                <span className="text-[10px] font-extrabold text-konecta-gold uppercase tracking-[0.2em]">{t('admin.kicker')}</span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  Tempo Real Ativo
                </span>
              </div>
              <h1 className="hero-title">{t('nav.admin')}</h1>
              <p className="text-gray-500 mt-2 text-sm leading-relaxed">
                Painel Central de Controlo, Utilizadores, Moderação, Verificações Didit LIVE e Comunicação do KONECTA Angola.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => fetchAllAdminData()}
                disabled={loadingVerifData}
                className="px-4 py-2.5 rounded-2xl text-xs font-black bg-white border border-gray-200 text-konecta-navy hover:text-konecta-gold hover:border-konecta-gold/50 shadow-xs flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60 shrink-0"
                title="Atualizar dados manualmente"
              >
                <RefreshCw size={14} className={loadingVerifData ? 'animate-spin text-konecta-gold' : 'text-konecta-navy'} />
                <span>{loadingVerifData ? 'A atualizar...' : 'Atualizar Dados'}</span>
                {lastUpdated && (
                  <span className="text-[10px] text-gray-400 font-normal hidden sm:inline">
                    ({lastUpdated.toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit', second: '2-digit' })})
                  </span>
                )}
              </button>
            </div>
          </header>

          <div className="space-y-6 pb-28">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {[
                {
                  id: 'metrics',
                  title: 'Visão Geral & Métricas',
                  desc: 'Estatísticas do ecossistema, utilizadores ativos e gráficos de engajamento.',
                  Icon: RealDashboardIcon,
                  color: 'bg-blue-50 text-blue-700 border-blue-200',
                },
                {
                  id: 'users',
                  title: 'Gestão de Utilizadores',
                  desc: 'Listar perfis, gerir cargos, banimentos e permissões.',
                  Icon: RealCommunitiesIcon,
                  color: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                },
                {
                  id: 'moderation',
                  title: 'Denúncias & Moderação',
                  desc: 'Fila de moderação de conteúdos, posts denunciados e apelos.',
                  Icon: RealOrgShieldCrestIcon,
                  color: 'bg-red-50 text-red-700 border-red-200',
                  badge: totalPendingModeration > 0 ? totalPendingModeration : null,
                  badgeColor: 'bg-red-600 text-white',
                },
                {
                  id: 'verification_plans',
                  title: 'Verificação & Planos',
                  desc: 'Aprovar selos de verificação e subscrições Pro.',
                  Icon: RealVerificationSealIcon,
                  color: 'bg-amber-50 text-amber-700 border-amber-200',
                  badge: (pendingVerifsCount + pendingSubsCount) > 0 ? (pendingVerifsCount + pendingSubsCount) : null,
                  badgeColor: 'bg-konecta-navy text-white',
                },
                {
                  id: 'messages',
                  title: 'Mensagens do Administrador',
                  desc: 'Enviar avisos e notificações em massa para todos os utilizadores.',
                  Icon: RealMessagesIcon,
                  color: 'bg-purple-50 text-purple-700 border-purple-200',
                },
                {
                  id: 'news',
                  title: 'Rodapé & Destaques',
                  desc: 'Publicar novidades, destaques de rodapé e definir link oficial.',
                  Icon: RealMegaphoneIcon,
                  color: 'bg-indigo-50 text-indigo-700 border-indigo-200',
                },
                {
                  id: 'music',
                  title: 'Music Library',
                  desc: 'Gerir biblioteca de faixas de áudio, capas e trechos para posts e reels.',
                  Icon: Music,
                  color: 'bg-pink-50 text-pink-700 border-pink-200',
                },
                {
                  id: 'registry',
                  title: 'Catálogo de Plataformas',
                  desc: 'Registo e configuração de integrações e módulos do ecossistema.',
                  Icon: Globe,
                  color: 'bg-cyan-50 text-cyan-700 border-cyan-200',
                },
                {
                  id: 'rls_debug',
                  title: 'Diagnóstico RLS',
                  desc: 'Verificar estado de políticas Row Level Security e permissões do Supabase.',
                  Icon: ShieldCheck,
                  color: 'bg-slate-50 text-slate-700 border-slate-200',
                },
                {
                  id: 'apk',
                  title: 'Aplicação Android (APK)',
                  desc: 'Publicar e gerir releases do instalador APK oficial da KONECTA.',
                  Icon: Smartphone,
                  color: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                },
                {
                  id: 'ai_agents',
                  title: 'Agentes Inteligentes',
                  desc: 'Controlar, testar e acompanhar os agentes de IA da KONECTA em modo protegido.',
                  Icon: ShieldCheck,
                  color: 'bg-violet-50 text-violet-700 border-violet-200',
                  badge: 'NOVO',
                  badgeColor: 'bg-violet-100 text-violet-700',
                },
                {
                  id: 'operations',
                  title: 'Centro de Operações dos Agentes',
                  desc: 'Resultados, métricas, alertas e histórico dos agentes configurados no banco de dados.',
                  Icon: Activity,
                  color: 'bg-sky-50 text-sky-700 border-sky-200',
                  badge: 'AGENTES',
                  badgeColor: 'bg-sky-100 text-sky-700',
                },
                {
                  id: 'agent_workspace',
                  title: 'Oficina de Trabalho dos Agentes',
                  desc: 'Preparar tarefas, rever propostas de código e exportar alterações em modo isolado.',
                  Icon: Code2,
                  color: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                  badge: 'LABORATÓRIO',
                  badgeColor: 'bg-emerald-100 text-emerald-700',
                },
                {
                  id: 'email_campaigns',
                  title: 'Campanhas de Email',
                  desc: 'Enviar comunicados e newsletters oficiais para subscritores via Resend.',
                  Icon: Mail,
                  color: 'bg-blue-50 text-blue-700 border-blue-200',
                },
              ].map((card) => {
                const CardIcon = card.Icon;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => setActiveTab(card.id as any)}
                    className="group bg-white p-6 rounded-[28px] border border-gray-200/80 hover:border-konecta-navy/40 shadow-sm hover:shadow-md transition-all text-left flex flex-col justify-between relative overflow-hidden cursor-pointer min-h-[160px]"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border ${card.color}`}>
                        <CardIcon size={24} />
                      </div>
                      {card.badge && (
                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-black ${card.badgeColor}`}>
                          {card.badge}
                        </span>
                      )}
                    </div>
                    <div className="space-y-1.5 mt-4">
                      <h3 className="text-base font-bold text-konecta-navy group-hover:text-konecta-gold transition-colors flex items-center justify-between">
                        <span>{card.title}</span>
                        <span className="text-xs text-gray-400 group-hover:translate-x-1 transition-transform">→</span>
                      </h3>
                      <p className="text-xs text-gray-500 line-clamp-2 leading-relaxed">{card.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      ) : (
        <div className="space-y-6 pb-28">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-2xl border border-gray-200 shadow-xs">
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className="btn-secondary py-2.5 px-5 text-xs font-bold flex items-center gap-2 hover:bg-gray-100 self-start sm:self-auto cursor-pointer"
            >
              ← Voltar ao Painel Administrativo
            </button>
            <div className="flex items-center gap-3">
              <span className="text-sm font-black text-konecta-navy uppercase tracking-wider">
                {activeTab === 'metrics' && 'Visão Geral & Métricas'}
                {activeTab === 'users' && 'Gestão de Utilizadores'}
                {(activeTab === 'moderation' || activeTab === 'reports') && 'Denúncias & Moderação'}
                {activeTab === 'verification_plans' && 'Verificação & Planos'}
                {activeTab === 'messages' && 'Mensagens do Administrador'}
                {activeTab === 'news' && 'Rodapé & Destaques'}
                {activeTab === 'music' && 'Music Library'}
                {activeTab === 'registry' && 'Catálogo de Plataformas'}
                {activeTab === 'rls_debug' && 'Diagnóstico RLS'}
                {activeTab === 'apk' && 'Aplicação Android (APK)'}
                {activeTab === 'email_campaigns' && 'Campanhas de Email'}
                {activeTab === 'ai_agents' && 'Agentes Inteligentes da KONECTA'}
                {activeTab === 'operations' && 'Centro de Operações dos Agentes'}
                {activeTab === 'agent_workspace' && 'Oficina de Trabalho dos Agentes'}
              </span>
              <button
                onClick={() => fetchAllAdminData()}
                disabled={loadingVerifData}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-gray-50 border border-gray-200 text-konecta-navy hover:text-konecta-gold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-60"
                title="Atualizar dados"
              >
                <RefreshCw size={13} className={loadingVerifData ? 'animate-spin text-konecta-gold' : ''} />
                <span>Atualizar</span>
              </button>
            </div>
          </div>

      {/* SECTION: AGENTES INTELIGENTES KONECTA */}
      {activeTab === 'ai_agents' && (
        <Suspense fallback={<div className="p-12 flex items-center justify-center"><div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-konecta-navy" /></div>}>
          <KonectaAIAgentsPanel />
        </Suspense>
      )}

      {/* SECTION: CENTRO DE OPERAÇÕES DOS AGENTES */}
      {activeTab === 'operations' && (
        <Suspense fallback={<div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">A carregar o centro de operações…</div>}>
          <AgentOperationsCenter />
        </Suspense>
      )}

      {/* SECTION: OFICINA ISOLADA DE TRABALHO DOS AGENTES */}
      {activeTab === 'agent_workspace' && (
        <Suspense fallback={<div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">A carregar a oficina dos agentes…</div>}>
          <AgentWorkspacePanel />
        </Suspense>
      )}

      {/* SECTION: GESTÃO DE UTILIZADORES */}
      {activeTab === 'users' && (
        <Suspense
          fallback={
            <div className="p-12 flex items-center justify-center">
              <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-konecta-navy" />
            </div>
          }
        >
          <AdminUsersPanel
            currentUserId={user?.id}
            refreshSignal={engagementRefreshTick}
            onActionCompleted={fetchAllAdminData}
          />
        </Suspense>
      )}

      {/* SECTION: DENÚNCIAS & MODERAÇÃO COMPLETA */}
      {(activeTab === 'moderation' || activeTab === 'reports') && (
        <Suspense
          fallback={
            <div className="p-12 flex items-center justify-center">
              <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-konecta-navy" />
            </div>
          }
        >
          <AdminModerationPanel
            refreshSignal={engagementRefreshTick}
            onActionCompleted={fetchAllAdminData}
          />
        </Suspense>
      )}

      {/* SECTION: MENSAGENS DO ADMINISTRADOR */}
      {activeTab === 'messages' && (
        <Suspense
          fallback={
            <div className="p-12 flex items-center justify-center">
              <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-konecta-navy" />
            </div>
          }
        >
          <AdminMessagingPanel refreshSignal={engagementRefreshTick} />
        </Suspense>
      )}

      {/* SECTION: VERIFICAÇÃO E PLANOS */}
      {activeTab === 'verification_plans' && (
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setVerifSubTab('personal')}
                className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                  verifSubTab === 'personal' ? 'bg-konecta-navy text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                <User size={13} />
                Verificação Pessoal ({verificationRequests.profiles.length})
              </button>
              <button
                onClick={() => setVerifSubTab('org')}
                className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                  verifSubTab === 'org' ? 'bg-konecta-navy text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                <Building size={13} />
                Verificação Organizações ({verificationRequests.organizations.length})
              </button>
              <button
                onClick={() => setVerifSubTab('sub_requests')}
                className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                  verifSubTab === 'sub_requests' ? 'bg-konecta-navy text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                <FileText size={13} />
                Pedidos de Subscrição ({subscriptionRequests.length})
              </button>
              <button
                onClick={() => setVerifSubTab('plans_mgmt')}
                className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                  verifSubTab === 'plans_mgmt' ? 'bg-konecta-navy text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                <Star size={13} />
                Gestão de Planos ({allPlans.length})
              </button>
              <button
                onClick={() => setVerifSubTab('active_subs')}
                className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                  verifSubTab === 'active_subs' ? 'bg-konecta-navy text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                <CreditCard size={13} />
                Subscrições Ativas ({activeSubscriptions.length})
              </button>
            </div>

            <button
              onClick={fetchAllAdminData}
              disabled={loadingVerifData}
              className="text-xs font-bold text-konecta-navy hover:text-konecta-gold flex items-center gap-1 shrink-0 self-end sm:self-auto"
            >
              <RefreshCw size={13} className={loadingVerifData ? 'animate-spin' : ''} /> Atualizar
            </button>
          </div>

          {loadingVerifData ? (
            <div className="py-16 text-center">
              <Loader2 className="animate-spin mx-auto text-konecta-navy" size={24} />
              <p className="text-xs text-gray-400 mt-2">A carregar dados...</p>
            </div>
          ) : (
            <>
              {/* SUBTAB 1: Verificação Pessoal */}
              {verifSubTab === 'personal' && (
                <div className="space-y-4">
                  {verificationRequests.profiles.length === 0 ? (
                    <div className="bg-white rounded-3xl p-12 text-center border border-dashed border-gray-200">
                      <p className="text-xs text-gray-400">Nenhum pedido de verificação pessoal submetido.</p>
                    </div>
                  ) : (
                    verificationRequests.profiles.map((req: any) => {
                      const meta = parseEvidenceMeta(req.evidence_url);
                      return (
                        <div key={req.id} className="card-konecta p-5 bg-white border border-gray-200 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm text-konecta-navy">
                                {meta.full_name || req.profiles?.display_name || req.profiles?.full_name || 'Utilizador'}
                              </span>
                              <span className="text-xs text-gray-400">
                                ({meta.account_handle || `@${req.profiles?.username || 'user'}`})
                              </span>
                              <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                                req.status === 'pending' ? 'bg-amber-100 text-amber-800' :
                                req.status === 'approved' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                              }`}>
                                {req.status === 'pending' ? 'Pendente' : req.status === 'approved' ? 'Aprovado' : 'Rejeitado'}
                              </span>
                            </div>
                            <p className="text-xs text-gray-500">
                              Documento: {meta.id_type || 'BI'} nº {meta.id_number || '-'} · País: {meta.country || 'Angola'} · Taxa: {req.price_amount} {req.currency}
                            </p>
                            <p className="text-[11px] text-gray-400">
                              Submetido em: {new Date(req.created_at).toLocaleString('pt-AO')}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={() => {
                                setInspectItem({ type: 'profile', data: req });
                                setReviewNote('');
                              }}
                              className="btn-primary py-2 px-4 text-xs font-bold flex items-center gap-1.5"
                            >
                              <Eye size={13} /> Inspecionar & Rever
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* SUBTAB 2: Verificação Organizações */}
              {verifSubTab === 'org' && (
                <div className="space-y-4">
                  {verificationRequests.organizations.length === 0 ? (
                    <div className="bg-white rounded-3xl p-12 text-center border border-dashed border-gray-200">
                      <p className="text-xs text-gray-400">Nenhum pedido de verificação institucional de organização.</p>
                    </div>
                  ) : (
                    verificationRequests.organizations.map((req: any) => {
                      const meta = parseEvidenceMeta(req.evidence_url);
                      return (
                        <div key={req.id} className="card-konecta p-5 bg-white border border-gray-200 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm text-konecta-navy">
                                {meta.organization_name || req.organizations?.name || 'Organização'}
                              </span>
                              <span className="text-xs text-gray-400">
                                ({meta.commercial_name || req.organizations?.name})
                              </span>
                              <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                                req.status === 'pending' ? 'bg-amber-100 text-amber-800' :
                                req.status === 'approved' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                              }`}>
                                {req.status === 'pending' ? 'Pendente' : req.status === 'approved' ? 'Aprovado' : 'Rejeitado'}
                              </span>
                            </div>
                            <p className="text-xs text-gray-500">
                              NIF: {meta.nif || 'N/A'} · Local: {meta.municipality || 'Luanda'} · Taxa: {req.price_amount} {req.currency}
                            </p>
                            <p className="text-[11px] text-gray-400">
                              Submetido em: {new Date(req.created_at).toLocaleString('pt-AO')}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={() => {
                                setInspectItem({ type: 'organization', data: req });
                                setReviewNote('');
                              }}
                              className="btn-gold py-2 px-4 text-xs font-bold flex items-center gap-1.5"
                            >
                              <Eye size={13} /> Inspecionar & Rever
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* SUBTAB 3: Pedidos de Subscrição */}
              {verifSubTab === 'sub_requests' && (
                <div className="space-y-4">
                  {subscriptionRequests.length === 0 ? (
                    <div className="bg-white rounded-3xl p-12 text-center border border-dashed border-gray-200">
                      <p className="text-xs text-gray-400">Nenhum pedido de subscrição de plano submetido.</p>
                    </div>
                  ) : (
                    subscriptionRequests.map((req: any) => (
                      <div key={req.id} className="card-konecta p-5 bg-white border border-gray-200 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-konecta-navy">
                              {req.profiles?.display_name || req.profiles?.full_name || 'Utilizador'}
                            </span>
                            <span className="text-xs font-bold text-konecta-gold">
                              → Plano {req.subscription_plans?.name || 'Konecta'}
                            </span>
                            <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                              req.status === 'awaiting_proof' ? 'bg-amber-100 text-amber-800' :
                              req.status === 'pending_review' ? 'bg-blue-100 text-blue-800' :
                              req.status === 'approved' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                            }`}>
                              {req.status}
                            </span>
                          </div>
                          <p className="text-xs text-gray-500">
                            Método: {req.payment_method || 'Transferência'} · Ref: {req.payment_reference || '-'} · Valor: {req.subscription_plans?.price_amount ? Number(req.subscription_plans.price_amount).toLocaleString('pt-AO') : '-'} Kz
                          </p>
                          <p className="text-[11px] text-gray-400">
                            Submetido em: {new Date(req.created_at).toLocaleString('pt-AO')}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => {
                              setInspectItem({ type: 'subscription', data: req });
                              setReviewNote('');
                            }}
                            className="btn-primary py-2 px-4 text-xs font-bold flex items-center gap-1.5"
                          >
                            <Eye size={13} /> Analisar Comprovativo
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* SUBTAB 4: Gestão de Planos */}
              {verifSubTab === 'plans_mgmt' && (
                <div className="space-y-6">
                  <div className="flex justify-between items-center">
                    <p className="text-xs text-gray-500">
                      Crie, edite preços, ative ou desative planos de subscrição que aparecem aos utilizadores.
                    </p>
                    <button
                      onClick={() => {
                        setEditingPlanId(null);
                        setPlanFormName('');
                        setPlanFormDesc('');
                        setPlanFormPrice('15000');
                        setPlanFormDuration('30');
                        setPlanFormBenefits('Acesso total à comunidade\nSelo de Membro Pro\nCriação de projetos');
                        setPlanFormLimits('');
                        setPlanFormFeatured(false);
                        setShowPlanModal(true);
                      }}
                      className="btn-gold py-2 px-4 text-xs font-bold flex items-center gap-1.5"
                    >
                      <Plus size={14} /> Criar Novo Plano
                    </button>
                  </div>

                  <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {allPlans.map((plan) => (
                      <div
                        key={plan.id}
                        className={`bg-white rounded-2xl p-5 border shadow-xs space-y-4 flex flex-col justify-between ${
                          plan.is_active ? 'border-gray-200' : 'border-gray-200/50 bg-gray-50/50 opacity-75'
                        }`}
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between">
                            <div>
                              {plan.is_recommended && (
                                <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full mb-1">
                                  <Star size={10} fill="currentColor" /> Destaque
                                </span>
                              )}
                              <h4 className="font-bold text-base text-konecta-navy">{plan.name}</h4>
                            </div>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              plan.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-200 text-gray-600'
                            }`}>
                              {plan.is_active ? 'Ativo' : 'Inativo'}
                            </span>
                          </div>

                          <div className="text-2xl font-black text-konecta-navy">
                            {Number(plan.price_amount).toLocaleString('pt-AO')} {plan.currency || 'Kz'}
                            <span className="text-xs text-gray-400 font-normal"> / {plan.duration_days || 30} dias</span>
                          </div>

                          {plan.description && (
                            <p className="text-xs text-gray-500 line-clamp-2">{plan.description}</p>
                          )}

                          <ul className="text-[11px] text-gray-600 space-y-1">
                            {(plan.benefits || []).slice(0, 3).map((b: string, i: number) => (
                              <li key={i} className="flex items-center gap-1.5">
                                <Check size={12} className="text-emerald-500" />
                                <span className="truncate">{b}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="flex items-center gap-2 pt-3 border-t border-gray-100">
                          <button
                            onClick={() => openEditPlan(plan)}
                            className="btn-secondary py-1.5 px-3 text-xs flex-1 flex items-center justify-center gap-1"
                          >
                            <Edit2 size={12} /> Editar
                          </button>
                          <button
                            onClick={() => handleTogglePlan(plan.id, plan.is_active)}
                            className={`py-1.5 px-3 text-xs font-bold rounded-xl transition-colors ${
                              plan.is_active
                                ? 'bg-gray-100 hover:bg-gray-200 text-gray-700'
                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
                            }`}
                          >
                            {plan.is_active ? 'Desativar' : 'Ativar'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SUBTAB 5: Subscrições Ativas */}
              {verifSubTab === 'active_subs' && (
                <div className="space-y-4">
                  {activeSubscriptions.length === 0 ? (
                    <div className="bg-white rounded-3xl p-12 text-center border border-dashed border-gray-200">
                      <p className="text-xs text-gray-400">Nenhuma subscrição ativa registada no sistema.</p>
                    </div>
                  ) : (
                    activeSubscriptions.map((sub: any) => (
                      <div key={sub.id} className="card-konecta p-5 bg-white border border-gray-200 rounded-2xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-sm text-konecta-navy">
                              {sub.profiles?.display_name || sub.profiles?.full_name || sub.user_id}
                            </span>
                            <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                              {sub.subscription_plans?.name || 'Plano Ativo'}
                            </span>
                          </div>
                          <p className="text-xs text-gray-500">
                            Início: {new Date(sub.started_at || sub.created_at).toLocaleDateString('pt-AO')} · Estado: {sub.status}
                          </p>
                        </div>
                        <span className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                          <CheckCircle size={14} /> Ativo
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* METRICS SECTION (DASHBOARD COMPLETO EM TEMPO REAL) */}
      {activeTab === 'metrics' && (
        <section className="space-y-8 mb-12">
          <div>
            <h3 className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-gray-400 mb-4">
              {t('admin.ecosystem_metrics')}
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3.5">
              <div
                onClick={() => setActiveTab('users')}
                className="card-konecta p-4 text-center bg-white border border-gray-100 cursor-pointer hover:border-konecta-gold/50 transition-colors"
              >
                <span className="text-2xl font-black text-konecta-navy block mb-0.5 tabular-nums">{metrics.users}</span>
                <span className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-gray-400">Utilizadores</span>
              </div>
              <div className="card-konecta p-4 text-center bg-white border border-emerald-100">
                <span className="text-2xl font-black text-emerald-600 block mb-0.5 tabular-nums">{metrics.activeUsers}</span>
                <span className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-emerald-700/80">Ativos (15m)</span>
              </div>
              <div className="card-konecta p-4 text-center bg-white border border-gray-100">
                <span className="text-2xl font-black text-konecta-navy block mb-0.5 tabular-nums">{metrics.posts}</span>
                <span className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-gray-400">Publicações</span>
              </div>
              <div className="card-konecta p-4 text-center bg-white border border-gray-100">
                <span className="text-2xl font-black text-konecta-navy block mb-0.5 tabular-nums">{metrics.reels}</span>
                <span className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-gray-400">Reels</span>
              </div>
              <div className="card-konecta p-4 text-center bg-white border border-gray-100">
                <span className="text-2xl font-black text-konecta-navy block mb-0.5 tabular-nums">{metrics.organizations}</span>
                <span className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-gray-400">Empresas</span>
              </div>
              <div className="card-konecta p-4 text-center bg-white border border-gray-100">
                <span className="text-2xl font-black text-konecta-navy block mb-0.5 tabular-nums">{metrics.communities}</span>
                <span className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-gray-400">{t('nav.communities')}</span>
              </div>
              <div
                onClick={() => setActiveTab('moderation')}
                className="card-konecta p-4 text-center bg-white border border-red-100 cursor-pointer hover:border-red-300 transition-colors"
              >
                <span className="text-2xl font-black text-red-600 block mb-0.5 tabular-nums">{metrics.reports}</span>
                <span className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-red-700/80">Denúncias Pend.</span>
              </div>
              <div
                onClick={() => setActiveTab('verification_plans')}
                className="card-konecta p-4 text-center bg-white border border-amber-100 cursor-pointer hover:border-amber-300 transition-colors"
              >
                <span className="text-2xl font-black text-konecta-gold block mb-0.5 tabular-nums">
                  {metrics.pendingVerifications || pendingVerifsCount}
                </span>
                <span className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-amber-800/80">Verific. Pend.</span>
              </div>
            </div>
          </div>

          <Suspense
            fallback={
              <div className="h-[380px] rounded-3xl bg-white border border-gray-100 flex items-center justify-center text-xs font-semibold text-gray-400">
                A carregar gráficos de engajamento...
              </div>
            }
          >
            <AdminEngagementCharts refreshSignal={engagementRefreshTick} />
          </Suspense>

          {/* Histórico de Atividades Administrativas */}
          <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h4 className="text-sm font-bold text-konecta-navy flex items-center gap-2">
                <Activity size={16} className="text-konecta-gold" />
                Histórico Recente de Atividades & Moderação
              </h4>
              <span className="text-xs font-bold text-gray-400">{recentActivity.length} registos</span>
            </div>
            {recentActivity.length === 0 ? (
              <p className="text-xs text-gray-400 py-4 text-center">Nenhuma atividade administrativa recente registada.</p>
            ) : (
              <div className="space-y-2">
                {recentActivity.slice(0, 10).map((act: any) => (
                  <div key={act.id} className="p-3 rounded-2xl bg-gray-50 border border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full bg-konecta-navy text-konecta-gold text-[10px] font-black uppercase">
                        {act.action}
                      </span>
                      <span className="font-bold text-konecta-navy">{act.moderator_name || 'Administrador'}</span>
                      <span className="text-gray-500">em {act.target_type}</span>
                      {act.reason && <span className="text-gray-700">— {act.reason}</span>}
                    </div>
                    <span className="text-[11px] text-gray-400 shrink-0">
                      {new Date(act.created_at).toLocaleString('pt-AO')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* MUSIC SECTION */}
      {activeTab === 'music' && (
        <section>
          <MusicManager user={user} />
        </section>
      )}

      {/* PLATFORM REGISTRY SECTION (LAZY-LOADED) */}
      {activeTab === 'registry' && (
        <Suspense
          fallback={
            <div className="p-12 flex items-center justify-center">
              <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-konecta-navy" />
            </div>
          }
        >
          <PlatformRegistryPanel />
        </Suspense>
      )}

      {/* POSTS & SUPABASE RLS DIAGNOSTIC TOOL */}
      {activeTab === 'rls_debug' && (
        <Suspense
          fallback={
            <div className="p-12 flex items-center justify-center">
              <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-konecta-navy" />
            </div>
          }
        >
          <PostsRlsDiagnosticPanel user={user} />
        </Suspense>
      )}

      {/* ANDROID APK DISTRIBUTION */}
      {activeTab === 'apk' && (
        <section>
          <KonectaApkAdmin supabase={supabase} />
        </section>
      )}

      {/* EMAIL CAMPAIGNS */}
      {activeTab === 'email_campaigns' && (
        <Suspense
          fallback={
            <div className="p-12 flex items-center justify-center">
              <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-konecta-navy" />
            </div>
          }
        >
          <EmailCampaigns supabase={supabase} />
        </Suspense>
      )}

      {/* NOVIDADES DO RODAPÉ GERAL & LINK OFICIAL DA PLATAFORMA */}
      {activeTab === 'news' && (
        <section className="space-y-6">
          {/* Card 1: Link Oficial da Plataforma */}
          <form onSubmit={handleSavePlatformLink} className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-4">
              <div>
                <h3 className="text-lg font-bold text-konecta-navy flex items-center gap-2">
                  <Link2 size={18} className="text-konecta-gold" />
                  Link Oficial da Plataforma
                </h3>
                <p className="text-xs text-gray-500">
                  Serve de referência oficial para ligações geradas ao partilhar conteúdos e perfis.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPlatformLinkInput(getPublicAppUrl());
                }}
                className="text-xs font-bold text-konecta-navy hover:text-konecta-gold transition-colors self-start sm:self-auto"
              >
                Usar Link Atual da App
              </button>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Globe size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="url"
                  required
                  value={platformLinkInput}
                  onChange={(e) => setPlatformLinkInput(e.target.value)}
                  placeholder={DEFAULT_PUBLIC_APP_URL}
                  className="input-konecta w-full pl-10 text-xs font-medium"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(platformLinkInput);
                  showToast('Link copiado!', 'success');
                }}
                className="px-4 py-2.5 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-xs font-bold text-konecta-navy flex items-center justify-center gap-1.5"
              >
                <Copy size={14} /> Copiar
              </button>
              <button
                type="submit"
                disabled={savingPlatformLink}
                className="btn-primary py-2.5 px-6 text-xs font-bold flex items-center justify-center gap-2"
              >
                {savingPlatformLink ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                Guardar Link
              </button>
            </div>
          </form>

          {/* Card 2: Publicar / Editar Novidade no Rodapé Geral */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form onSubmit={handleSaveNews} className="lg:col-span-5 bg-white p-6 rounded-3xl border border-gray-100 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <h3 className="text-base font-bold text-konecta-navy flex items-center gap-2">
                  <RealMegaphoneIcon size={18} />
                  {editingNewsId ? 'Editar Novidade' : 'Publicar Novidade no Rodapé'}
                </h3>
                {editingNewsId && (
                  <button
                    type="button"
                    onClick={resetNewsForm}
                    className="text-xs font-bold text-gray-500 hover:text-gray-900"
                  >
                    Cancelar edição
                  </button>
                )}
              </div>

              {pinnableVideos.length > 0 && !editingNewsId && (
                <div className="p-3.5 rounded-2xl bg-[#F4F6FA] border border-gray-200 space-y-2">
                  <label className="block text-xs font-bold text-konecta-navy">
                    Fixar Vídeo Existente nos Destaques (Rápido)
                  </label>
                  <select
                    value={selectedNewsContentType === 'video' ? (selectedNewsContentId || '') : ''}
                    onChange={(e) => {
                      const vidId = e.target.value;
                      if (!vidId) {
                        setSelectedNewsContentType(null);
                        setSelectedNewsContentId(null);
                        return;
                      }
                      const found = pinnableVideos.find((v) => v.id === vidId);
                      if (!found) return;
                      setSelectedNewsContentType('video');
                      setSelectedNewsContentId(found.id);
                      setNewsTitle(
                        (found.caption || `Vídeo de ${found.author_name}`).slice(0, 60)
                      );
                      setNewsSummary(
                        found.caption || `Vídeo em destaque publicado por ${found.author_name}.`
                      );
                      setNewsTag('Vídeo em Destaque');
                      setNewsLinkUrl(`/v/${found.id}`);
                      if (found.thumbnail_url) setNewsImageUrl(found.thumbnail_url);
                      setNewsPriority(10);
                    }}
                    className="input-konecta w-full text-xs bg-white"
                  >
                    <option value="">Selecionar um vídeo publicado para fixar...</option>
                    {pinnableVideos.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.author_name}: {(v.caption || 'Vídeo sem descrição').slice(0, 55)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Título da Novidade <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newsTitle}
                  onChange={(e) => setNewsTitle(e.target.value)}
                  placeholder="Ex: Nova Biblioteca de Música e Reels Sincronizados"
                  className="input-konecta w-full text-xs"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Etiqueta</label>
                  <select
                    value={newsTag}
                    onChange={(e) => setNewsTag(e.target.value)}
                    className="input-konecta w-full text-xs"
                  >
                    <option value="Novidade">Novidade</option>
                    <option value="Destaque">Destaque</option>
                    <option value="Vídeo em Destaque">Vídeo em Destaque</option>
                    <option value="Organização em Destaque">Organização em Destaque</option>
                    <option value="Escritor em Destaque">Escritor em Destaque</option>
                    <option value="Atualização">Atualização</option>
                    <option value="Reels">Reels</option>
                    <option value="Biblioteca">Biblioteca</option>
                    <option value="Comunidade">Comunidade</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Prioridade</label>
                  <select
                    value={newsPriority}
                    onChange={(e) => setNewsPriority(Number(e.target.value))}
                    className="input-konecta w-full text-xs"
                  >
                    <option value={0}>Normal (0)</option>
                    <option value={5}>Destaque (5)</option>
                    <option value={10}>Máxima (10)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Duração</label>
                  <select
                    value={newsDuration}
                    onChange={(e) => setNewsDuration(e.target.value as any)}
                    className="input-konecta w-full text-xs"
                  >
                    <option value="24h">24 horas</option>
                    <option value="3d">3 dias</option>
                    <option value="7d">7 dias</option>
                    <option value="30d">30 dias</option>
                    <option value="permanent">Permanente</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-bold text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newsIsActive}
                  onChange={(e) => setNewsIsActive(e.target.checked)}
                  className="rounded text-konecta-navy focus:ring-konecta-navy"
                />
                Visível no rodapé geral
              </label>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Resumo / Descrição</label>
                <textarea
                  rows={3}
                  value={newsSummary}
                  onChange={(e) => setNewsSummary(e.target.value)}
                  placeholder="Descreva brevemente o lançamento ou novidade para os utilizadores..."
                  className="input-konecta w-full text-xs resize-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-gray-700">Rota ou Link de Destino (Opcional)</label>
                  <button
                    type="button"
                    onClick={() => setNewsLinkUrl(platformLinkInput)}
                    className="text-[11px] font-bold text-konecta-navy hover:text-konecta-gold"
                  >
                    Inserir link oficial
                  </button>
                </div>
                <input
                  type="text"
                  value={newsLinkUrl}
                  onChange={(e) => setNewsLinkUrl(e.target.value)}
                  placeholder="/v/..., /p/..., /c/..., /organizations/... ou https://..."
                  className="input-konecta w-full text-xs"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-gray-700">Imagem de Destaque / Rodapé</label>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 cursor-pointer text-xs font-semibold transition-colors">
                    <Plus size={15} />
                    <span>{uploadingNewsImage ? 'A carregar imagem...' : 'Carregar Imagem'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadingNewsImage(true);
                        try {
                          const res = await uploadMediaToCloudinary(file, undefined, { kind: 'post', userId: user?.id });
                          setNewsImageUrl(res.secure_url);
                          showToast('Imagem carregada com sucesso!', 'success');
                        } catch (err: any) {
                          showToast(err?.message || 'Erro ao carregar imagem.', 'error');
                        } finally {
                          setUploadingNewsImage(false);
                        }
                      }}
                      disabled={uploadingNewsImage}
                    />
                  </label>
                  {newsImageUrl && (
                    <button
                      type="button"
                      onClick={() => setNewsImageUrl('')}
                      className="text-xs text-red-500 font-bold hover:underline"
                    >
                      Remover
                    </button>
                  )}
                </div>
                {newsImageUrl && (
                  <div className="relative rounded-2xl overflow-hidden max-h-40 bg-gray-100 border border-gray-200">
                    <img src={newsImageUrl} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-gray-700">Música de Destaque (Opcional)</label>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowNewsMusicModal(true)}
                    className="min-h-[42px] flex items-center gap-2 px-4 py-2 rounded-xl bg-konecta-navy/5 hover:bg-konecta-navy/10 text-konecta-navy border border-konecta-navy/15 text-xs font-semibold transition-colors"
                  >
                    <Music size={15} />
                    <span>{newsMusic ? 'Alterar Música' : 'Selecionar Música'}</span>
                  </button>
                  {newsMusic && (
                    <button
                      type="button"
                      onClick={() => {
                        setNewsMusic(null);
                        setNewsMusicSnippet(null);
                      }}
                      className="min-h-[42px] px-2 text-xs text-red-500 font-bold hover:underline"
                    >
                      Remover música
                    </button>
                  )}
                </div>
                {newsMusic && (
                  <div className="pt-1">
                    <PostAudioPlayer
                      postId={editingNewsId || 'admin-news-preview'}
                      track={newsMusic}
                      audioUrl={newsMusic.audio_url}
                      startMs={newsMusicSnippet?.startMs ?? 0}
                      endMs={newsMusicSnippet?.endMs ?? null}
                    />
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={savingNews || uploadingNewsImage}
                className="btn-primary w-full py-3 text-xs font-bold flex items-center justify-center gap-2"
              >
                {savingNews ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
                {savingNews ? 'A guardar...' : editingNewsId ? 'Guardar Alterações' : 'Publicar no Rodapé Geral'}
              </button>
            </form>

            {/* Lista de Novidades e Destaques Publicados */}
            <div className="lg:col-span-7 bg-white p-6 rounded-3xl border border-gray-100 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                <div>
                  <h3 className="text-base font-bold text-konecta-navy">Destaques & Novidades no Rodapé (`platform_pins`)</h3>
                  <p className="text-xs text-gray-500">Armazenados permanentemente no Supabase com atualização em tempo real.</p>
                </div>
                <span className="text-xs font-bold text-gray-400 tabular-nums">{platformNewsItems.length} itens</span>
              </div>

              {platformNewsItems.length === 0 ? (
                <div className="py-12 text-center text-gray-400 text-xs">
                  Nenhum destaque publicado ainda. Utilize o formulário ao lado ou o menu de conteúdos para afixar.
                </div>
              ) : (
                <div className="space-y-3">
                  {platformNewsItems.map((item) => (
                    <div
                      key={item.id}
                      className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-start justify-between gap-3 ${
                        item.is_active ? 'bg-white border-gray-200' : 'bg-gray-50 border-gray-200/60 opacity-75'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row gap-3.5 flex-1 min-w-0">
                        {(item.video_url || item.image_url || item.thumbnail_url || item.content_type === 'reel') && (
                          <RealContentMediaPreview
                            contentType={item.content_type}
                            imageUrl={item.image_url}
                            videoUrl={item.video_url}
                            thumbnailUrl={item.thumbnail_url}
                            title={item.title}
                            variant="admin-compact"
                            onOpenImage={(url) => setNewsLightboxUrl(url)}
                          />
                        )}
                        <div className="space-y-1 flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[10px] font-black uppercase tracking-widest text-konecta-gold">
                              {item.tag || item.content_type || 'Destaque'}
                            </span>
                            {Number(item.priority) > 0 && (
                              <span className="text-[10px] font-bold bg-konecta-navy text-white px-2 py-0.5 rounded-full">
                                Prioridade {item.priority}
                              </span>
                            )}
                            <span className="text-[11px] text-gray-400">
                              · {new Date(item.created_at).toLocaleDateString('pt-AO')}
                            </span>
                            <span
                              className={`text-[10px] font-bold uppercase ${
                                item.is_active ? 'text-emerald-600' : 'text-gray-400'
                              }`}
                            >
                              · {item.is_active ? 'Ativo' : 'Oculto'}
                            </span>
                            {item.expires_at ? (
                              <span className="text-[10px] text-amber-700 font-semibold">
                                · Expira: {new Date(item.expires_at).toLocaleDateString('pt-AO')}
                              </span>
                            ) : (
                              <span className="text-[10px] text-gray-400">· Permanente</span>
                            )}
                          </div>
                          <h4 className="text-sm font-bold text-konecta-navy">{item.title}</h4>
                          {item.summary && (
                            <p className="text-xs text-gray-600 leading-relaxed">{item.summary}</p>
                          )}
                          {(item.music_track || item.audio_url) && (
                            <div className="pt-1">
                              <PostAudioPlayer
                                postId={item.id}
                                track={item.music_track}
                                audioUrl={item.audio_url}
                                startMs={item.music_start_ms}
                                endMs={item.music_end_ms}
                                volume={item.music_volume}
                              />
                            </div>
                          )}
                          {(item.route || item.link_url) && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-konecta-navy pt-1">
                              <ExternalLink size={12} /> {item.route || item.link_url}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleNewsActive(item)}
                          title={item.is_active ? 'Ocultar do rodapé' : 'Ativar no rodapé'}
                          className="p-2 rounded-xl border border-gray-200 hover:bg-gray-100 text-konecta-navy transition-colors"
                        >
                          {item.is_active ? <ToggleRight size={17} className="text-emerald-600" /> : <ToggleLeft size={17} className="text-gray-400" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNewsId(item.id);
                            setNewsTitle(item.title || '');
                            setNewsSummary(item.summary || '');
                            setNewsTag(item.tag || 'Novidade');
                            setNewsLinkUrl(item.route || item.link_url || '');
                            setNewsImageUrl(item.image_url || '');
                            setNewsPriority(Number(item.priority) || 0);
                            setNewsIsActive(item.is_active !== false);
                            setNewsMusic(
                              item.music_track ||
                                (item.audio_url
                                  ? {
                                      id: item.music_track_id || item.id,
                                      title: 'Música em destaque',
                                      artist: '',
                                      audio_url: item.audio_url,
                                      source_type: 'uploaded',
                                      status: 'published',
                                      created_at: item.created_at || new Date().toISOString()
                                    }
                                  : null)
                            );
                            setNewsMusicSnippet(
                              item.music_track || item.audio_url
                                ? {
                                    startMs: Number(item.music_start_ms) || 0,
                                    endMs: item.music_end_ms != null ? Number(item.music_end_ms) : null
                                  }
                                : null
                            );
                          }}
                          title="Editar destaque"
                          className="p-2 rounded-xl border border-gray-200 hover:bg-gray-100 text-konecta-navy transition-colors"
                        >
                          <Edit2 size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteNews(item.id)}
                          title="Remover novidade"
                          className="p-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-600 transition-colors"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          <MusicTrackPickerModal
            isOpen={showNewsMusicModal}
            onClose={() => setShowNewsMusicModal(false)}
            selectedTrackId={newsMusic?.id || null}
            onSelectTrack={(track, snippet) => {
              setNewsMusic(track);
              setNewsMusicSnippet(snippet || { startMs: 0, endMs: null });
            }}
          />
        </section>
      )}
        </div>
      )}

      {/* MODAL: INSPECTOR & REVIEW WITH TEMPORARY SIGNED URLS */}
      {inspectItem && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-2xl w-full border border-gray-100 shadow-2xl space-y-6 my-8 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <div>
                <span className="text-[10px] font-black uppercase text-konecta-gold tracking-wider">
                  Inspeção Oficial de Pedido
                </span>
                <h3 className="text-xl font-bold text-konecta-navy">
                  {inspectItem.type === 'profile'
                    ? 'Verificação de Perfil Pessoal'
                    : inspectItem.type === 'organization'
                    ? 'Verificação de Organização'
                    : 'Subscrição de Plano'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectItem(null)}
                className="text-gray-400 hover:text-gray-700 font-bold text-xs"
              >
                Fechar
              </button>
            </div>

            {/* Conteúdo do Pedido */}
            <div className="space-y-4 text-xs">
              {inspectItem.type === 'profile' && (() => {
                const meta = parseEvidenceMeta(inspectItem.data.evidence_url);
                return (
                  <div className="space-y-3 bg-gray-50/70 p-4 rounded-2xl border border-gray-200/60">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <span className="text-gray-400 font-bold block uppercase text-[10px]">Nome Completo</span>
                        <span className="font-bold text-gray-900">{meta.full_name || inspectItem.data.profiles?.full_name || '-'}</span>
                      </div>
                      <div>
                        <span className="text-gray-400 font-bold block uppercase text-[10px]">Nome da Conta (Handle)</span>
                        <span className="font-bold text-gray-900">{meta.account_handle || '-'}</span>
                      </div>
                      <div>
                        <span className="text-gray-400 font-bold block uppercase text-[10px]">Documento</span>
                        <span className="text-gray-800">{meta.id_type || 'BI'} nº {meta.id_number || '-'}</span>
                      </div>
                      <div>
                        <span className="text-gray-400 font-bold block uppercase text-[10px]">País</span>
                        <span className="text-gray-800">{meta.country || 'Angola'}</span>
                      </div>
                    </div>

                    {meta.reason && (
                      <div className="pt-2 border-t border-gray-200">
                        <span className="text-gray-400 font-bold block uppercase text-[10px]">Justificação</span>
                        <p className="text-gray-700 leading-relaxed mt-0.5">{meta.reason}</p>
                      </div>
                    )}
                  </div>
                );
              })()}

              {inspectItem.type === 'organization' && (() => {
                const meta = parseEvidenceMeta(inspectItem.data.evidence_url);
                return (
                  <div className="space-y-3 bg-gray-50/70 p-4 rounded-2xl border border-gray-200/60">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <span className="text-gray-400 font-bold block uppercase text-[10px]">Nome Oficial</span>
                        <span className="font-bold text-gray-900">{meta.organization_name || inspectItem.data.organizations?.name || '-'}</span>
                      </div>
                      <div>
                        <span className="text-gray-400 font-bold block uppercase text-[10px]">Nome Comercial</span>
                        <span className="font-bold text-gray-900">{meta.commercial_name || '-'}</span>
                      </div>
                      <div>
                        <span className="text-gray-400 font-bold block uppercase text-[10px]">NIF</span>
                        <span className="text-gray-800">{meta.nif || 'Não aplicável'}</span>
                      </div>
                      <div>
                        <span className="text-gray-400 font-bold block uppercase text-[10px]">Município / País</span>
                        <span className="text-gray-800">{meta.municipality || '-'} ({meta.country || 'Angola'})</span>
                      </div>
                    </div>

                    {meta.description && (
                      <div className="pt-2 border-t border-gray-200">
                        <span className="text-gray-400 font-bold block uppercase text-[10px]">Descrição da Atividade</span>
                        <p className="text-gray-700 leading-relaxed mt-0.5">{meta.description}</p>
                      </div>
                    )}
                  </div>
                );
              })()}

              {inspectItem.type === 'subscription' && (
                <div className="space-y-3 bg-gray-50/70 p-4 rounded-2xl border border-gray-200/60">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="text-gray-400 font-bold block uppercase text-[10px]">Utilizador</span>
                      <span className="font-bold text-gray-900">
                        {inspectItem.data.profiles?.display_name || inspectItem.data.profiles?.full_name || inspectItem.data.user_id}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-400 font-bold block uppercase text-[10px]">Plano Solicitado</span>
                      <span className="font-bold text-konecta-gold">{inspectItem.data.subscription_plans?.name}</span>
                    </div>
                    <div>
                      <span className="text-gray-400 font-bold block uppercase text-[10px]">Valor do Plano</span>
                      <span className="text-gray-800">
                        {inspectItem.data.subscription_plans?.price_amount ? Number(inspectItem.data.subscription_plans.price_amount).toLocaleString('pt-AO') : '-'} Kz
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-400 font-bold block uppercase text-[10px]">Referência Bancária</span>
                      <span className="font-mono text-gray-800">{inspectItem.data.payment_reference || '-'}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Documentos & Comprovativos Anexados com URLs temporários assinados */}
              <div className="space-y-2">
                <span className="text-[10px] font-black uppercase text-gray-400 tracking-wider block">
                  Documentos Enviados no Arquivo Privado:
                </span>
                <div className="grid sm:grid-cols-2 gap-2">
                  {/* Comprovativo de pagamento */}
                  {inspectItem.data.proof_path && (
                    <button
                      type="button"
                      onClick={() => handleOpenDoc(inspectItem.data.proof_path)}
                      className="p-3 rounded-xl border border-amber-200 bg-amber-50/50 hover:bg-amber-100/60 transition-colors flex items-center justify-between text-left text-xs font-bold text-amber-950"
                    >
                      <span className="flex items-center gap-1.5">
                        <FileText size={14} className="text-amber-700" /> Comprovativo de Pagamento
                      </span>
                      <ExternalLink size={13} className="text-amber-700" />
                    </button>
                  )}

                  {/* Documentos do perfil */}
                  {inspectItem.type === 'profile' && (() => {
                    const meta = parseEvidenceMeta(inspectItem.data.evidence_url);
                    return (
                      <>
                        {meta.doc_front_path && (
                          <button
                            type="button"
                            onClick={() => handleOpenDoc(meta.doc_front_path)}
                            className="p-3 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 transition-colors flex items-center justify-between text-left text-xs font-bold text-konecta-navy"
                          >
                            <span className="flex items-center gap-1.5">
                              <User size={14} className="text-blue-600" /> Frente do Documento
                            </span>
                            <ExternalLink size={13} className="text-gray-400" />
                          </button>
                        )}
                        {meta.doc_back_path && (
                          <button
                            type="button"
                            onClick={() => handleOpenDoc(meta.doc_back_path)}
                            className="p-3 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 transition-colors flex items-center justify-between text-left text-xs font-bold text-konecta-navy"
                          >
                            <span className="flex items-center gap-1.5">
                              <User size={14} className="text-blue-600" /> Verso do Documento
                            </span>
                            <ExternalLink size={13} className="text-gray-400" />
                          </button>
                        )}
                      </>
                    );
                  })()}

                  {/* Documentos da organização */}
                  {inspectItem.type === 'organization' && (() => {
                    const meta = parseEvidenceMeta(inspectItem.data.evidence_url);
                    return (
                      <>
                        {meta.registration_doc_path ? (
                          <button
                            type="button"
                            onClick={() => handleOpenDoc(meta.registration_doc_path)}
                            className="p-3 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 transition-colors flex items-center justify-between text-left text-xs font-bold text-konecta-navy"
                          >
                            <span className="flex items-center gap-1.5">
                              <Building size={14} className="text-konecta-gold" /> Alvará / Registo
                            </span>
                            <ExternalLink size={13} className="text-gray-400" />
                          </button>
                        ) : meta.is_registration_exempt ? (
                          <div className="p-3 rounded-xl border border-dashed border-gray-200 bg-gray-50 text-[11px] text-gray-500">
                            Registo Isento: {meta.registration_exempt_reason || 'Sim'}
                          </div>
                        ) : null}

                        {meta.rep_id_doc_path ? (
                          <button
                            type="button"
                            onClick={() => handleOpenDoc(meta.rep_id_doc_path)}
                            className="p-3 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 transition-colors flex items-center justify-between text-left text-xs font-bold text-konecta-navy"
                          >
                            <span className="flex items-center gap-1.5">
                              <User size={14} className="text-konecta-navy" /> ID Representante
                            </span>
                            <ExternalLink size={13} className="text-gray-400" />
                          </button>
                        ) : meta.is_rep_id_exempt ? (
                          <div className="p-3 rounded-xl border border-dashed border-gray-200 bg-gray-50 text-[11px] text-gray-500">
                            Representante Isento: {meta.rep_id_exempt_reason || 'Sim'}
                          </div>
                        ) : null}
                      </>
                    );
                  })()}
                </div>
              </div>

              {/* Justificação de Decisão / Nota Administrativa */}
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">
                  Nota Administrativa ou Justificação (opcional ou obrigatória em caso de rejeição):
                </label>
                <textarea
                  rows={2}
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  placeholder="Ex: Documento em conformidade, selo atribuído. Ou motivo detalhado da rejeição..."
                  className="input-konecta w-full text-xs resize-none"
                />
              </div>
            </div>

            {/* Ações de Decisão */}
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-4 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setInspectItem(null)}
                className="px-4 py-2.5 text-xs font-bold text-gray-500 hover:text-gray-800"
              >
                Voltar
              </button>

              {inspectItem.type !== 'subscription' && inspectItem.data.status === 'approved' && (
                <button
                  type="button"
                  disabled={processingReview}
                  onClick={() => handleReviewVerification('badge_suspended')}
                  className="py-2.5 px-4 text-xs font-bold text-orange-700 bg-orange-50 hover:bg-orange-100 rounded-xl transition-colors border border-orange-200 flex items-center gap-1.5"
                >
                  <Ban size={14} /> Suspender Selo
                </button>
              )}

              {inspectItem.type !== 'subscription' && inspectItem.data.status === 'badge_suspended' && (
                <button
                  type="button"
                  disabled={processingReview}
                  onClick={() => handleReviewVerification('reactivated')}
                  className="py-2.5 px-4 text-xs font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-xl transition-colors border border-emerald-200 flex items-center gap-1.5"
                >
                  <CheckCircle size={14} /> Reativar Selo
                </button>
              )}

              <button
                type="button"
                disabled={processingReview}
                onClick={() => {
                  if (inspectItem.type === 'subscription') handleReviewSubscription('rejected');
                  else handleReviewVerification('rejected');
                }}
                className="py-2.5 px-4 text-xs font-bold text-red-600 bg-red-50 hover:bg-red-100 rounded-xl transition-colors border border-red-200 flex items-center gap-1.5"
              >
                <XCircle size={14} /> Rejeitar Pedido
              </button>

              <button
                type="button"
                disabled={processingReview}
                onClick={() => {
                  if (inspectItem.type === 'subscription') handleReviewSubscription('approved');
                  else handleReviewVerification('approved');
                }}
                className="btn-primary py-2.5 px-6 text-xs font-bold flex items-center gap-1.5"
              >
                {processingReview ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle size={14} />}
                Aprovar & Ativar Selo/Plano
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CRIAR OU EDITAR PLANO DE SUBSCRIÇÃO */}
      {showPlanModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-lg w-full border border-gray-100 shadow-2xl space-y-6 my-8 animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-gray-100 pb-4">
              <div>
                <span className="text-[10px] font-black uppercase text-amber-700 tracking-wider">Gestão de Planos</span>
                <h3 className="text-xl font-bold text-konecta-navy">
                  {editingPlanId ? 'Editar Plano de Subscrição' : 'Criar Novo Plano de Subscrição'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowPlanModal(false)}
                className="text-gray-400 hover:text-gray-700 font-bold text-xs"
              >
                Fechar
              </button>
            </div>

            <form onSubmit={handleSavePlan} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">
                  Nome do Plano <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={planFormName}
                  onChange={(e) => setPlanFormName(e.target.value)}
                  placeholder="Ex: Pro Inovador"
                  className="input-konecta w-full text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">
                  Descrição
                </label>
                <input
                  type="text"
                  value={planFormDesc}
                  onChange={(e) => setPlanFormDesc(e.target.value)}
                  placeholder="Ex: Para acelerar ideias e obter selo exclusivo"
                  className="input-konecta w-full text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Preço em Kz <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="500"
                    value={planFormPrice}
                    onChange={(e) => setPlanFormPrice(e.target.value)}
                    className="input-konecta w-full text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Duração em Dias <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={planFormDuration}
                    onChange={(e) => setPlanFormDuration(e.target.value)}
                    className="input-konecta w-full text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">
                  Benefícios (um por linha)
                </label>
                <textarea
                  rows={4}
                  value={planFormBenefits}
                  onChange={(e) => setPlanFormBenefits(e.target.value)}
                  placeholder="Vantagem 1&#10;Vantagem 2"
                  className="input-konecta w-full text-xs resize-none"
                />
              </div>

              {!editingPlanId && (
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">
                    Limites
                  </label>
                  <input
                    type="text"
                    value={planFormLimits}
                    onChange={(e) => setPlanFormLimits(e.target.value)}
                    placeholder="Ex: Até 50 projetos e mensagens ilimitadas"
                    className="input-konecta w-full text-xs"
                  />
                </div>
              )}

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="featuredPlanCheckAdmin"
                  checked={planFormFeatured}
                  onChange={(e) => setPlanFormFeatured(e.target.checked)}
                  className="rounded text-konecta-gold focus:ring-konecta-gold"
                />
                <label htmlFor="featuredPlanCheckAdmin" className="text-xs font-bold text-gray-700 cursor-pointer">
                  Marcar como Plano em Destaque ("Recomendado")
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setShowPlanModal(false)}
                  className="px-4 py-2.5 text-xs font-bold text-gray-500 hover:text-gray-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingPlan}
                  className="btn-gold py-2.5 px-6 text-xs font-bold flex items-center gap-2"
                >
                  {savingPlan ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
                  {savingPlan ? 'A guardar...' : editingPlanId ? 'Guardar Alterações' : 'Criar Plano'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* LIGHTBOX DE MÉDIA DOS DESTAQUES DO RODAPÉ */}
      {newsLightboxUrl && (
        <div
          className="fixed inset-0 z-[70] bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setNewsLightboxUrl(null)}
        >
          <button
            type="button"
            onClick={() => setNewsLightboxUrl(null)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
            aria-label="Fechar imagem"
          >
            <XCircle size={20} />
          </button>
          <img
            src={newsLightboxUrl}
            alt="Pré-visualização do destaque"
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[88vh] rounded-2xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
      <ModernPublishProgressModal
        isOpen={savingNews}
        subtitle="A publicar destaque na plataforma."
      />
    </div>
  );
};

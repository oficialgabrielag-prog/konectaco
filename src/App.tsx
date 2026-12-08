import React, { useState, useEffect, useRef, Suspense } from 'react';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { BottomNav } from './components/BottomNav';
import { Home } from './pages/Home';
import { Verification } from './pages/Verification';
import { CreateSheet } from './components/CreateSheet';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { KonectaRealtimeService } from './lib/realtime';
import { d1Client } from './lib/d1Client';
import { supabase } from './lib/supabaseClient';
import { Idea, Challenge, Project, NotificationItem, ProfileUpdate, Profile as UserProfile, Community } from './types';
import { OfflineIndicator } from './components/PWAComponents';
import { motion, AnimatePresence } from 'motion/react';
import { useUI, useHideBottomNav } from './context/UIContext';
import { useStories } from './context/StoriesContext';
import { ShareSheet } from './components/ShareSheet';
import { PostCreationBox } from './components/PostCreationBox';
import { CreateStoryModal } from './components/CreateStoryModal';
import { StoryViewerModal } from './components/StoryViewerModal';
import { KonectaLogoIntro } from './components/KonectaLogoIntro';
import { BellRing } from 'lucide-react';
import { lazyWithRetry } from './lib/lazyWithRetry';
import { refreshPinnedItems } from './lib/pinnedContent';
import { globalPlayback } from './lib/globalPlaybackManager';
import { PayPalPromotionReturnHandler } from './components/PromotePostButton';
import { PostLikesModal } from './components/PostLikesModal';
import { MusicFullscreenModal } from './components/MusicFullscreenModal';
import { initNotificationAudioUnlock, playNotificationSound } from './lib/notificationSound';

const Explore = lazyWithRetry(() => import('./pages/Explore').then(m => ({ default: m.Explore })));
const Highlights = lazyWithRetry(() => import('./pages/Highlights').then(m => ({ default: m.Highlights })));
const CreateIdea = lazyWithRetry(() => import('./pages/CreateIdea').then(m => ({ default: m.CreateIdea })));
const Challenges = lazyWithRetry(() => import('./pages/Challenges').then(m => ({ default: m.Challenges })));
const Projects = lazyWithRetry(() => import('./pages/Projects').then(m => ({ default: m.Projects })));
const CommunityPage = lazyWithRetry(() => import('./pages/Community').then(m => ({ default: m.Community })));
const Profile = lazyWithRetry(() => import('./pages/Profile').then(m => ({ default: m.Profile })));
const PublicProfile = lazyWithRetry(() => import('./pages/PublicProfile').then(m => ({ default: m.PublicProfile })));
const Notifications = lazyWithRetry(() => import('./pages/Notifications').then(m => ({ default: m.Notifications })));
const PostDetail = lazyWithRetry(() => import('./pages/PostDetail').then(m => ({ default: m.PostDetail })));
const Dashboard = lazyWithRetry(() => import('./pages/Dashboard').then(m => ({ default: m.Dashboard })));
const Communities = lazyWithRetry(() => import('./pages/Communities').then(m => ({ default: m.Communities })));
const CommunitySettings = lazyWithRetry(() => import('./pages/CommunitySettings').then(m => ({ default: m.CommunitySettings })));
const CommunityFeedPage = lazyWithRetry(() => import('./pages/CommunityFeedPage').then(m => ({ default: m.CommunityFeedPage })));
const Events = lazyWithRetry(() => import('./pages/Events').then(m => ({ default: m.Events })));
const Messages = lazyWithRetry(() => import('./pages/Messages').then(m => ({ default: m.Messages })));
const Search = lazyWithRetry(() => import('./pages/Search').then(m => ({ default: m.Search })));
const Pricing = lazyWithRetry(() => import('./pages/Pricing').then(m => ({ default: m.Pricing })));
const Admin = lazyWithRetry(() => import('./pages/Admin').then(m => ({ default: m.Admin })));

const CommunityDetail = lazyWithRetry(() => import('./pages/CommunityDetail').then(m => ({ default: m.CommunityDetail })));
const ProjectDetail = lazyWithRetry(() => import('./pages/ProjectDetail').then(m => ({ default: m.ProjectDetail })));
const IdeaDetail = lazyWithRetry(() => import('./pages/IdeaDetail').then(m => ({ default: m.IdeaDetail })));
const Organizations = lazyWithRetry(() => import('./pages/Organizations').then(m => ({ default: m.Organizations })));
const OrganizationDetail = lazyWithRetry(() => import('./pages/OrganizationDetail').then(m => ({ default: m.OrganizationDetail })));
const DigitalLibrary = lazyWithRetry(() => import('./pages/DigitalLibrary').then(m => ({ default: m.DigitalLibrary })));
const Settings = lazyWithRetry(() => import('./pages/Settings').then(m => ({ default: m.Settings })));
const PolicyCenter = lazyWithRetry(() => import('./pages/PolicyCenter').then(m => ({ default: m.PolicyCenter })));
const HelpSupport = lazyWithRetry(() => import('./pages/HelpSupport').then(m => ({ default: m.HelpSupport })));
const PrivacyPolicyPage = lazyWithRetry(() => import('./pages/PrivacyPolicyPage').then(m => ({ default: m.PrivacyPolicyPage })));
const Plans = lazyWithRetry(() => import('./pages/Plans').then(m => ({ default: m.Plans })));
const MenuPage = lazyWithRetry(() => import('./pages/MenuPage').then(m => ({ default: m.MenuPage })));
const KonectaApkDownload = lazyWithRetry(() => import('./components/KonectaAppDownloads').then(m => ({ default: m.KonectaApkDownload })));
import VideosPage from './pages/VideosPage';
import { Reels } from './pages/Reels';
import './pages/VideosPage.css';
const OnboardingModal = lazyWithRetry(() => import('./components/OnboardingModal').then(m => ({ default: m.OnboardingModal })));
const ImageViewerModal = lazyWithRetry(() => import('./components/ImageViewerModal').then(m => ({ default: m.ImageViewerModal })));
const FullscreenPostModal = lazyWithRetry(() => import('./components/FullscreenPostModal').then(m => ({ default: m.FullscreenPostModal })));
const EditPostModal = lazyWithRetry(() => import('./components/EditPostModal').then(m => ({ default: m.EditPostModal })));
import { AccessWall } from './components/AccessWall';

export default function App() {
  const [currentTab, setCurrentTab] = useState<string>('home');
  const tabHistoryRef = useRef<string[]>([]);
  const [selectedPost, setSelectedPost] = useState<Idea | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showIntro, setShowIntro] = useState(() => {
    if (typeof window === 'undefined') return true;
    return !new URLSearchParams(window.location.search).has('promotion');
  });
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [fullscreenImage, setFullscreenImage] = useState<string | null>(null);
  const [fullscreenPost, setFullscreenPost] = useState<any | null>(null);
  const [editingPost, setEditingPost] = useState<any | null>(null);
  const [likesModalTarget, setLikesModalTarget] = useState<{ id: string; type: 'post' | 'idea' } | null>(null);
  const [activeCommunitySlug, setActiveCommunitySlug] = useState<string | null>(null);
  const [activeCommunityId, setActiveCommunityId] = useState<string | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedIdeaId, setSelectedIdeaId] = useState<string | null>(null);
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [selectedReelId, setSelectedReelId] = useState<string | null>(null);
  const [messageTargetProfile, setMessageTargetProfile] = useState<UserProfile | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [activeOrgSlug, setActiveOrgSlug] = useState<string | null>(null);
  const [isMobileChatOpen, setIsMobileChatOpen] = useState(false);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  
  const { 
    isCreateSheetOpen, 
    setCreateSheetOpen, 
    isShareSheetOpen, 
    setShareSheetOpen, 
    shareData,
    setCreateIntent,
    isCreatePostModalOpen,
    setCreatePostModalOpen,
    isCreateStoryModalOpen,
    setCreateStoryModalOpen,
    setCurrentScreen,
    isBottomNavHidden,
    isFocusedReading,
    setFocusedReading,
    showToast
  } = useUI();
  const { activeStoryViewer, closeStoryViewer, openStoryById, refreshStories } = useStories();

  const [headerVisible, setHeaderVisible] = useState(true);
  const lastScrollYRef = useRef(0);

  // Resultado da confirmação de email (redirecionamento da função email-confirm).
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      const flag = url.searchParams.get('email_confirmed');
      if (flag === null) return;
      showToast(
        flag === '1'
          ? 'Subscrição confirmada. Obrigado!'
          : 'Link de confirmação inválido ou expirado. Pede um novo.',
        flag === '1' ? 'success' : 'error'
      );
      url.searchParams.delete('email_confirmed');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    } catch {
      /* ignorar */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      const lastScrollY = lastScrollYRef.current;
      if (currentScrollY > lastScrollY && currentScrollY > 70) {
        setHeaderVisible(false);
      } else if (currentScrollY < lastScrollY || currentScrollY <= 20) {
        setHeaderVisible(true);
      }
      lastScrollYRef.current = currentScrollY;
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    setHeaderVisible(true);
  }, [currentTab]);

  useEffect(() => {
    setCurrentScreen(currentTab);
    globalPlayback.stopAll();
    window.dispatchEvent(new CustomEvent('konecta-silence-all-audio'));
    if (currentTab !== 'post-detail' && currentTab !== 'idea-detail') {
      setFocusedReading(false);
    }
  }, [currentTab, setCurrentScreen, setFocusedReading]);

  useEffect(() => {
    const handleOpenChatEvent = (e: Event) => {
      const targetProfile = (e as CustomEvent<{ profile?: UserProfile }>).detail?.profile;
      if (!targetProfile) return;
      if (!user) {
        setCurrentTab('login');
        return;
      }
      setMessageTargetProfile(targetProfile);
      setCurrentTab('messages');
      window.scrollTo(0, 0);
    };
    window.addEventListener('konecta-open-chat', handleOpenChatEvent);
    return () => window.removeEventListener('konecta-open-chat', handleOpenChatEvent);
  }, [user]);

  useHideBottomNav('messages-mobile-chat', currentTab === 'messages' && isMobileChatOpen);

  const handleSelectCreateAction = (action: string) => {
    setCreateSheetOpen(false);
    if (!user) {
      navigateTab('login');
      return;
    }
    switch (action) {
      case 'post':
        setCreatePostModalOpen(true);
        break;
      case 'story':
        setCreateStoryModalOpen(true);
        break;
      case 'idea': 
        navigateTab('create');
        break;
      case 'book': 
        setCreateIntent('book');
        navigateTab('library');
        break;
    }
  };

  const openOrgDetail = (slug: string) => {
    setActiveOrgSlug(slug);
    navigateTab('org-detail');
  };

  const openBook = (bookId: string) => {
    setSelectedBookId(bookId);
    navigateTab('library');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openMessageToUser = (targetProfile: UserProfile) => {
    if (!user) {
      navigateTab('login');
      return;
    }
    setMessageTargetProfile(targetProfile);
    navigateTab('messages');
  };

  // App Data State (Strictly real data; fake/sample posts and records are removed)
  const [ideas, setIdeas] = useState<Idea[]>(() => {
    try {
      const cached = localStorage.getItem('konecta_cached_ideas');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) {
          const filtered = parsed.filter((i: any) => !i.id?.includes('can-'));
          return filtered;
        }
      }
      return [];
    } catch { return []; }
  });
  const [challenges, setChallenges] = useState<Challenge[]>(() => {
    try {
      const cached = localStorage.getItem('konecta_cached_challenges');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) {
          const filtered = parsed.filter((c: any) => !c.id?.includes('can-'));
          return filtered;
        }
      }
      return [];
    } catch { return []; }
  });
  const [projects, setProjects] = useState<Project[]>(() => {
    try {
      const cached = localStorage.getItem('konecta_cached_projects');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) {
          const filtered = parsed.filter((p: any) => !p.id?.includes('can-'));
          return filtered;
        }
      }
      return [];
    } catch { return []; }
  });
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [communities, setCommunities] = useState<Community[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    const initAuth = async () => {
      try {
        const d1Res = await d1Client.auth.me();
        if (d1Res.data?.user) {
          const authUser = d1Res.data.user;
          setUser(authUser);
          const isUserAdmin = await d1Client.isAdmin();
          setUserRole(isUserAdmin ? 'admin' : 'member');
          if (!authUser.user_metadata?.province) {
            setShowOnboarding(true);
          }
        } else {
          setUser(null);
        }
      } catch (err) {
        setUser(null);
      } finally {
        setLoading(false);
        fetchInitialData();
      }
    };

    initAuth();
  }, []);

  // Handle direct URLs via pathname (/p/:id, /r/:id, /i/:id, /c/:slug, /u/:username, /l/:id, /organizations/:slug, and top-level sections)
  useEffect(() => {
    const handleLocationRoute = async () => {
      const path = window.location.pathname.replace(/\/+$/, '') || '/';
      if (path === '/') return;

      if (path.startsWith('/s/')) {
        const storyId = path.replace('/s/', '').split('/')[0];
        if (storyId) {
          const opened = await openStoryById(storyId);
          if (!opened) {
            showToast('Este story não está disponível ou já expirou (24h).', 'info');
          }
        }
        return;
      }

      if (path.startsWith('/p/')) {
        const id = path.replace('/p/', '').split('/')[0];
        if (id) {
          try {
            let res = await d1Client.posts.getById(id);
            if (!res?.data) {
              res = await d1Client.ideas.getById(id);
            }
            if (res?.data) {
              setSelectedPost(res.data);
              setCurrentTab('post-detail');
            } else {
              setCurrentTab('explore');
            }
          } catch (e) {
            console.error('Erro ao resolver rota /p/:id:', e);
            setCurrentTab('home');
          }
        }
      } else if (path.startsWith('/r/')) {
        const reelId = path.replace('/r/', '').split('/')[0];
        setSelectedReelId(reelId ? decodeURIComponent(reelId) : null);
        setCurrentTab('reels');
      } else if (path.startsWith('/v/')) {
        const vidId = path.replace('/v/', '').split('/')[0];
        setSelectedVideoId(vidId ? decodeURIComponent(vidId) : null);
        setCurrentTab('videos');
      } else if (path.startsWith('/i/')) {
        const id = path.replace('/i/', '').split('/')[0];
        if (id) {
          setSelectedIdeaId(id);
          setCurrentTab('idea-detail');
        }
      } else if (path.startsWith('/c/')) {
        const slug = path.replace('/c/', '').split('/')[0];
        if (slug) {
          setActiveCommunitySlug(slug);
          setActiveCommunityId(slug);
          setCurrentTab('community-detail');
        }
      } else if (path.startsWith('/op/')) {
        const orgPostId = path.replace('/op/', '').split('/')[0];
        if (orgPostId) {
          try {
            const res = await d1Client.organizations.getPostById(orgPostId);
            if (res?.data?.organization?.slug) {
              setActiveOrgSlug(res.data.organization.slug);
              setCurrentTab('org-detail');
            } else {
              setCurrentTab('organizations');
            }
          } catch {
            setCurrentTab('organizations');
          }
        }
      } else if (path.startsWith('/u/')) {
        const uid = path.replace('/u/', '').split('/')[0];
        if (uid) {
          setSelectedUserId(uid);
          setCurrentTab('public-profile');
        }
      } else if (path.startsWith('/organizations/') || path.startsWith('/organizacoes/') || path.startsWith('/org/')) {
        const orgSlug = path.split('/').filter(Boolean)[1];
        if (orgSlug) {
          setActiveOrgSlug(decodeURIComponent(orgSlug));
          setCurrentTab('org-detail');
        } else {
          setCurrentTab('organizations');
        }
      } else if (path === '/organizations' || path === '/organizacoes') {
        setCurrentTab('organizations');
      } else if (path.startsWith('/privacy') || path.startsWith('/politica-privacidade')) {
        setCurrentTab('privacy-policy');
      } else if (path.startsWith('/l/')) {
        const bookId = path.replace('/l/', '').split('/')[0];
        setSelectedBookId(bookId || null);
        setCurrentTab('library');
      } else {
        const cleanSegment = path.replace(/^\//, '').split('/')[0].toLowerCase();
        const directTabMap: Record<string, string> = {
          home: 'home',
          explore: 'explore',
          explorar: 'explore',
          highlights: 'highlights',
          destaques: 'highlights',
          create: 'create',
          projects: 'projects',
          projetos: 'projects',
          community: 'community',
          feed: 'community',
          communities: 'communities',
          comunidades: 'communities',
          events: 'events',
          eventos: 'events',
          library: 'library',
          biblioteca: 'library',
          videos: 'videos',
          video: 'videos',
          'vídeos': 'videos',
          messages: 'messages',
          mensagens: 'messages',
          challenges: 'challenges',
          desafios: 'challenges',
          profile: 'profile',
          perfil: 'profile',
          notifications: 'notifications',
          notificacoes: 'notifications',
          pricing: 'pricing',
          plans: 'plans',
          planos: 'plans',
          settings: 'settings',
          configuracoes: 'settings',
          'policy-center': 'policy-center',
          help: 'help',
          ajuda: 'help',
          admin: 'admin',
          verification: 'verification',
          verificacao: 'verification',
          'verification-return': 'verification',
          search: 'search',
          pesquisa: 'search',
          dashboard: 'dashboard',
          painel: 'dashboard',
          download: 'download-app',
          'download-app': 'download-app',
          apk: 'download-app',
          app: 'download-app',
          baixar: 'download-app',
          login: 'login',
          register: 'register',
        };
        if (directTabMap[cleanSegment]) {
          setCurrentTab(directTabMap[cleanSegment]);
        }
      }
    };

    handleLocationRoute();
    window.addEventListener('popstate', handleLocationRoute);
    return () => window.removeEventListener('popstate', handleLocationRoute);
  }, []);

  const [activeToast, setActiveToast] = useState<{ title: string; body?: string } | null>(null);

  const realtimeRefreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seenNotificationIdsRef = useRef<Set<string> | null>(null);
  const prevUnreadMessagesRef = useRef<number | null>(null);
  const lastTrackedNotifUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    initNotificationAudioUnlock();
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const handleSwMessage = (event: MessageEvent) => {
        if (event.data?.type === 'KONECTA_PUSH_RECEIVED') {
          const pushData = event.data.data || {};
          const pushType = pushData.notification_type || pushData.type || pushData.data?.type || 'push';
          const pushKey = pushData.id || pushData.tag || pushData.data?.id;
          void playNotificationSound(pushType, pushKey ? `push_${pushKey}` : undefined);
          fetchNotifications();
          refreshUnreadMessagesCount();
        }
      };
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
      return () => {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      };
    }
  }, []);

  // Realtime notification, moderation, reels, and message channels
  useEffect(() => {
    const currentUserId = user?.id || null;
    if (lastTrackedNotifUserIdRef.current !== currentUserId) {
      lastTrackedNotifUserIdRef.current = currentUserId;
      seenNotificationIdsRef.current = null;
      prevUnreadMessagesRef.current = null;
    }

    const scheduleDataRefresh = () => {
      if (realtimeRefreshTimerRef.current) return;
      realtimeRefreshTimerRef.current = setTimeout(() => {
        realtimeRefreshTimerRef.current = null;
        fetchInitialData();
      }, 600);
    };

    let unsubscribeNotif: (() => void) | undefined;
    let unsubscribeAdminRecipients: (() => void) | undefined;
    let unsubscribeModActions: (() => void) | undefined;
    let unsubscribeMessages: (() => void) | undefined;
    let syncInterval: ReturnType<typeof setInterval> | undefined;

    if (user) {
      fetchNotifications();
      refreshUnreadMessagesCount();

      unsubscribeNotif = KonectaRealtimeService.subscribe('notifications', (payload: any) => {
        if (payload.new && payload.new.user_id === user.id) {
          const notifType = payload.new.notification_type || payload.new.type || 'system';
          const notifKey = payload.new.id ? `notif_${payload.new.id}` : undefined;
          if (payload.new.id && seenNotificationIdsRef.current) {
            seenNotificationIdsRef.current.add(String(payload.new.id));
          }
          void playNotificationSound(notifType, notifKey);
          fetchNotifications();
          if (payload.new.title) {
            setActiveToast({ title: payload.new.title, body: payload.new.body });
            setTimeout(() => setActiveToast(null), 4500);
          }
        }
      });

      unsubscribeAdminRecipients = KonectaRealtimeService.subscribe('admin_message_recipients', (payload: any) => {
        if (!payload?.new || payload.new.recipient_id === user.id) {
          const admKey = payload?.new?.id ? `adm_${payload.new.id}` : undefined;
          if (payload?.new?.id && seenNotificationIdsRef.current) {
            seenNotificationIdsRef.current.add(`adm_${payload.new.id}`);
          }
          void playNotificationSound('admin_message', admKey);
          fetchNotifications();
          setActiveToast({
            title: 'Novo comunicado da administração',
            body: 'Abre as notificações para ler a mensagem oficial.'
          });
          setTimeout(() => setActiveToast(null), 4500);
        }
      });

      unsubscribeModActions = KonectaRealtimeService.subscribe('moderation_actions', () => {
        fetchNotifications();
        scheduleDataRefresh();
      });

      unsubscribeMessages = KonectaRealtimeService.subscribe('messages', (payload: any) => {
        if (payload?.new && payload.new.sender_id && payload.new.sender_id !== user.id) {
          void playNotificationSound('message', payload.new.id ? `msg_${payload.new.id}` : undefined);
        }
        refreshUnreadMessagesCount();
      });

      syncInterval = setInterval(() => {
        if (document.visibilityState === 'visible') {
          fetchNotifications();
          refreshUnreadMessagesCount();
        }
      }, 15000);
    }

    const unsubscribeIdeas = KonectaRealtimeService.subscribe('ideas', scheduleDataRefresh);
    const unsubscribeProjects = KonectaRealtimeService.subscribe('projects', scheduleDataRefresh);
    const unsubscribeChallenges = KonectaRealtimeService.subscribe('challenges', scheduleDataRefresh);
    const unsubscribeProfiles = KonectaRealtimeService.subscribe('profiles', scheduleDataRefresh);
    const unsubscribePosts = KonectaRealtimeService.subscribe('posts', scheduleDataRefresh);
    const unsubscribePostMedia = KonectaRealtimeService.subscribe('post_media', scheduleDataRefresh);

    const handleNotificationsUpdated = () => {
      if (user) fetchNotifications();
    };
    const handleContentUpdated = () => {
      scheduleDataRefresh();
    };

    window.addEventListener('konecta-notifications-updated', handleNotificationsUpdated);
    window.addEventListener('konecta-posts-updated', handleContentUpdated);

    return () => {
      if (realtimeRefreshTimerRef.current) {
        clearTimeout(realtimeRefreshTimerRef.current);
        realtimeRefreshTimerRef.current = null;
      }
      if (syncInterval) clearInterval(syncInterval);
      if (unsubscribeNotif) unsubscribeNotif();
      if (unsubscribeAdminRecipients) unsubscribeAdminRecipients();
      if (unsubscribeModActions) unsubscribeModActions();
      if (unsubscribeMessages) unsubscribeMessages();
      unsubscribeIdeas();
      unsubscribeProjects();
      unsubscribeChallenges();
      unsubscribeProfiles();
      unsubscribePosts();
      unsubscribePostMedia();
      window.removeEventListener('konecta-notifications-updated', handleNotificationsUpdated);
      window.removeEventListener('konecta-posts-updated', handleContentUpdated);
    };
  }, [user]);

  // Online presence heartbeat
  useEffect(() => {
    if (!user) return;

    const pingPresence = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        await supabase
          .from('user_presence')
          .upsert({
            user_id: user.id,
            last_seen_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          }, { onConflict: 'user_id' });
      } catch (e) {
        // Silent ignore on background ping failure
      }
    };

    pingPresence();
    const interval = setInterval(pingPresence, 180000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        pingPresence();
        fetchNotifications();
        refreshUnreadMessagesCount();
      }
    };

    const handleWindowFocus = () => {
      fetchNotifications();
      refreshUnreadMessagesCount();
    };

    const handleOnlineRecovered = () => {
      pingPresence();
      fetchInitialData();
      fetchNotifications();
      refreshUnreadMessagesCount();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('konecta-online-recovered', handleOnlineRecovered);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('konecta-online-recovered', handleOnlineRecovered);
    };
  }, [user]);

  const fetchInitialData = async () => {
    // 1. STALE: Read immediately from localStorage cache
    try {
      const cachedIdeas = localStorage.getItem('konecta_cached_ideas');
      if (cachedIdeas) {
        const parsed = JSON.parse(cachedIdeas);
        if (Array.isArray(parsed) && parsed.length > 0) setIdeas(parsed);
      }
      const cachedChallenges = localStorage.getItem('konecta_cached_challenges');
      if (cachedChallenges) {
        const parsed = JSON.parse(cachedChallenges);
        if (Array.isArray(parsed) && parsed.length > 0) setChallenges(parsed);
      }
      const cachedProjects = localStorage.getItem('konecta_cached_projects');
      if (cachedProjects) {
        const parsed = JSON.parse(cachedProjects);
        if (Array.isArray(parsed) && parsed.length > 0) setProjects(parsed);
      }
    } catch (e) {}

    // 2. REVALIDATE: Fetch fresh data from Supabase
    try {
      void refreshPinnedItems(true);
      const [d1IdeasRes, d1ChallengesRes, d1ProjectsRes, d1ProfilesRes, d1CommunitiesRes] = await Promise.all([
        d1Client.ideas.list(30),
        d1Client.challenges.list(),
        d1Client.projects.list(),
        d1Client.profiles.list(),
        d1Client.communities.list()
      ]);

      if (d1IdeasRes.data) {
        const unique = Array.isArray(d1IdeasRes.data) ? d1IdeasRes.data : (d1IdeasRes.data.data || []);
        if (unique.length > 0) setIdeas(unique);
      }

      if (d1ChallengesRes.data) {
        const unique = Array.isArray(d1ChallengesRes.data) ? d1ChallengesRes.data : (d1ChallengesRes.data.data || []);
        if (unique.length > 0) setChallenges(unique);
      }

      if (d1ProjectsRes.data) {
        const unique = Array.isArray(d1ProjectsRes.data) ? d1ProjectsRes.data : (d1ProjectsRes.data.data || []);
        if (unique.length > 0) setProjects(unique);
      }
      
      if (d1ProfilesRes.data) {
        const unique = Array.isArray(d1ProfilesRes.data) ? d1ProfilesRes.data : (d1ProfilesRes.data.data || []);
        if (unique.length > 0) setProfiles(unique);
      }

      if (d1CommunitiesRes.data) {
        const unique = Array.isArray(d1CommunitiesRes.data) ? d1CommunitiesRes.data : (d1CommunitiesRes.data.data || []);
        if (unique.length > 0) setCommunities(unique);
      }
    } catch (err: any) {
      console.warn('Revalidação em segundo plano (Supabase):', err?.message || err);
    }
  };

  const fetchNotifications = async () => {
    if (!user) return;
    try {
      const d1Res = await d1Client.notifications.list();
      if (d1Res.data?.data) {
        const list = d1Res.data.data as any[];
        if (seenNotificationIdsRef.current === null) {
          seenNotificationIdsRef.current = new Set(list.map((n) => String(n.id)));
        } else {
          const unseenUnread = list.filter(
            (n) => !n.read_at && n.id && !seenNotificationIdsRef.current!.has(String(n.id))
          );
          if (unseenUnread.length > 0) {
            const newest = unseenUnread[0];
            void playNotificationSound(
              newest.notification_type || newest.type || 'system',
              `notif_${newest.id}`
            );
          }
          for (const n of list) {
            if (n.id) seenNotificationIdsRef.current.add(String(n.id));
          }
        }
        setNotifications(list);
      }
    } catch (err: any) {
      console.warn('Aviso ao carregar notificações:', err?.message || err);
    }
  };

  const refreshUnreadMessagesCount = async () => {
    if (!user) {
      prevUnreadMessagesRef.current = null;
      setUnreadMessagesCount(0);
      return;
    }
    try {
      const count = await d1Client.messages.getUnreadCount();
      if (prevUnreadMessagesRef.current !== null && count > prevUnreadMessagesRef.current) {
        void playNotificationSound('message', `unread_msg_${count}_${Math.floor(Date.now() / 1000)}`);
      }
      prevUnreadMessagesRef.current = count;
      setUnreadMessagesCount(count);
    } catch {}
  };

  const handleSignOut = async () => {
    try {
      await d1Client.auth.logout();
    } catch (e) {
      console.warn('Aviso ao terminar sessão:', e);
    }
    seenNotificationIdsRef.current = null;
    prevUnreadMessagesRef.current = null;
    lastTrackedNotifUserIdRef.current = null;
    setUser(null);
    setNotifications([]);
    setUserRole(null);
    setCurrentTab('home');
  };

  const handleVoteIdea = async (id: string) => {
    if (!user) {
      setCurrentTab('login');
      return;
    }
    
    try {
      // Optimistic update
      setIdeas(prev => prev.map(item => item.id === id ? { ...item, votes_count: (item.votes_count || 0) + 1 } : item));

      await d1Client.ideas.toggleVote(id, false);
      fetchInitialData();
    } catch (err: any) {
      console.warn('Aviso ao apoiar ideia:', err?.message || err);
    }
  };

  const handleUpdateProfile = (updated: ProfileUpdate) => {
    if (user) {
      setUser({
        ...user,
        user_metadata: {
          ...user.user_metadata,
          ...updated,
        },
      });
    }
  };

  const navigateTab = (tab: string) => {
    if (tab !== currentTab && !['login', 'register'].includes(currentTab)) {
      tabHistoryRef.current = [...tabHistoryRef.current.slice(-24), currentTab];
    }
    setCurrentTab(tab);
    window.scrollTo(0, 0);
  };

  const goBackTab = (fallback: string = 'home') => {
    const history = [...tabHistoryRef.current];
    let target: string | undefined;
    while (history.length > 0) {
      const candidate = history.pop();
      if (candidate && candidate !== currentTab) {
        target = candidate;
        break;
      }
    }
    tabHistoryRef.current = history;
    setCurrentTab(target || fallback);
    window.scrollTo(0, 0);
  };

  const openPostDetail = (idea: Idea) => {
    setSelectedPost(idea);
    navigateTab('post-detail');
  };

  const openPublicProfile = (targetUserId: string) => {
    if (user && targetUserId === user.id) {
      navigateTab('profile');
    } else {
      setSelectedUserId(targetUserId);
      navigateTab('public-profile');
    }
  };

  const openProjectDetail = (projectId: string) => {
    setSelectedProjectId(projectId);
    navigateTab('project-detail');
  };

  const openCommunityDetail = (communityId: string, slug?: string) => {
    setActiveCommunityId(communityId);
    if (slug) setActiveCommunitySlug(slug);
    navigateTab('community-detail');
  };

  const openIdeaDetail = (ideaId: string) => {
    setSelectedIdeaId(ideaId);
    navigateTab('idea-detail');
  };

  const openNotificationTarget = async (notification: any) => {
    const targetType = String(notification?.target_type || notification?.notification_type || '').toLowerCase();
    const targetId = String(notification?.target_id || '').trim();
    if (notification?.action_url) {
      const rawUrl = String(notification.action_url);
      if (rawUrl.startsWith('/') && !rawUrl.startsWith('//')) window.location.assign(rawUrl);
      else if (/^https?:\/\//i.test(rawUrl)) window.open(rawUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (!targetId) {
      if (targetType === 'agent_cycle' || targetType === 'learning_run') navigateTab('admin');
      else if (targetType === 'conversation') navigateTab('messages');
      else navigateTab('home');
      return;
    }

    try {
      if (targetType === 'post' || targetType === 'posts') {
        const result = await d1Client.posts.getById(targetId);
        if (result?.data) setFullscreenPost(result.data);
        else showToast('Esta publicação já não está disponível.', 'info');
      } else if (targetType === 'comment' || targetType === 'post_comment' || targetType === 'post_comments') {
        const { data: comment } = await supabase.from('post_comments').select('post_id').eq('id', targetId).maybeSingle();
        if (!comment?.post_id) {
          showToast('A publicação deste comentário já não está disponível.', 'info');
          return;
        }
        const result = await d1Client.posts.getById(comment.post_id);
        if (result?.data) setFullscreenPost(result.data);
        else showToast('A publicação deste comentário já não está disponível.', 'info');
      } else if (targetType === 'reel' || targetType === 'reels') {
        setSelectedReelId(targetId);
        navigateTab('reels');
      } else if (targetType === 'video') {
        setSelectedVideoId(targetId);
        navigateTab('videos');
      } else if (targetType === 'profile' || targetType === 'user' || targetType === 'follow') {
        openPublicProfile(targetId);
      } else if (targetType === 'project' || targetType === 'project_application') {
        openProjectDetail(targetId);
      } else if (targetType === 'idea' || targetType === 'ideas') {
        openIdeaDetail(targetId);
      } else if (targetType === 'community') {
        openCommunityDetail(targetId);
      } else if (targetType === 'book' || targetType === 'author_book') {
        openBook(targetId);
      } else if (targetType === 'conversation' || targetType === 'message') {
        navigateTab('messages');
      } else if (targetType === 'agent_cycle' || targetType === 'learning_run' || targetType === 'moderation_action' || targetType === 'admin_message') {
        navigateTab('admin');
      } else if (targetType === 'event' || targetType === 'events') {
        navigateTab('events');
      } else {
        navigateTab('home');
      }
    } catch (error) {
      console.error('Erro ao abrir destino da notificação:', error);
      showToast('Não foi possível abrir este conteúdo. Tenta novamente.', 'error');
    }
  };

  const openLikesForItem = (item: any) => {
    const id = String(item?.target_id || item?.id || '').trim();
    if (!id) return;
    const rawType = String(item?.raw_content_type || '').toLowerCase();
    const type: 'post' | 'idea' =
      rawType === 'idea' || (rawType !== 'post' && item?.title !== undefined) ? 'idea' : 'post';
    setLikesModalTarget({ id, type });
  };

  const unreadCount = notifications.filter(n => !n.read_at).length;

  if (showIntro || loading) {
    return (
      <KonectaLogoIntro
        isReady={!loading}
        onComplete={() => setShowIntro(false)}
        minDurationMs={2500}
      />
    );
  }

  if (!user) {
    return (
      <>
        <PayPalPromotionReturnHandler
          supabase={supabase}
          onPromotionSuccess={() => {
            fetchInitialData();
          }}
        />
        {currentTab === 'download-app' ? (
          <div className="min-h-screen bg-[#F0F2F5] flex flex-col">
            <header className="h-16 bg-white border-b border-[#E4E6EB] px-4 sm:px-6 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#1877F2] text-white grid place-items-center text-lg font-extrabold">
                  K
                </div>
                <span className="text-lg font-extrabold tracking-tight text-[#1877F2]">KONECTA</span>
              </div>
              <button
                type="button"
                onClick={() => setCurrentTab('login')}
                className="min-h-[40px] px-4 rounded-xl bg-[#1877F2] hover:bg-[#0866D1] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
              >
                Voltar ao Login
              </button>
            </header>
            <Suspense
              fallback={
                <div className="min-h-[45vh] flex items-center justify-center">
                  <div className="w-7 h-7 rounded-full border-2 border-konecta-navy border-t-transparent animate-spin" />
                </div>
              }
            >
              <KonectaApkDownload supabase={supabase} />
            </Suspense>
          </div>
        ) : currentTab === 'register' ? (
          <Register 
            onSuccess={async (u) => { 
              setUser(u); 
              const isAdm = await d1Client.isAdmin();
              setUserRole(isAdm ? 'admin' : 'member');
              setCurrentTab('home'); 
            }} 
            onNavigateLogin={() => setCurrentTab('login')} 
            onBack={() => setCurrentTab('login')} 
          />
        ) : (
          <Login 
            onSuccess={async (u) => { 
              setUser(u); 
              const isAdm = await d1Client.isAdmin();
              setUserRole(isAdm ? 'admin' : 'member');
              setCurrentTab('home'); 
            }} 
            onNavigateRegister={() => setCurrentTab('register')} 
            onBack={() => setCurrentTab('login')} 
            onNavigateDownloadApp={() => setCurrentTab('download-app')}
          />
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-konecta-bg text-konecta-text flex flex-col font-sans selection:bg-konecta-gold selection:text-konecta-navy">
      {/* O retorno do PayPal também precisa ser processado com sessão iniciada. */}
      <PayPalPromotionReturnHandler
        supabase={supabase}
        onPromotionSuccess={() => {
          fetchInitialData();
        }}
      />
      
      {!isFocusedReading && !activeStoryViewer && currentTab !== 'post-detail' && currentTab !== 'idea-detail' && (
        <Header
          currentTab={currentTab}
          setCurrentTab={navigateTab}
          user={user}
          isAdmin={userRole === 'admin'}
          onSignOut={handleSignOut}
          unreadCount={unreadCount}
          unreadMessagesCount={unreadMessagesCount}
          variant="default"
          onReplayIntro={() => setShowIntro(true)}
          hideOnMobile={currentTab === 'messages' && isMobileChatOpen}
          isVisible={headerVisible}
        />
      )}

      <main
        className={`flex-1 ${
          !isFocusedReading && !(currentTab === 'messages' && isMobileChatOpen)
            ? 'pb-[calc(4.25rem+env(safe-area-inset-bottom,0px))] lg:pb-0'
            : ''
        }`}
      >
        <Suspense
          fallback={
            <div className="min-h-[45vh] flex items-center justify-center">
              <div className="w-7 h-7 rounded-full border-2 border-konecta-navy border-t-transparent animate-spin" />
            </div>
          }
        >
        <AnimatePresence initial={false}>
          <motion.div
            key={currentTab + (selectedPost?.id || '') + (selectedUserId || '')}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
          >
            {(!user && !['login', 'register'].includes(currentTab)) ? (
              <AccessWall
                onLogin={() => navigateTab('login')}
                onRegister={() => navigateTab('register')}
                onHome={() => navigateTab('home')}
              />
            ) : (
              <>
            {currentTab === 'home' && (
              <Home
                setCurrentTab={navigateTab}
                ideas={ideas}
                challenges={challenges}
                user={user}
                onSelectPost={openPostDetail}
                onSelectUser={openPublicProfile}
                onSelectCommunity={openCommunityDetail}
                onSelectProject={openProjectDetail}
                onSelectOrg={openOrgDetail}
                onVoteIdea={handleVoteIdea}
                onRequireAuth={() => navigateTab('login')}
                onImageClick={setFullscreenImage}
                onOpenFullscreenPost={setFullscreenPost}
                onEditPost={setEditingPost}
                onOpenLikes={openLikesForItem}
              />
            )}

            {currentTab === 'explore' && (
              <Explore
                ideas={ideas}
                communities={communities}
                projects={projects}
                onVoteIdea={handleVoteIdea}
                user={user}
                onOpenAuth={() => navigateTab('login')}
                onSelectPost={openPostDetail}
                onOpenFullscreenPost={setFullscreenPost}
                onEditPost={setEditingPost}
                onSelectUser={openPublicProfile}
                onSelectCommunity={openCommunityDetail}
                onSelectOrg={openOrgDetail}
                onSelectProject={openProjectDetail}
                onOpenLikes={openLikesForItem}
              />
            )}

            {currentTab === 'highlights' && (
              <Highlights
                user={user}
                onOpenAuth={() => navigateTab('login')}
                onOpenFullscreenPost={setFullscreenPost}
                onSelectPost={openPostDetail}
                onSelectCommunity={openCommunityDetail}
                onNavigateTab={navigateTab}
                onOpenLikes={openLikesForItem}
              />
            )}

            {currentTab === 'create' && (
              <CreateIdea
                user={user}
                onOpenAuth={() => navigateTab('login')}
                onIdeaCreated={() => { fetchInitialData(); navigateTab('explore'); }}
                setCurrentTab={navigateTab}
              />
            )}

            {currentTab === 'post-detail' && (selectedPost ? (
              <PostDetail
                idea={selectedPost}
                user={user}
                onBack={() => goBackTab('home')}
                onVote={handleVoteIdea}
                onRequireAuth={() => navigateTab('login')}
                onImageClick={setFullscreenImage}
                onOpenLikes={openLikesForItem}
                onSelectUser={openPublicProfile}
              />
            ) : (
              <Home
                setCurrentTab={navigateTab}
                ideas={ideas}
                challenges={challenges}
                user={user}
                onSelectPost={openPostDetail}
                onSelectUser={openPublicProfile}
                onSelectCommunity={openCommunityDetail}
                onSelectProject={openProjectDetail}
                onSelectOrg={openOrgDetail}
                onVoteIdea={handleVoteIdea}
                onRequireAuth={() => navigateTab('login')}
                onImageClick={setFullscreenImage}
                onOpenFullscreenPost={setFullscreenPost}
                onEditPost={setEditingPost}
                onOpenLikes={openLikesForItem}
              />
            ))}

            {currentTab === 'public-profile' && (selectedUserId ? (
              <PublicProfile
                userId={selectedUserId}
                currentUser={user}
                onOpenAuth={() => navigateTab('login')}
                onSelectIdea={openPostDetail}
                onBack={() => goBackTab('explore')}
                onSelectUser={openPublicProfile}
                onOpenFullscreenPost={setFullscreenPost}
                onMessageUser={openMessageToUser}
              />
            ) : (
              <Explore
                ideas={ideas}
                communities={communities}
                projects={projects}
                onVoteIdea={handleVoteIdea}
                user={user}
                onOpenAuth={() => navigateTab('login')}
                onSelectPost={openPostDetail}
                onOpenFullscreenPost={setFullscreenPost}
                onEditPost={setEditingPost}
                onSelectUser={openPublicProfile}
                onSelectCommunity={openCommunityDetail}
                onSelectOrg={openOrgDetail}
              />
            ))}

            {currentTab === 'challenges' && (
              <Challenges
                challenges={challenges}
                user={user}
                onOpenAuth={() => navigateTab('login')}
                onParticipateChallenge={async () => fetchInitialData()}
              />
            )}

            {currentTab === 'projects' && (
              <Projects
                projects={projects}
                user={user}
                onOpenAuth={() => navigateTab('login')}
                onRefreshProjects={fetchInitialData}
                onSelectProject={openProjectDetail}
              />
            )}

            {currentTab === 'project-detail' && (selectedProjectId ? (
              <ProjectDetail
                projectId={selectedProjectId}
                user={user}
                onOpenAuth={() => navigateTab('login')}
                onBack={() => goBackTab('projects')}
                onSelectUser={openPublicProfile}
              />
            ) : (
              <Projects
                projects={projects}
                user={user}
                onOpenAuth={() => navigateTab('login')}
                onRefreshProjects={fetchInitialData}
                onSelectProject={openProjectDetail}
              />
            ))}



            {currentTab === 'community' && (
              <CommunityPage
                user={user}
                onOpenAuth={() => navigateTab('login')}
                onSelectUser={openPublicProfile}
                onSelectCommunity={openCommunityDetail}
                onImageClick={setFullscreenImage}
              />
            )}

            {currentTab === 'community-detail' && (activeCommunityId ? (
              <CommunityDetail
                communityId={activeCommunityId}
                user={user}
                onOpenAuth={() => navigateTab('login')}
                onBack={() => goBackTab('communities')}
                onSelectUser={openPublicProfile}
                onImageClick={setFullscreenImage}
                onOpenFullscreenPost={setFullscreenPost}
              />
            ) : (
              <Communities
                user={user}
                onOpenAuth={() => navigateTab('login')}
                onNavigateTab={navigateTab}
                setActiveCommunitySlug={setActiveCommunitySlug}
                setActiveCommunityId={setActiveCommunityId}
              />
            ))}

            {currentTab === 'community-settings' && (
              <CommunitySettings slug={activeCommunitySlug} onNavigateBack={() => goBackTab('communities')} />
            )}

            {currentTab === 'community-feed' && (
              <CommunityFeedPage communityId={activeCommunityId || ''} currentUserId={user?.id} />
            )}

            {currentTab === 'communities' && (
              <Communities
                user={user}
                onOpenAuth={() => navigateTab('login')}
                onNavigateTab={navigateTab}
                setActiveCommunitySlug={setActiveCommunitySlug}
                setActiveCommunityId={setActiveCommunityId}
              />
            )}

            {currentTab === 'idea-detail' && (selectedIdeaId ? (
              <IdeaDetail
                ideaId={selectedIdeaId}
                user={user}
                onOpenAuth={() => navigateTab('login')}
                onBack={() => goBackTab('explore')}
                onSelectUser={openPublicProfile}
              />
            ) : (
              <Explore
                ideas={ideas}
                communities={communities}
                projects={projects}
                onVoteIdea={handleVoteIdea}
                user={user}
                onOpenAuth={() => navigateTab('login')}
                onSelectPost={openPostDetail}
                onOpenFullscreenPost={setFullscreenPost}
                onEditPost={setEditingPost}
                onSelectUser={openPublicProfile}
                onSelectCommunity={openCommunityDetail}
                onSelectOrg={openOrgDetail}
              />
            ))}

            {currentTab === 'events' && (
              <Events
                user={user}
                onOpenAuth={() => navigateTab('login')}
              />
            )}

            {currentTab === 'organizations' && (
              <Organizations
                user={user}
                onOpenAuth={() => navigateTab('login')}
                onSelectOrg={openOrgDetail}
                onNavigateTab={navigateTab}
              />
            )}

            {currentTab === 'org-detail' && (activeOrgSlug ? (
              <OrganizationDetail
                slug={activeOrgSlug}
                user={user}
                onOpenAuth={() => navigateTab('login')}
                onBack={() => goBackTab('organizations')}
              />
            ) : (
              <Organizations
                user={user}
                onOpenAuth={() => navigateTab('login')}
                onSelectOrg={openOrgDetail}
                onNavigateTab={navigateTab}
              />
            ))}

            {currentTab === 'library' && (
              <DigitalLibrary
                user={user}
                onOpenAuth={() => navigateTab('login')}
                onNavigateTab={navigateTab}
                initialBookId={selectedBookId}
              />
            )}

            {currentTab === 'messages' && (
              <Messages
                user={user}
                onOpenAuth={() => navigateTab('login')}
                onConversationOpenChange={(open) => setIsMobileChatOpen(open)}
                onUnreadCountChange={(count) => setUnreadMessagesCount(count)}
                onNavigateTab={navigateTab}
                initialTargetProfile={messageTargetProfile}
                onClearInitialTarget={() => setMessageTargetProfile(null)}
              />
            )}

            {currentTab === 'search' && (
              <Search
                ideas={ideas}
                projects={projects}
                profiles={profiles}
                communities={communities}
                onSelectIdea={openPostDetail}
                onSelectUser={openPublicProfile}
                onNavigateTab={navigateTab}
              />
            )}

            {currentTab === 'dashboard' && (
              <Dashboard
                user={user}
                onOpenAuth={() => navigateTab('login')}
                onNavigateTab={navigateTab}
              />
            )}

            {currentTab === 'profile' && (
              <Profile
                user={user}
                onOpenAuth={() => navigateTab('login')}
                userIdeas={ideas.filter(i => i.user_id === user?.id || (i as any).author_id === user?.id)}
                userProjects={projects.filter(p => p.leader_id === user?.id)}
                onUpdateProfile={handleUpdateProfile}
                onIdeaCreated={fetchInitialData}
                onDeleteIdea={async (id) => {
                  await d1Client.ideas.delete(id);
                  fetchInitialData();
                }}
                onImageClick={setFullscreenImage}
                onOpenFullscreenPost={setFullscreenPost}
                onSelectUser={openPublicProfile}
                onSelectBook={openBook}
                onSelectIdea={openPostDetail}
                onNavigateTab={navigateTab}
                onOpenLikes={openLikesForItem}
              />
            )}

            {currentTab === 'notifications' && (
              <Notifications
                notifications={notifications}
                onMarkAsRead={async (id) => {
                  await d1Client.notifications.markAsRead(id);
                  fetchNotifications();
                }}
                onRefreshNotifications={fetchNotifications}
                onNavigateTab={navigateTab}
                onOpenTarget={openNotificationTarget}
                user={user}
                onOpenAuth={() => navigateTab('login')}
              />
            )}

            {currentTab === 'pricing' && (
              <Pricing
                user={user}
                onOpenAuth={() => navigateTab('login')}
                onNavigateTab={navigateTab}
              />
            )}

            {currentTab === 'settings' && (
              <Settings
                user={user}
                onOpenAuth={() => navigateTab('login')}
                onNavigateTab={navigateTab}
                onUpdateProfile={handleUpdateProfile}
              />
            )}

            {currentTab === 'policy-center' && (
              <PolicyCenter
                onNavigateTab={navigateTab}
              />
            )}

            {currentTab === 'help' && (
              <HelpSupport
                onBack={() => goBackTab('home')}
                onNavigateTab={navigateTab}
              />
            )}

            {currentTab === 'privacy-policy' && (
              <PrivacyPolicyPage
                onBack={() => goBackTab('home')}
              />
            )}

            {currentTab === 'admin' && (
              <Admin
                user={user}
                onOpenAuth={() => navigateTab('login')}
                onNavigateTab={navigateTab}
              />
            )}

            {currentTab === 'verification' && (
              <Verification
                user={user}
                onOpenAuth={() => navigateTab('login')}
                onNavigateTab={navigateTab}
              />
            )}

            {currentTab === 'plans' && (
              <Plans
                user={user}
                onOpenAuth={() => navigateTab('login')}
                onNavigateTab={navigateTab}
              />
            )}

            {currentTab === 'menu' && (
              <MenuPage
                user={user}
                isAdmin={userRole === 'admin'}
                onNavigateTab={navigateTab}
                onSignOut={handleSignOut}
                onOpenAuth={() => navigateTab('login')}
              />
            )}

            {currentTab === 'download-app' && (
              <KonectaApkDownload supabase={supabase} />
            )}

            {currentTab === 'reels' && (
              <Reels
                user={user}
                initialReelId={selectedReelId}
                onOpenAuth={() => navigateTab('login')}
                onOpenCreateReel={() => navigateTab('videos')}
                onSelectUser={openPublicProfile}
              />
            )}

            {currentTab === 'videos' && (
              <VideosPage
                supabase={supabase}
                user={user}
                onOpenAuth={() => navigateTab('login')}
                onSelectUser={openPublicProfile}
                initialVideoId={selectedVideoId}
              />
            )}

            {![
              'home', 'explore', 'highlights', 'videos', 'reels', 'create', 'post-detail', 'public-profile',
              'projects', 'project-detail', 'community', 'community-detail', 'community-settings', 'community-feed',
              'communities', 'idea-detail', 'events', 'organizations', 'org-detail',
              'library', 'messages', 'search', 'dashboard', 'challenges', 'profile', 'notifications',
              'pricing', 'settings', 'policy-center', 'help', 'privacy-policy', 'admin', 'verification', 'plans', 'menu', 'download-app',
              'login', 'register'
            ].includes(currentTab) && (
              <div className="max-w-md mx-auto px-6 py-24 text-center space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-[#E7F3FF] text-[#1877F2] flex items-center justify-center mx-auto text-xl font-extrabold">
                  404
                </div>
                <h3 className="text-lg font-bold text-[#1C1E21] tracking-tight">Página não encontrada</h3>
                <p className="text-xs text-[#65676B] leading-relaxed">
                  O endereço solicitado não se encontra disponível na rede Konecta.
                </p>
                <button 
                  type="button"
                  onClick={() => navigateTab('home')} 
                  className="bg-[#1877F2] hover:bg-[#0866D1] text-white py-2.5 px-6 rounded-lg text-xs font-semibold transition-colors"
                >
                  Voltar ao Início
                </button>
              </div>
            )}
              </>
            )}
          </motion.div>
        </AnimatePresence>
        </Suspense>
      </main>

      <BottomNav
        currentTab={currentTab}
        setCurrentTab={navigateTab}
        user={user}
        onOpenAuth={() => navigateTab('login')}
        onOpenCreateMenu={() => setCreateSheetOpen(true)}
        unreadCount={unreadCount}
        hidden={isBottomNavHidden}
        variant="default"
      />

      <CreateSheet 
        isOpen={isCreateSheetOpen} 
        onClose={() => setCreateSheetOpen(false)} 
        onSelectAction={handleSelectCreateAction} 
      />

      <ShareSheet 
        isOpen={isShareSheetOpen}
        onClose={() => setShareSheetOpen(false)}
        {...(shareData || { targetId: '', targetType: '', title: '', authorName: '' })}
      />

      {isCreatePostModalOpen && (
        <div 
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs" 
          onClick={() => setCreatePostModalOpen(false)}
        >
          <div className="w-full max-w-xl" onClick={e => e.stopPropagation()}>
            <PostCreationBox 
              onPostCreated={() => {
                setCreatePostModalOpen(false);
                fetchInitialData();
              }}
              onClose={() => setCreatePostModalOpen(false)}
            />
          </div>
        </div>
      )}

      <CreateStoryModal
        isOpen={isCreateStoryModalOpen}
        onClose={() => setCreateStoryModalOpen(false)}
        user={user}
        onStoryCreated={() => {
          fetchInitialData();
          void refreshStories();
        }}
      />

      {activeStoryViewer && (
        <StoryViewerModal
          stories={activeStoryViewer.stories}
          initialIndex={activeStoryViewer.index}
          currentUser={user}
          onClose={closeStoryViewer}
          onSelectUser={openPublicProfile}
          onOpenAuth={() => navigateTab('login')}
          onOpenChatWithUser={openMessageToUser}
        />
      )}


      {!isFocusedReading && !['messages', 'login', 'register'].includes(currentTab) && (
        <Footer onNavigateTab={navigateTab} />
      )}
      <OfflineIndicator />

      {/* Discreet In-App Notification Toast */}
      <AnimatePresence>
        {activeToast && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            onClick={() => {
              navigateTab('notifications');
              setActiveToast(null);
            }}
            className="fixed top-24 right-4 z-[70] bg-white/95 backdrop-blur-md border border-konecta-gold/40 shadow-xl rounded-2xl p-4 max-w-sm flex items-start gap-3 cursor-pointer hover:border-konecta-gold transition-all"
          >
            <div className="w-8 h-8 rounded-full bg-konecta-gold/20 text-konecta-navy flex items-center justify-center shrink-0">
              <BellRing size={17} className="text-konecta-navy" />
            </div>
            <div className="flex-1 min-w-0">
              <h5 className="text-xs font-bold text-konecta-navy truncate">{activeToast.title}</h5>
              {activeToast.body && (
                <p className="text-[11px] text-gray-600 line-clamp-2 mt-0.5">{activeToast.body}</p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <Suspense fallback={null}>
        {showOnboarding && user && (
          <OnboardingModal
            user={user}
            onComplete={() => setShowOnboarding(false)}
            onNavigateTab={navigateTab}
          />
        )}

        {fullscreenImage && (
          <ImageViewerModal
            imageUrl={fullscreenImage}
            onClose={() => setFullscreenImage(null)}
          />
        )}

        {fullscreenPost && (
          <FullscreenPostModal
            post={fullscreenPost}
            currentUser={user}
            isOpen={!!fullscreenPost}
            onClose={() => setFullscreenPost(null)}
            onEdit={(p) => {
              setFullscreenPost(null);
              setEditingPost(p);
            }}
            onDelete={async (id) => {
              try {
                if (fullscreenPost?.title !== undefined) {
                  const res = await d1Client.ideas.delete(id);
                  if (res?.error) throw new Error(typeof res.error === 'string' ? res.error : res.error.message || 'Erro ao eliminar ideia.');
                } else {
                  const res = await d1Client.posts.delete(id);
                  if (res?.error) throw new Error(typeof res.error === 'string' ? res.error : res.error.message || 'Erro ao eliminar publicação.');
                }
                setFullscreenPost(null);
                fetchInitialData();
                showToast('Publicação eliminada com sucesso!', 'success');
              } catch (err: any) {
                console.error('Erro ao eliminar publicação:', err);
                showToast(err?.message || 'Não foi possível eliminar a publicação.', 'error');
              }
            }}
            onRequireAuth={() => navigateTab('login')}
            onSelectUser={openPublicProfile}
          />
        )}

        {editingPost && (
          <EditPostModal
            post={editingPost}
            isOpen={!!editingPost}
            onClose={() => setEditingPost(null)}
            onSaved={() => {
              fetchInitialData();
            }}
          />
        )}

        {likesModalTarget && (
          <PostLikesModal
            isOpen={Boolean(likesModalTarget)}
            postId={likesModalTarget.id}
            targetType={likesModalTarget.type}
            currentUser={user}
            onClose={() => setLikesModalTarget(null)}
            onSelectUser={openPublicProfile}
            onRequireAuth={() => navigateTab('login')}
          />
        )}

        <MusicFullscreenModal />
      </Suspense>
    </div>
  );
}

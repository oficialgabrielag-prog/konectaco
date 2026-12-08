import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { NotificationItem } from '../types';
import { d1Client } from '../lib/d1Client';
import { supabase } from '../lib/supabaseClient';
import { useToast } from '../context/UIContext';
import { useWebPush } from '../hooks/useWebPush';
import { useT } from '../i18n/LanguageContext';
import { StoryRingAvatar } from '../components/StoryRingAvatar';
import {
  Bell,
  BellOff,
  CheckCheck,
  Smartphone,
  Scale,
  RotateCcw,
  X,
  Heart,
  MessageCircle,
  UserPlus,
  Users,
  UserCheck,
  MessageSquare,
  Calendar,
  FolderKanban,
  Megaphone,
  ShieldCheck,
  ExternalLink,
  Volume2,
  VolumeX
} from 'lucide-react';
import {
  isNotificationSoundEnabled,
  setNotificationSoundEnabled,
  onNotificationSoundPreferenceChange,
  playNotificationSound,
  unlockNotificationAudio
} from '../lib/notificationSound';

interface NotificationsProps {
  notifications: NotificationItem[];
  onMarkAsRead: (id: string) => void;
  user: any;
  onOpenAuth: () => void;
  onRefreshNotifications?: () => void;
  onNavigateTab?: (tab: string) => void;
  onOpenTarget?: (notification: NotificationItem) => void | Promise<void>;
}

export const Notifications: React.FC<NotificationsProps> = ({ 
  notifications, 
  onMarkAsRead, 
  user, 
  onOpenAuth,
  onRefreshNotifications,
  onNavigateTab,
  onOpenTarget
}) => {
  const t = useT();
  const { showToast } = useToast();
  const [filterCategory, setFilterCategory] = useState<'all' | 'unread'>('all');
  const [markingAll, setMarkingAll] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(() => isNotificationSoundEnabled());

  React.useEffect(() => {
    return onNotificationSoundPreferenceChange(setSoundEnabled);
  }, []);

  // Moderation decision & admin message modal state
  const [selectedNotif, setSelectedNotif] = useState<NotificationItem | null>(null);
  const [selectedAdminActionUrl, setSelectedAdminActionUrl] = useState<string | null>(null);
  const [showAppealModal, setShowAppealModal] = useState(false);
  const [explanation, setExplanation] = useState('');
  const [submittingAppeal, setSubmittingAppeal] = useState(false);

  // Web Push Hook
  const { isSubscribed, loading: pushLoading, enablePushNotifications, disablePushNotifications } = useWebPush(user);

  // Helper: Relative time formatting
  const formatRelativeTime = (dateStr?: string): string => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    const now = new Date();
    const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (diffSec < 60) return t('time.now');
    if (diffSec < 3600) return t('time.minutes_ago').replace('{n}', Math.floor(diffSec / 60).toString());
    if (diffSec < 86400) return t('time.hours_ago').replace('{n}', Math.floor(diffSec / 3600).toString());
    if (diffSec < 172800) return t('messages.yesterday');

    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    return `${day}/${month}`;
  };

  // Helper: Group by Hoje, Ontem, Anteriores
  const groupNotifications = (items: NotificationItem[]) => {
    const groups: { label: string; items: NotificationItem[] }[] = [];
    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);

    items.forEach(item => {
      const itemDate = new Date(item.created_at || Date.now());
      let label = t('notifications.earlier');
      if (itemDate.toDateString() === now.toDateString()) {
        label = t('messages.today');
      } else if (itemDate.toDateString() === yesterday.toDateString()) {
        label = t('messages.yesterday');
      }

      let g = groups.find(group => group.label === label);
      if (!g) {
        g = { label, items: [] };
        groups.push(g);
      }
      g.items.push(item);
    });

    return groups;
  };

  if (!user) {
    return (
      <div className="max-w-md mx-auto py-24 px-6 text-center">
        <div className="w-14 h-14 rounded-full bg-konecta-navy/5 flex items-center justify-center mx-auto mb-4 text-konecta-navy">
          <Bell size={28} />
        </div>
        <h2 className="text-xl font-bold mb-2 text-konecta-navy">{t('notifications.title_empty')}</h2>
        <p className="text-gray-500 mb-6 text-sm leading-relaxed">
          {t('notifications.login_hint')}
        </p>
        <button onClick={onOpenAuth} className="btn-primary w-full text-xs py-3 rounded-full">
          {t('common.enter')}
        </button>
      </div>
    );
  }

  const handleMarkAllAsRead = async () => {
    if (markingAll || notifications.length === 0) return;
    setMarkingAll(true);
    try {
      await d1Client.notifications.markAllAsRead();
      if (onRefreshNotifications) onRefreshNotifications();
    } catch (err: any) {
      console.warn('Aviso ao marcar notificações como lidas:', err?.message || err);
    } finally {
      setMarkingAll(false);
    }
  };

  const handleNotificationClick = async (notif: NotificationItem) => {
    onMarkAsRead(notif.id);

    const type = notif.notification_type || notif.type;
    const isAdminNotif =
      type === 'admin_message' ||
      type === 'official_notice' ||
      type === 'platform_update' ||
      notif.target_type === 'admin_message';

    if (type === 'moderation_decision' || notif.target_type === 'moderation_action' || isAdminNotif) {
      setSelectedAdminActionUrl((notif as any).action_url || null);
      setSelectedNotif(notif);
      if (isAdminNotif && notif.target_id && !(notif as any).action_url) {
        try {
          const { data } = await supabase
            .from('admin_messages')
            .select('action_url')
            .eq('id', notif.target_id)
            .maybeSingle();
          if (data?.action_url) {
            setSelectedAdminActionUrl(String(data.action_url));
          }
        } catch {}
      }
      return;
    }

    if (onOpenTarget && (notif.target_id || notif.action_url)) {
      await onOpenTarget(notif);
      return;
    }

    if (onNavigateTab) {
      const targetType = notif.target_type || notif.notification_type || notif.type;
      if (targetType === 'message' || targetType === 'conversation') onNavigateTab('messages');
      else if (targetType === 'reel' || targetType === 'reels') onNavigateTab('reels');
      else if (targetType === 'video') onNavigateTab('videos');
      else if (targetType === 'community') onNavigateTab('communities');
      else if (targetType === 'project' || targetType === 'project_application') onNavigateTab('projects');
      else if (targetType === 'profile' || targetType === 'user' || targetType === 'friend_request' || targetType === 'follow') onNavigateTab('explore');
      else if (targetType === 'agent_cycle' || targetType === 'learning_run') onNavigateTab('admin');
      else onNavigateTab('home');
    }
  };

  const handleSubmitAppeal = async () => {
    if (!selectedNotif || !selectedNotif.target_id) return;
    if (explanation.trim().length < 10) {
      showToast('A explicação deve ter pelo menos 10 caracteres', 'error');
      return;
    }
    setSubmittingAppeal(true);
    try {
      const { error } = await supabase.from('moderation_appeals').insert({
        appellant_id: user.id,
        moderation_action_id: selectedNotif.target_id,
        explanation: explanation.trim()
      });
      if (error) {
        if (error.code === '23505') {
          showToast('Já submeteu um recurso para esta decisão.', 'error');
        } else {
          showToast(`Erro ao enviar recurso: ${error.message}`, 'error');
        }
      } else {
        showToast('Recurso enviado com sucesso! Será analisado pelos administradores.', 'success');
        setShowAppealModal(false);
        setSelectedNotif(null);
        setExplanation('');
      }
    } catch (err: any) {
      showToast(err?.message || 'Erro inesperado ao submeter recurso', 'error');
    } finally {
      setSubmittingAppeal(false);
    }
  };

  const filteredNotifs = notifications.filter(n => {
    if (filterCategory === 'unread') return !n.read_at;
    return true;
  });

  const unreadCount = notifications.filter(n => !n.read_at).length;
  const groupedNotifs = groupNotifications(filteredNotifs);

  return (
    <div className="max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
      
      {/* Header */}
      <header className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="text-[10px] font-extrabold text-konecta-gold uppercase tracking-[0.2em]">{t('notifications.alert_center')}</span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-konecta-navy tracking-tight mt-1">{t('nav.notifications')}</h1>
          <p className="text-gray-500 text-xs sm:text-sm mt-1">
            {t('notifications.subtitle')}
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            onClick={handleMarkAllAsRead}
            disabled={markingAll}
            className="text-xs font-semibold text-konecta-navy hover:text-konecta-gold transition-colors flex items-center gap-1.5 py-2 px-3.5 rounded-xl bg-white border border-gray-200 shadow-xs self-start sm:self-auto"
          >
            <CheckCheck size={16} />
            <span>{markingAll ? t('notifications.updating') : t('notifications.mark_all_read')}</span>
          </button>
        )}
      </header>

      {/* Web Push Banner */}
      <div className="bg-white rounded-xl p-4 sm:p-5 mb-5 border border-[#E4E6EB] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#E7F3FF] text-[#1877F2] flex items-center justify-center shrink-0">
            <Smartphone size={20} />
          </div>
          <div>
            <h4 className="font-bold text-xs sm:text-sm text-[#1C1E21]">{t('notifications.push_title')}</h4>
            <p className="text-xs text-[#65676B]">{t('notifications.push_desc')}</p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              unlockNotificationAudio();
              const next = !soundEnabled;
              setNotificationSoundEnabled(next);
              setSoundEnabled(next);
              if (next) {
                void playNotificationSound('system', undefined, { forceTest: true });
                showToast('Som das notificações ativado.', 'success');
              } else {
                showToast('Som das notificações silenciado.', 'info');
              }
            }}
            className={`py-2 px-3.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors flex items-center gap-1.5 border ${
              soundEnabled
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                : 'bg-[#F0F2F5] text-[#65676B] border-[#E4E6EB] hover:bg-[#E4E6EB]'
            }`}
          >
            {soundEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
            <span>{soundEnabled ? 'Som ativo' : 'Som silenciado'}</span>
          </button>

          <button
            onClick={isSubscribed ? disablePushNotifications : enablePushNotifications}
            disabled={pushLoading}
            className={`py-2 px-4 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
              isSubscribed ? 'bg-emerald-600 text-white' : 'bg-[#1877F2] text-white hover:bg-[#0866D1]'
            }`}
          >
            {pushLoading ? t('common.loading') : isSubscribed ? t('notifications.push_active') : t('notifications.push_enable')}
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-2 pb-4">
        <button
          onClick={() => setFilterCategory('all')}
          className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors ${
            filterCategory === 'all'
              ? 'bg-[#1877F2] text-white'
              : 'bg-white border border-[#E4E6EB] text-[#65676B] hover:bg-[#F0F2F5]'
          }`}
        >
          {t('notifications.tab_all')} ({notifications.length})
        </button>
        <button
          onClick={() => setFilterCategory('unread')}
          className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors ${
            filterCategory === 'unread'
              ? 'bg-[#1877F2] text-white'
              : 'bg-white border border-[#E4E6EB] text-[#65676B] hover:bg-[#F0F2F5]'
          }`}
        >
          {t('notifications.tab_unread')} ({unreadCount})
        </button>
      </div>

      {/* Grouped Notifications List */}
      {filteredNotifs.length === 0 ? (
        <div className="py-20 text-center bg-white rounded-xl border border-[#E4E6EB] space-y-2">
          <BellOff size={34} className="text-[#65676B]/40 mx-auto" />
          <p className="text-[#65676B] text-xs">
            {filterCategory === 'unread' ? t('notifications.empty_unread') : t('notifications.empty_all')}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedNotifs.map(group => (
            <div key={group.label} className="space-y-2">
              <span className="text-[11px] font-bold text-[#65676B] uppercase tracking-wider px-1">
                {group.label}
              </span>

              <div className="space-y-2">
                {group.items.map(notif => {
                  const isRead = Boolean(notif.read_at);
                  const iconInfo = getNotificationIcon(notif.notification_type || notif.type);
                  const NotifBadgeIcon = iconInfo.Icon;
                  const actor = notif.actor;
                  const actorName = actor?.display_name || actor?.full_name || 'Alguém';

                  return (
                    <motion.div
                      key={notif.id}
                      layout
                      onClick={() => handleNotificationClick(notif)}
                      className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${
                        isRead 
                          ? 'bg-white border-[#E4E6EB] hover:bg-[#F0F2F5]/60 text-[#1C1E21]' 
                          : 'bg-[#E7F3FF]/60 border-[#1877F2]/30 font-medium text-[#1C1E21]'
                      }`}
                    >
                      {/* Actor Avatar or Icon */}
                      <div className="relative shrink-0">
                        <StoryRingAvatar
                          userId={notif.actor_id || actor?.id}
                          avatarUrl={actor?.avatar_url}
                          name={actorName}
                          sizeClass="w-10 h-10"
                          imageSize={44}
                          fallbackTextClass="font-bold text-xs text-[#1877F2] bg-[#F0F2F5]"
                        />
                        <span className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full flex items-center justify-center text-white ${iconInfo.badgeColor}`}>
                          <NotifBadgeIcon size={11} />
                        </span>
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <h4 className="text-xs font-bold text-[#1C1E21] truncate">
                            {notif.title || actorName}
                          </h4>
                          <span className="text-[10px] text-[#65676B] shrink-0">
                            {formatRelativeTime(notif.created_at)}
                          </span>
                        </div>
                        <p className="text-xs text-[#65676B] line-clamp-2 leading-relaxed">
                          {notif.body || notif.message}
                        </p>
                        {(notif.target_id || notif.action_url) && (
                          <span className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold text-[#1877F2]">
                            <ExternalLink size={11} /> Abrir conteúdo relacionado
                          </span>
                        )}
                      </div>

                      {!isRead && (
                        <span className="w-2.5 h-2.5 rounded-full bg-[#1877F2] shrink-0 mt-2" title="Não lida"></span>
                      )}
                    </motion.div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Moderation Decision / Admin Message Detail Modal */}
      <AnimatePresence>
        {selectedNotif && (() => {
          const notifType = selectedNotif.notification_type || selectedNotif.type;
          const isModerationDecision = notifType === 'moderation_decision' || selectedNotif.target_type === 'moderation_action';
          return (
            <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-gray-100"
              >
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-4 ${
                  isModerationDecision ? 'bg-amber-100 text-amber-700' : 'bg-konecta-navy/10 text-konecta-navy'
                }`}>
                  {isModerationDecision ? <Scale size={24} /> : <Megaphone size={24} />}
                </div>
                <h3 className="text-lg font-bold text-konecta-navy mb-1">
                  {selectedNotif.title || (isModerationDecision ? 'Decisão de Moderação' : 'Comunicado Oficial KONECTA')}
                </h3>
                <p className="text-xs text-gray-500 mb-4">{formatRelativeTime(selectedNotif.created_at)}</p>
                <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100 text-xs text-gray-700 leading-relaxed mb-6 space-y-2 whitespace-pre-wrap">
                  <p>{selectedNotif.body || selectedNotif.message}</p>
                </div>

                <div className="flex flex-col gap-2">
                  {isModerationDecision && selectedNotif.target_id && ['post', 'comment', 'reel', 'video', 'idea'].includes(String(selectedNotif.target_type || '').toLowerCase()) && onOpenTarget && (
                    <button
                      onClick={async () => {
                        const target = selectedNotif;
                        setSelectedNotif(null);
                        await onOpenTarget(target);
                      }}
                      className="w-full py-2.5 px-4 bg-konecta-navy text-white rounded-xl text-xs font-bold hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
                    >
                      <ExternalLink size={15} />
                      <span>Abrir conteúdo relacionado</span>
                    </button>
                  )}
                  {isModerationDecision && selectedNotif.target_id && (
                    <button
                      onClick={() => {
                        setShowAppealModal(true);
                      }}
                      className="w-full py-2.5 px-4 bg-konecta-navy text-white rounded-xl text-xs font-bold hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
                    >
                      <RotateCcw size={16} />
                      <span>Submeter Recurso</span>
                    </button>
                  )}
                  {!isModerationDecision && selectedAdminActionUrl && (
                    <button
                      onClick={() => {
                        const rawUrl = selectedAdminActionUrl;
                        setSelectedNotif(null);
                        if (rawUrl.startsWith('/') && onNavigateTab) {
                          const clean = rawUrl.replace(/^\/+/, '').split('/')[0];
                          onNavigateTab(clean || 'home');
                        } else if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
                          window.open(rawUrl, '_blank', 'noopener,noreferrer');
                        } else if (onNavigateTab) {
                          onNavigateTab(rawUrl);
                        }
                      }}
                      className="w-full py-2.5 px-4 bg-konecta-navy text-white rounded-xl text-xs font-bold hover:bg-slate-800 transition-colors flex items-center justify-center gap-2"
                    >
                      <ExternalLink size={15} />
                      <span>Abrir Ligação</span>
                    </button>
                  )}
                  <button
                    onClick={() => setSelectedNotif(null)}
                    className="w-full py-2.5 px-4 bg-gray-100 text-gray-700 rounded-xl text-xs font-semibold hover:bg-gray-200 transition-colors"
                  >
                    Fechar
                  </button>
                </div>
              </motion.div>
            </div>
          );
        })()}
      </AnimatePresence>

      {/* Appeal Submission Modal */}
      <AnimatePresence>
        {showAppealModal && selectedNotif && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-gray-100"
            >
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Scale size={20} className="text-konecta-navy" />
                  <h3 className="text-lg font-bold text-konecta-navy">Recurso de Moderação</h3>
                </div>
                <button
                  onClick={() => setShowAppealModal(false)}
                  className="text-gray-400 hover:text-gray-600 p-1 rounded-full"
                  aria-label="Fechar"
                >
                  <X size={20} />
                </button>
              </div>

              <p className="text-xs text-gray-500 mb-4 leading-relaxed">
                Se consideras que a decisão de moderação foi um equívoco, explica o teu ponto de vista. A equipa de administração irá rever a tua solicitação.
              </p>

              <textarea
                value={explanation}
                onChange={e => setExplanation(e.target.value)}
                placeholder="Explica o motivo pelo qual a publicação deve ser restaurada (mínimo 10 caracteres)..."
                rows={5}
                className="w-full p-3.5 border border-gray-200 rounded-2xl text-xs focus:ring-2 focus:ring-konecta-gold focus:border-transparent outline-none resize-none mb-4"
              />

              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setShowAppealModal(false)}
                  disabled={submittingAppeal}
                  className="px-4 py-2.5 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleSubmitAppeal}
                  disabled={submittingAppeal || explanation.trim().length < 10}
                  className="px-5 py-2.5 rounded-xl bg-konecta-navy text-white text-xs font-bold hover:bg-slate-800 disabled:opacity-50 transition-colors flex items-center gap-1.5"
                >
                  {submittingAppeal ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                      <span>Enviando...</span>
                    </>
                  ) : (
                    <span>Enviar Recurso</span>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
};

// Helper: Notification Icon and color based on type
function getNotificationIcon(type?: string): { Icon: React.ElementType; badgeColor: string } {
  switch (type) {
    case 'like':
    case 'post_like':
    case 'vote':
      return { Icon: Heart, badgeColor: 'bg-red-500' };
    case 'comment':
    case 'post_comment':
      return { Icon: MessageCircle, badgeColor: 'bg-blue-600' };
    case 'follow':
      return { Icon: UserPlus, badgeColor: 'bg-emerald-600' };
    case 'friend_request':
      return { Icon: Users, badgeColor: 'bg-indigo-600' };
    case 'friend_request_accepted':
      return { Icon: UserCheck, badgeColor: 'bg-emerald-600' };
    case 'message':
      return { Icon: MessageSquare, badgeColor: 'bg-konecta-navy' };
    case 'community':
    case 'community_update':
      return { Icon: Users, badgeColor: 'bg-amber-600' };
    case 'event':
      return { Icon: Calendar, badgeColor: 'bg-purple-600' };
    case 'project_application':
      return { Icon: FolderKanban, badgeColor: 'bg-teal-600' };
    case 'moderation_decision':
      return { Icon: Scale, badgeColor: 'bg-red-600' };
    case 'admin_message':
      return { Icon: ShieldCheck, badgeColor: 'bg-konecta-navy' };
    case 'official_notice':
      return { Icon: Megaphone, badgeColor: 'bg-konecta-gold text-konecta-navy' };
    case 'platform_update':
      return { Icon: Megaphone, badgeColor: 'bg-emerald-600' };
    default:
      return { Icon: Bell, badgeColor: 'bg-konecta-navy' };
  }
}

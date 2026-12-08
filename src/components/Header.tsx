import React, { useState, useRef, useEffect } from 'react';
import { useT } from '../context/LanguageContext';
import { useHideBottomNav } from '../context/UIContext';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  Bell,
  MessageCircle,
  MessageCircleMore,
  Menu,
  X,
  Home,
  Newspaper,
  Compass,
  Users,
  Building2,
  BookOpen,
  FolderKanban,
  Calendar,
  Trophy,
  Lightbulb,
  CreditCard,
  BadgeCheck,
  LayoutDashboard,
  Settings,
  Shield,
  HelpCircle,
  FileText,
  LogOut,
  User,
  Star,
  Smartphone,
  Video
} from 'lucide-react';
import { KonectaCompanyPlatforms } from './KonectaCompanyPlatforms';
import { PWAInstallButton } from './PWAComponents';
import { StoryRingAvatar } from './StoryRingAvatar';

interface HeaderProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  user: any;
  isAdmin?: boolean;
  onSignOut: () => void;
  unreadCount?: number;
  unreadMessagesCount?: number;
  variant?: 'default' | 'overlay';
  onReplayIntro?: () => void;
  hideOnMobile?: boolean;
  isVisible?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  setCurrentTab,
  user,
  isAdmin = false,
  onSignOut,
  unreadCount = 0,
  unreadMessagesCount = 0,
  hideOnMobile = false,
  isVisible = true
}) => {
  const { t } = useT();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuPanelRef = useRef<HTMLDivElement>(null);

  useHideBottomNav('header-mobile-menu', menuOpen);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuPanelRef.current && !menuPanelRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    if (menuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleEscape);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [menuOpen]);

  const handleNavClick = (id: string) => {
    setCurrentTab(id);
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const menuSections = [
    {
      title: 'Social & Rede',
      items: [
        { id: 'home', label: t('nav.home') || 'Início', Icon: Home },
        { id: 'videos', label: 'Vídeos', Icon: Video },
        { id: 'highlights', label: 'Destaques', Icon: Star },
        { id: 'community', label: t('nav.feed') || 'Feed', Icon: Newspaper },
        { id: 'explore', label: t('nav.explore') || 'Explorar', Icon: Compass },
        { id: 'communities', label: t('nav.communities') || 'Grupos', Icon: Users },
        { id: 'organizations', label: t('nav.organizations') || 'Organizações', Icon: Building2 },
        { id: 'events', label: t('nav.events') || 'Eventos', Icon: Calendar }
      ]
    },
    {
      title: 'Conhecimento & Oportunidades',
      items: [
        { id: 'library', label: 'Livros & Cursos', Icon: BookOpen },
        { id: 'projects', label: t('nav.projects') || 'Projetos', Icon: FolderKanban },
        { id: 'challenges', label: t('nav.challenges') || 'Desafios', Icon: Trophy },
        { id: 'create', label: 'Publicar Ideia', Icon: Lightbulb }
      ]
    },
    {
      title: 'Conta & Serviços',
      items: [
        ...(user ? [{ id: 'dashboard', label: t('nav.dashboard') || 'Painel', Icon: LayoutDashboard }] : []),
        { id: 'plans', label: 'Planos', Icon: CreditCard },
        { id: 'verification', label: 'Verificação', Icon: BadgeCheck },
        { id: 'download-app', label: 'App Android', Icon: Smartphone },
        { id: 'settings', label: t('settings.title') || 'Configurações', Icon: Settings },
        ...(isAdmin ? [{ id: 'admin', label: t('nav.admin') || 'Administração', Icon: Shield }] : [])
      ]
    }
  ];

  return (
    <>
      <header
        className={`app-header pt-safe bg-white border-b border-[#E4E6EB] sticky top-0 z-50 transition-transform duration-300 ease-in-out ${
          !isVisible ? '-translate-y-full' : 'translate-y-0'
        } ${
          hideOnMobile ? 'hidden lg:block' : 'block'
        }`}
      >
        <div className="w-full max-w-[1720px] mx-auto px-4 sm:px-6 pt-2 pb-1.5 relative" ref={menuPanelRef}>
          {/* Linha 1: marca KONECTA e menu */}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => handleNavClick('home')}
              className="flex min-h-[48px] shrink-0 items-center gap-2 active:scale-[0.98] transition-transform"
              aria-label="Página inicial KONECTA"
              title="KONECTA"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#1877F2] p-1.5">
                <svg viewBox="0 0 100 100" className="h-full w-full" fill="none" aria-hidden="true">
                  <rect x="24" y="16" width="15" height="68" rx="3.5" fill="#FFFFFF" />
                  <path d="M 35 52 L 72 17 C 74 15, 78 15, 80 17 L 82 19 C 84 21, 84 25, 81 28 L 48 59 Z" fill="#FFFFFF" />
                  <path d="M 44 48 L 74 78 C 76 80, 76 84, 74 86 L 71 89 C 69 91, 65 91, 63 88 L 36 61 Z" fill="#E7F3FF" />
                </svg>
              </div>
              <span className="text-[21px] font-extrabold tracking-tight text-[#1877F2] sm:text-[23px]">KONECTA</span>
            </button>

            <div className="flex shrink-0 items-center gap-2">
              {!user && (
                <button
                  type="button"
                  onClick={() => handleNavClick('login')}
                  className="min-h-[42px] rounded-xl bg-[#1877F2] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#0866D1] sm:px-4 sm:text-sm"
                >
                  Entrar
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== 'undefined' && window.innerWidth < 1024) {
                    handleNavClick('menu');
                  } else {
                    setMenuOpen((prev) => !prev);
                  }
                }}
                aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'}
                aria-expanded={menuOpen}
                title="Menu"
                className={`flex h-12 w-12 items-center justify-center rounded-2xl transition-colors active:scale-95 ${
                  menuOpen || currentTab === 'menu'
                    ? 'bg-[#E7F3FF] text-[#1877F2]'
                    : 'bg-[#F0F2F5] text-[#1C1E21] hover:bg-[#E4E6EB]'
                }`}
              >
                {menuOpen ? <X size={27} strokeWidth={2.2} /> : <Menu size={27} strokeWidth={2.2} />}
              </button>
            </div>
          </div>

          {/* Linha 2: cinco atalhos circulares, como no desenho de referência */}
          <div className="mt-4 grid grid-cols-5 items-center justify-items-center gap-2 pb-1">
            <button
              type="button"
              onClick={() => handleNavClick('search')}
              aria-label="Pesquisar"
              title="Pesquisar"
              className={`relative flex h-[52px] w-[52px] items-center justify-center rounded-full transition-all active:scale-95 sm:h-[60px] sm:w-[60px] ${currentTab === 'search' ? 'bg-[#DCEBFF] text-[#1877F2] ring-2 ring-[#1877F2]/20' : 'bg-[#F0F1F3] text-[#17191C] hover:bg-[#E5E7EB]'}`}
            >
              <Search size={29} strokeWidth={2.1} />
            </button>

            <button
              type="button"
              onClick={() => handleNavClick(user ? 'notifications' : 'login')}
              aria-label="Notificações"
              title="Notificações"
              className={`relative flex h-[52px] w-[52px] items-center justify-center rounded-full transition-all active:scale-95 sm:h-[60px] sm:w-[60px] ${currentTab === 'notifications' ? 'bg-[#DCEBFF] text-[#1877F2] ring-2 ring-[#1877F2]/20' : 'bg-[#F0F1F3] text-[#25282C] hover:bg-[#E5E7EB]'}`}
            >
              <Bell size={29} strokeWidth={2.1} />
              {user && unreadCount > 0 && (
                <span className="absolute right-0 top-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#E41E3F] px-1 text-[10px] font-bold text-white ring-2 ring-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleNavClick(user ? 'messages' : 'login')}
              aria-label="Mensagens"
              title="Mensagens"
              className={`relative flex h-[52px] w-[52px] items-center justify-center rounded-full transition-all active:scale-95 sm:h-[60px] sm:w-[60px] ${currentTab === 'messages' ? 'bg-[#DCEBFF] text-[#1877F2] ring-2 ring-[#1877F2]/20' : 'bg-[#F0F1F3] text-[#555B63] hover:bg-[#E5E7EB]'}`}
            >
              <MessageCircleMore size={30} strokeWidth={2.1} />
              {user && unreadMessagesCount > 0 && (
                <span className="absolute right-0 top-0 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#E41E3F] px-1 text-[10px] font-bold text-white ring-2 ring-white">
                  {unreadMessagesCount > 9 ? '9+' : unreadMessagesCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleNavClick('highlights')}
              aria-label="Destaques"
              title="Destaques"
              className={`flex h-[52px] w-[52px] items-center justify-center rounded-full transition-all active:scale-95 sm:h-[60px] sm:w-[60px] ${currentTab === 'highlights' ? 'bg-[#FFF0B8] ring-2 ring-amber-300' : 'bg-[#F0F1F3] hover:bg-[#FFF7DF]'}`}
            >
              <Star size={31} strokeWidth={2.2} className="fill-amber-400 text-amber-500" />
            </button>

            <button
              type="button"
              onClick={() => handleNavClick('videos')}
              aria-label="Vídeos"
              title="Vídeos"
              className={`flex h-[52px] w-[52px] items-center justify-center rounded-full transition-all active:scale-95 sm:h-[60px] sm:w-[60px] ${currentTab === 'videos' ? 'bg-[#DCEBFF] ring-2 ring-blue-300' : 'bg-[#F0F1F3] hover:bg-[#E7F3FF]'}`}
            >
              <Video size={31} strokeWidth={2.4} className="text-[#1877F2]" />
            </button>
          </div>

          {/* Unified Clean Facebook-style Menu Panel */}
          <AnimatePresence>
            {menuOpen && (
              <>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.14 }}
                  onClick={() => setMenuOpen(false)}
                  className="fixed inset-0 z-[105] bg-black/30 lg:bg-black/15"
                />
                <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.98 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  className="fixed lg:absolute inset-0 lg:inset-auto lg:top-full lg:right-4 lg:mt-2 lg:w-[400px] z-[110] bg-white border border-[#E4E6EB] lg:rounded-xl shadow-[0_8px_28px_rgba(0,0,0,0.12)] p-4 lg:max-h-[80vh] overflow-y-auto pb-[calc(5rem+env(safe-area-inset-bottom,0px))] lg:pb-4"
                >
                    <div className="flex items-center justify-between mb-3">
                      <h2 className="text-base font-bold text-[#1C1E21]">Menu</h2>
                      <button
                        type="button"
                        onClick={() => setMenuOpen(false)}
                        className="lg:hidden w-8 h-8 rounded-full bg-[#F0F2F5] flex items-center justify-center text-[#65676B]"
                        aria-label="Fechar menu"
                      >
                        <X size={17} />
                      </button>
                    </div>

                    {user && (
                      <button
                        type="button"
                        onClick={() => handleNavClick('profile')}
                        className="w-full mb-4 p-3 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB]/80 flex items-center gap-3 text-left transition-colors"
                      >
                        <StoryRingAvatar
                          userId={user.id}
                          avatarUrl={user.user_metadata?.avatar_url}
                          name={user.user_metadata?.full_name || 'A Minha Conta'}
                          sizeClass="w-11 h-11"
                          imageSize={48}
                          openStoryOnClick={false}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-[#1C1E21] truncate">
                            {user.user_metadata?.full_name || 'A Minha Conta'}
                          </p>
                          <p className="text-xs text-[#65676B] truncate">Ver o teu perfil</p>
                        </div>
                      </button>
                    )}

                    <div className="space-y-4">
                      {menuSections.map((section) => (
                        <div key={section.title}>
                          <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#65676B] px-1 mb-2">
                            {section.title}
                          </h3>
                          <div className="grid grid-cols-2 gap-2">
                            {section.items.map((item) => {
                              const ItemIcon = item.Icon;
                              const active = currentTab === item.id;
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => handleNavClick(item.id)}
                                  className={`p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-colors ${
                                    active
                                      ? 'bg-[#E7F3FF] border-[#1877F2]/30 text-[#1877F2]'
                                      : 'bg-white border-[#E4E6EB] hover:bg-[#F0F2F5] text-[#1C1E21]'
                                  }`}
                                >
                                  <span
                                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                      active ? 'bg-[#1877F2] text-white' : 'bg-[#F0F2F5] text-[#1877F2]'
                                    }`}
                                  >
                                    <ItemIcon size={17} />
                                  </span>
                                  <span className="text-xs font-semibold truncate">{item.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>

                    <KonectaCompanyPlatforms variant="drawer" />

                    <div className="mt-3">
                      <PWAInstallButton variant="light" />
                    </div>

                    <div className="mt-4 pt-3 border-t border-[#E4E6EB] flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => handleNavClick('help')}
                          className="inline-flex items-center gap-1 font-medium text-[#65676B] hover:text-[#1877F2]"
                        >
                          <HelpCircle size={14} />
                          <span>Ajuda</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleNavClick('policy-center')}
                          className="inline-flex items-center gap-1 font-medium text-[#65676B] hover:text-[#1877F2]"
                        >
                          <FileText size={14} />
                          <span>Políticas</span>
                        </button>
                      </div>

                      {user && (
                        <button
                          type="button"
                          onClick={() => {
                            onSignOut();
                            setMenuOpen(false);
                          }}
                          className="inline-flex items-center gap-1.5 font-semibold text-red-600 hover:text-red-700 py-1 px-2 rounded-lg hover:bg-red-50"
                        >
                          <LogOut size={14} />
                          <span>{t('common.signout') || 'Sair'}</span>
                        </button>
                      )}
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
        </div>
      </header>
    </>
  );
};

import React from 'react';
import { useT } from '../context/LanguageContext';
import { useUI } from '../context/UIContext';
import { Home, Newspaper, Plus, Compass, User, Video, Star } from 'lucide-react';

interface BottomNavProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  user: any;
  onOpenAuth: () => void;
  onOpenCreateMenu: () => void;
  unreadCount?: number;
  hidden?: boolean;
  variant?: 'default' | 'overlay';
}

export const BottomNav: React.FC<BottomNavProps> = ({
  currentTab,
  setCurrentTab,
  user,
  onOpenAuth,
  onOpenCreateMenu,
  unreadCount = 0,
  hidden = false
}) => {
  const { t } = useT();
  const { isBottomNavHidden } = useUI();
  if (hidden || isBottomNavHidden) return null;

  const leftTabs = [
    { id: 'home', label: t('nav.home') || 'Início', Icon: Home },
    { id: 'community', label: t('nav.feed') || 'Feed', Icon: Newspaper }
  ];

  const rightTabs = [
    { id: 'explore', label: t('nav.explore') || 'Explorar', Icon: Compass },
    { id: 'profile', label: 'Perfil', Icon: User, requiresAuth: true }
  ];

  const handleTabClick = (tabId: string, requiresAuth?: boolean) => {
    try {
      navigator.vibrate?.(6);
    } catch {}
    if (requiresAuth && !user) {
      onOpenAuth();
      return;
    }
    setCurrentTab(tabId);
    window.scrollTo(0, 0);
  };

  const renderTab = (tab: {
    id: string;
    label: string;
    Icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
    requiresAuth?: boolean;
  }) => {
    const isActive = currentTab === tab.id;
    const { Icon } = tab;

    return (
      <button
        key={tab.id}
        type="button"
        onClick={() => handleTabClick(tab.id, tab.requiresAuth)}
        aria-label={tab.label}
        title={tab.label}
        aria-current={isActive ? 'page' : undefined}
        className={`relative w-full min-h-[48px] h-full flex flex-col items-center justify-center gap-0.5 py-1 px-0.5 transition-colors active:scale-95 ${
          isActive ? 'text-[#1877F2]' : 'text-[#65676B] hover:text-[#1C1E21]'
        }`}
      >
        {isActive && (
          <span className="absolute top-0 left-3 right-3 h-[2.5px] bg-[#1877F2] rounded-b-full" />
        )}

        <div className="relative flex items-center justify-center w-7 h-6">
          <Icon
            size={tab.id === 'videos' || tab.id === 'highlights' ? 25 : 22}
            strokeWidth={isActive ? 2.6 : 2.1}
            className={isActive ? 'text-[#1877F2]' : 'text-[#65676B]'}
          />
          {tab.id === 'home' && unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-1 w-2 h-2 bg-[#E41E3F] rounded-full ring-2 ring-white" />
          )}
        </div>

        <span
          className={`text-[11px] leading-tight whitespace-nowrap truncate max-w-[68px] ${
            isActive ? 'font-bold text-[#1877F2]' : 'font-medium text-[#65676B]'
          }`}
        >
          {tab.label}
        </span>
      </button>
    );
  };

  return (
    <nav
      aria-label="Navegação inferior"
      className="bottom-nav fixed bottom-0 left-0 right-0 z-40 lg:hidden bg-white border-t border-[#E4E6EB] pb-safe"
    >
      <div className="grid grid-cols-5 items-center h-[58px] px-1 max-w-lg mx-auto">
        {leftTabs.map(renderTab)}

        <div className="flex flex-col items-center justify-center">
          <button
            type="button"
            onClick={() => {
              try {
                navigator.vibrate?.(8);
              } catch {}
              onOpenCreateMenu();
            }}
            aria-label="Criar"
            title="Criar"
            className="w-10 h-10 rounded-full bg-[#1877F2] hover:bg-[#0866D1] text-white flex items-center justify-center shadow-sm active:scale-90 transition-transform"
          >
            <Plus size={22} strokeWidth={2.6} />
          </button>
        </div>

        {rightTabs.map(renderTab)}
      </div>
    </nav>
  );
};

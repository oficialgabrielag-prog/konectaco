import React, { useState, useMemo } from 'react';
import {
  Home,
  Star,
  Newspaper,
  Compass,
  Users,
  Building2,
  Calendar,
  BookOpen,
  FolderKanban,
  Trophy,
  Lightbulb,
  LayoutDashboard,
  CreditCard,
  BadgeCheck,
  Settings,
  HelpCircle,
  FileText,
  Shield,
  LogOut,
  ChevronRight,
  Search,
  User,
  ExternalLink,
  Smartphone,
  Video
} from 'lucide-react';
import { StoryRingAvatar } from '../components/StoryRingAvatar';
import { KonectaCompanyPlatforms } from '../components/KonectaCompanyPlatforms';
import { UserBadge } from '../components/UserBadges';

interface MenuPageProps {
  user: any;
  isAdmin?: boolean;
  onNavigateTab: (tab: string) => void;
  onSignOut: () => void;
  onOpenAuth: () => void;
}

interface MenuItem {
  id: string;
  label: string;
  description: string;
  Icon: React.ComponentType<{ size?: number; className?: string }>;
  color: string;
  bgColor: string;
  badge?: string;
}

export const MenuPage: React.FC<MenuPageProps> = ({
  user,
  isAdmin = false,
  onNavigateTab,
  onSignOut,
  onOpenAuth,
}) => {
  const [searchTerm, setSearchTerm] = useState('');

  const userName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.display_name ||
    user?.email?.split('@')[0] ||
    'Membro Konecta';

  const userAvatar = user?.user_metadata?.avatar_url;

  const categories: { title: string; items: MenuItem[] }[] = useMemo(() => [
    {
      title: 'Social & Rede',
      items: [
        {
          id: 'home',
          label: 'Início',
          description: 'Feed principal e novidades',
          Icon: Home,
          color: 'text-[#1877F2]',
          bgColor: 'bg-[#E7F3FF]',
        },
        {
          id: 'videos',
          label: 'Vídeos',
          description: 'Reels e publicações em vídeo da comunidade',
          Icon: Video,
          color: 'text-[#1877F2]',
          bgColor: 'bg-[#E7F3FF]',
        },
        {
          id: 'highlights',
          label: 'Destaques',
          description: 'Campanhas e momentos em evidência',
          Icon: Star,
          color: 'text-amber-500',
          bgColor: 'bg-amber-50',
          badge: 'Popular',
        },
        {
          id: 'community',
          label: 'Feed de Publicações',
          description: 'Postagens de toda a comunidade',
          Icon: Newspaper,
          color: 'text-[#0866FF]',
          bgColor: 'bg-blue-50',
        },
        {
          id: 'explore',
          label: 'Explorar Tendências',
          description: 'Ideias, projetos e pessoas',
          Icon: Compass,
          color: 'text-teal-600',
          bgColor: 'bg-teal-50',
        },
        {
          id: 'communities',
          label: 'Grupos & Comunidades',
          description: 'Espaços de discussão e nichos',
          Icon: Users,
          color: 'text-indigo-600',
          bgColor: 'bg-indigo-50',
        },
        {
          id: 'organizations',
          label: 'Organizações & Parceiros',
          description: 'Empresas, ONGs e instituições',
          Icon: Building2,
          color: 'text-emerald-600',
          bgColor: 'bg-emerald-50',
        },
        {
          id: 'events',
          label: 'Eventos & Encontros',
          description: 'Calendário de atividades e palestras',
          Icon: Calendar,
          color: 'text-rose-600',
          bgColor: 'bg-rose-50',
        },
      ],
    },
    {
      title: 'Conhecimento & Oportunidades',
      items: [
        {
          id: 'library',
          label: 'Livros & Cursos',
          description: 'Biblioteca digital com leitor online',
          Icon: BookOpen,
          color: 'text-purple-600',
          bgColor: 'bg-purple-50',
          badge: 'Novo Leitor',
        },
        {
          id: 'projects',
          label: 'Projetos & Startups',
          description: 'Iniciativas em desenvolvimento',
          Icon: FolderKanban,
          color: 'text-amber-600',
          bgColor: 'bg-amber-50',
        },
        {
          id: 'challenges',
          label: 'Desafios Konecta',
          description: 'Competições com prémios e destaque',
          Icon: Trophy,
          color: 'text-yellow-600',
          bgColor: 'bg-yellow-50',
        },
        {
          id: 'create',
          label: 'Publicar Ideia',
          description: 'Partilha as tuas inovações',
          Icon: Lightbulb,
          color: 'text-sky-600',
          bgColor: 'bg-sky-50',
        },
      ],
    },
    {
      title: 'Conta & Serviços',
      items: [
        ...(user
          ? [
              {
                id: 'dashboard',
                label: 'Painel do Utilizador',
                description: 'Estatísticas e gestão da tua conta',
                Icon: LayoutDashboard,
                color: 'text-[#1877F2]',
                bgColor: 'bg-[#E7F3FF]',
              },
            ]
          : []),
        {
          id: 'plans',
          label: 'Planos Konecta',
          description: 'Destaques e benefícios exclusivos',
          Icon: CreditCard,
          color: 'text-emerald-600',
          bgColor: 'bg-emerald-50',
        },
        {
          id: 'verification',
          label: 'Selo de Verificação',
          description: 'Autenticidade pessoal ou institucional',
          Icon: BadgeCheck,
          color: 'text-blue-600',
          bgColor: 'bg-blue-50',
        },
        {
          id: 'settings',
          label: 'Configurações',
          description: 'Segurança, notificações e preferências',
          Icon: Settings,
          color: 'text-slate-600',
          bgColor: 'bg-slate-100',
        },
        {
          id: 'help',
          label: 'Ajuda & Suporte',
          description: 'Perguntas frequentes e contactos',
          Icon: HelpCircle,
          color: 'text-cyan-600',
          bgColor: 'bg-cyan-50',
        },
        {
          id: 'download-app',
          label: 'App KONECTA (Android)',
          description: 'Descarrega a aplicação oficial para Android',
          Icon: Smartphone,
          color: 'text-emerald-600',
          bgColor: 'bg-emerald-50',
          badge: 'App',
        },
        {
          id: 'policy-center',
          label: 'Políticas & Privacidade',
          description: 'Diretrizes da comunidade e termos',
          Icon: FileText,
          color: 'text-slate-500',
          bgColor: 'bg-slate-100',
        },
        ...(isAdmin
          ? [
              {
                id: 'admin',
                label: 'Painel de Administração',
                description: 'Gestão da plataforma e aprovações',
                Icon: Shield,
                color: 'text-red-600',
                bgColor: 'bg-red-50',
                badge: 'Admin',
              },
            ]
          : []),
      ],
    },
  ], [user, isAdmin]);

  const filteredCategories = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return categories;
    return categories
      .map((cat) => ({
        ...cat,
        items: cat.items.filter(
          (item) =>
            item.label.toLowerCase().includes(term) ||
            item.description.toLowerCase().includes(term)
        ),
      }))
      .filter((cat) => cat.items.length > 0);
  }, [categories, searchTerm]);

  return (
    <div className="min-h-screen bg-[#F0F2F5] pb-24 lg:pb-12">
      <div className="max-w-4xl mx-auto px-4 py-4 sm:py-6 space-y-5">
        
        {/* Header Title & Search */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1C1E21] tracking-tight">
              Menu
            </h1>
            <p className="text-xs sm:text-sm text-[#65676B] font-medium">
              Explora todas as opções e serviços da plataforma KONECTA
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search
              size={18}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#65676B]"
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Pesquisar no menu..."
              className="w-full h-10 pl-10 pr-4 bg-white border border-[#E4E6EB] rounded-xl text-sm text-[#1C1E21] placeholder-[#8A8D91] focus:outline-none focus:ring-2 focus:ring-[#1877F2]/30 focus:border-[#1877F2] transition-all shadow-xs"
            />
          </div>
        </div>

        {/* User Profile Card */}
        {user ? (
          <div className="bg-white rounded-2xl border border-[#E4E6EB] p-3.5 sm:p-4 shadow-xs">
            <button
              type="button"
              onClick={() => onNavigateTab('profile')}
              className="w-full flex items-center justify-between gap-3 text-left p-1 rounded-xl hover:bg-[#F0F2F5]/70 active:scale-[0.99] transition-all"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <StoryRingAvatar
                  userId={user.id}
                  avatarUrl={userAvatar}
                  name={userName}
                  sizeClass="w-13 h-13 sm:w-14 sm:h-14"
                  imageSize={56}
                  fallbackTextClass="font-bold text-base text-[#1877F2] bg-[#E7F3FF]"
                  openStoryOnClick={false}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-base sm:text-lg text-[#1C1E21] truncate">
                      {userName}
                    </span>
                    <UserBadge profile={user.user_metadata} size="sm" showPlan />
                  </div>
                  <p className="text-xs sm:text-sm text-[#65676B] font-medium flex items-center gap-1">
                    <span>Ver o teu perfil</span>
                    <span className="text-[#1877F2] font-semibold">· Editar biografia</span>
                  </p>
                </div>
              </div>

              <div className="w-9 h-9 rounded-full bg-[#F0F2F5] flex items-center justify-center text-[#65676B] shrink-0">
                <ChevronRight size={18} />
              </div>
            </button>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-[#E4E6EB] p-4 text-center space-y-3 shadow-xs">
            <p className="text-sm font-semibold text-[#1C1E21]">
              Inicia sessão para ter acesso completo a todas as funcionalidades
            </p>
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-6 py-2.5 bg-[#1877F2] hover:bg-[#0866D1] text-white rounded-xl text-sm font-bold shadow-xs active:scale-95 transition-all"
            >
              Iniciar Sessão
            </button>
          </div>
        )}

        {/* Menu Sections Grid */}
        <div className="space-y-6">
          {filteredCategories.map((section) => (
            <div key={section.title} className="space-y-2.5">
              <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-[#65676B] px-1">
                {section.title}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
                {section.items.map((item) => {
                  const Icon = item.Icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onNavigateTab(item.id);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="bg-white border border-[#E4E6EB] hover:border-[#1877F2]/40 hover:shadow-xs p-3.5 rounded-2xl text-left flex items-start gap-3 transition-all active:scale-[0.98] group"
                    >
                      <div
                        className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 overflow-hidden ${item.bgColor} ${item.color} group-hover:scale-105 transition-transform`}
                      >
                        {item.id === 'download-app' ? (
                          <img src="/icon-192.png" alt="App KONECTA" className="w-full h-full object-cover" />
                        ) : (
                          <Icon size={22} />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-sm text-[#1C1E21] group-hover:text-[#1877F2] transition-colors truncate">
                            {item.label}
                          </span>
                          {item.badge && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#1877F2]/10 text-[#1877F2]">
                              {item.badge}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#65676B] line-clamp-1 mt-0.5 font-normal">
                          {item.description}
                        </p>
                      </div>

                      <ChevronRight
                        size={16}
                        className="text-[#BCC0C4] group-hover:text-[#1877F2] shrink-0 self-center transition-colors"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {filteredCategories.length === 0 && (
            <div className="bg-white rounded-2xl border border-[#E4E6EB] p-8 text-center text-[#65676B]">
              Nenhuma opção encontrada para "{searchTerm}".
            </div>
          )}
        </div>

        {/* Sign Out Action */}
        {user && (
          <div className="pt-2">
            <button
              type="button"
              onClick={onSignOut}
              className="w-full bg-white hover:bg-rose-50 border border-[#E4E6EB] hover:border-rose-200 text-[#E41E3F] p-3.5 rounded-2xl font-bold text-sm flex items-center justify-center gap-2.5 transition-all active:scale-[0.99] shadow-xs"
            >
              <LogOut size={18} />
              <span>Terminar Sessão</span>
            </button>
          </div>
        )}

        {/* Company Platforms Section */}
        <div className="pt-4">
          <KonectaCompanyPlatforms variant="card" />
        </div>

        {/* Legal & Brand Footer Info */}
        <div className="pt-2 text-center text-xs text-[#8A8D91] space-y-1">
          <p className="font-semibold text-[#65676B]">KONECTA Angola · Rede Social & Plataforma Digital</p>
          <div className="flex items-center justify-center gap-2 text-[11px] flex-wrap">
            <button
              type="button"
              onClick={() => onNavigateTab('policy-center')}
              className="hover:underline"
            >
              Termos
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => onNavigateTab('privacy-policy')}
              className="hover:underline"
            >
              Privacidade
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => onNavigateTab('help')}
              className="hover:underline"
            >
              Ajuda
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};

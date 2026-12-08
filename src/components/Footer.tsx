import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, PinOff, Megaphone, Music, Pause, ArrowUp, ArrowUpRight, Compass, BookOpen, CreditCard, ShieldCheck, HelpCircle, Download, Home, Video, Sparkles, MessageCircle, Mail, Globe } from 'lucide-react';
import { PWAInstallButton } from './PWAComponents';
import { KonectaCompanyPlatforms } from './KonectaCompanyPlatforms';
import { RealContentMediaPreview } from './RealContentMediaPreview';
import { d1Client } from '../lib/d1Client';
import { supabase } from '../lib/supabaseClient';
import { useUI } from '../context/UIContext';
import { invalidatePinnedCache, usePinnedFooterItems } from '../lib/pinnedContent';
import { globalPlayback } from '../lib/globalPlaybackManager';
import { openMusicFullscreen } from './MusicFullscreenModal';
import { EmailSubscribeForm } from './EmailSubscribeForm';

export const Footer: React.FC<{ onNavigateTab?: (tab: string) => void }> = ({ onNavigateTab }) => {
  const { showToast } = useUI();
  const pinnedItems = usePinnedFooterItems();
  const newsItems = pinnedItems
    .filter((item) => item.content_type !== 'reel' && !String(item.route || '').startsWith('/r/'))
    .slice(0, 8);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [unpinningId, setUnpinningId] = useState<string | null>(null);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    let active = true;
    const checkAdmin = async () => {
      try {
        const adm = await d1Client.isAdmin();
        if (active) setIsAdminUser(Boolean(adm));
      } catch {
        if (active) setIsAdminUser(false);
      }
    };
    checkAdmin();
    const { data: authSub } = supabase.auth.onAuthStateChange(() => {
      checkAdmin();
    });
    return () => {
      active = false;
      authSub?.subscription?.unsubscribe();
    };
  }, [pinnedItems]);

  useEffect(() => {
    const unsub = globalPlayback.subscribe((active) => {
      if (!active || !String(active.id || '').startsWith('footer-music-')) {
        setPlayingAudioId(null);
      }
    });
    return () => {
      unsub();
      if (audioRef.current) {
        try {
          audioRef.current.pause();
          audioRef.current.src = '';
        } catch {}
      }
    };
  }, []);

  const handleToggleFooterMusic = (item: any, e: React.MouseEvent) => {
    e.stopPropagation();
    const audioUrl = item.audio_url || item.music_track?.audio_url;
    if (!audioUrl) return;
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
    setPlayingAudioId(null);
    openMusicFullscreen({
      postId: item.id,
      track: item.music_track,
      audioUrl,
      title: item.music_track?.title || item.title || 'Música em destaque',
      artist: item.music_track?.artist,
      coverUrl: item.music_track?.cover_url || item.image_url || item.thumbnail_url || item.target_content?.image_url || null,
      startMs: item.music_start_ms,
      endMs: item.music_end_ms,
      volume: item.music_volume
    });
  };

  const handleNewsLinkClick = (url: string) => {
    if (!url) return;
    if (url.startsWith('/')) {
      window.history.pushState({}, '', url);
      window.dispatchEvent(new PopStateEvent('popstate'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleUnpinItem = async (item: { id: string; route?: string | null; link_url?: string | null }) => {
    if (unpinningId) return;
    setUnpinningId(item.id);
    try {
      const targetUrl = item.route || item.link_url || '';
      if (targetUrl && /^\/(p|i|c|l|u|op)\//.test(targetUrl)) {
        await d1Client.platformNews.unpinByUrl(targetUrl);
      } else {
        await d1Client.platformNews.remove(item.id);
      }
      invalidatePinnedCache();
      showToast('Conteúdo desafixado do rodapé.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Erro ao desafixar conteúdo.', 'error');
    } finally {
      setUnpinningId(null);
    }
  };



  const hasPinnedNews = newsItems.length > 0;
  const repeatCount = hasPinnedNews ? Math.max(1, Math.ceil(4 / newsItems.length)) : 1;
  const repeatedNews = hasPinnedNews ? Array.from({ length: repeatCount }, () => newsItems).flat() : [];

  const tickerLinks = [
    { label: 'KONECTA Angola — Conecta, Partilha e Cresce.', tag: 'Plataforma', tab: 'home' },
    { label: 'Explorar Pessoas, Grupos & Oportunidades', tag: 'Explorar', tab: 'explore' },
    { label: 'Livros & Conteúdos Digitais', tag: 'Biblioteca', tab: 'library' },
    { label: 'Planos & Subscrições', tag: 'Serviços', tab: 'plans' },
    { label: 'Selo de Verificação Oficial', tag: 'Confiança', tab: 'verification' },
    { label: 'Centro de Termos & Políticas', tag: 'Políticas', tab: 'policy-center' },
    { label: 'Ajuda & Suporte WhatsApp: 976 848 444', tag: 'Suporte', href: 'https://wa.me/244976848444' },
    { label: 'Vai Dar Namoro — Conexões & Relacionamentos', tag: 'KONECTA', href: 'https://freevdn.netlify.app' },
    { label: 'Cunene Vagas — Empregos & Oportunidades', tag: 'KONECTA', href: 'https://www.cunenevagas.online' }
  ];

  const marqueeDurationSec = hasPinnedNews
    ? Math.max(24, repeatedNews.length * 8)
    : 36;

  const renderMarqueeTrack = (copyIdx: number) => (
    <div
      key={`marquee-copy-${copyIdx}`}
      aria-hidden={copyIdx === 1}
      className="flex flex-row flex-nowrap items-center gap-5 pr-5 shrink-0"
    >
      {hasPinnedNews
        ? repeatedNews.map((item, idx) => {
            const targetRoute = item.route || item.link_url || '';
            const firstMediaItem = Array.isArray(item.media_items) ? item.media_items[0] : null;
            const targetContent: any = (item as any).target_content || null;
            const resolvedThumb =
              item.thumbnail_url ||
              item.image_url ||
              targetContent?.thumbnail_url ||
              targetContent?.image_url ||
              (firstMediaItem && firstMediaItem.media_type !== 'video' ? firstMediaItem.url : null);
            const resolvedImage =
              item.image_url ||
              resolvedThumb ||
              null;
            const resolvedVideo =
              item.video_url ||
              targetContent?.video_url ||
              (firstMediaItem && firstMediaItem.media_type === 'video' ? firstMediaItem.url : null);
            const hasRealMedia = Boolean(resolvedImage || resolvedThumb || resolvedVideo);
            const hasMusic = Boolean(item.audio_url || item.music_track?.audio_url);
            const isMusicPlaying = playingAudioId === item.id;

            return (
              <div
                key={`${copyIdx}-${item.id}-${idx}`}
                className="flex flex-row items-center gap-3 w-[250px] sm:w-[300px] md:w-[340px] shrink-0 whitespace-normal border-r border-white/15 pr-4 py-1"
              >
                {hasRealMedia && (
                  <RealContentMediaPreview
                    contentType={item.content_type}
                    imageUrl={resolvedImage}
                    videoUrl={resolvedVideo}
                    thumbnailUrl={resolvedThumb}
                    title={item.title}
                    variant="footer-ticker"
                    onOpenRoute={
                      targetRoute ? () => handleNewsLinkClick(targetRoute) : undefined
                    }
                  />
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="font-bold uppercase tracking-wider text-[#93C5FD] truncate">
                      {item.tag || 'Destaque'}
                      {item.created_at ? ` · ${new Date(item.created_at).toLocaleDateString('pt-AO')}` : ''}
                    </span>
                    {isAdminUser && copyIdx === 0 && (
                      <button
                        type="button"
                        disabled={unpinningId === item.id}
                        onClick={() => handleUnpinItem(item)}
                        title="Desafixar do rodapé"
                        aria-label="Desafixar do rodapé"
                        className="p-1 text-white/60 hover:text-red-300 transition-colors disabled:opacity-50 shrink-0"
                      >
                        <PinOff size={12} />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    tabIndex={copyIdx === 1 ? -1 : 0}
                    onClick={() => targetRoute ? handleNewsLinkClick(targetRoute) : onNavigateTab?.('highlights')}
                    className="text-left w-full group"
                  >
                    <h5 className="text-xs font-bold text-white group-hover:underline truncate">
                      {item.title}
                    </h5>
                    {item.summary && (
                      <p className="text-[11px] text-white/75 truncate">{item.summary}</p>
                    )}
                  </button>

                  {hasMusic && (
                    <button
                      type="button"
                      tabIndex={copyIdx === 1 ? -1 : 0}
                      onClick={(e) => handleToggleFooterMusic(item, e)}
                      className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#93C5FD] hover:text-white transition-colors truncate max-w-full"
                    >
                      {isMusicPlaying ? <Pause size={11} /> : <Music size={11} />}
                      <span className="truncate">
                        {item.music_track?.title || 'Ouvir música em destaque'}
                      </span>
                    </button>
                  )}
                </div>

                {targetRoute && (
                  <button
                    type="button"
                    tabIndex={copyIdx === 1 ? -1 : 0}
                    onClick={() => handleNewsLinkClick(targetRoute)}
                    aria-label="Abrir conteúdo"
                    className="text-white/70 hover:text-white p-1.5 shrink-0 transition-colors"
                  >
                    <ExternalLink size={13} />
                  </button>
                )}
              </div>
            );
          })
        : tickerLinks.map((entry, idx) => (
            <button
              key={`${copyIdx}-ticker-${idx}`}
              type="button"
              tabIndex={copyIdx === 1 ? -1 : 0}
              onClick={() => {
                if (entry.href) {
                  window.open(entry.href, '_blank', 'noopener,noreferrer');
                } else if (entry.tab && onNavigateTab) {
                  onNavigateTab(entry.tab);
                }
              }}
              className="flex flex-row items-center gap-2 pr-4 border-r border-white/15 py-1 text-left transition-colors shrink-0 hover:opacity-85"
            >
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#93C5FD] shrink-0">
                {entry.tag}
              </span>
              <span className="text-white/40" aria-hidden="true">·</span>
              <span className="text-xs font-semibold text-white whitespace-nowrap">
                {entry.label}
              </span>
              <ExternalLink size={11} className="text-white/60 shrink-0" />
            </button>
          ))}
    </div>
  );

  const footerGroups = [
    {
      title: 'Explorar',
      links: [
        { label: 'Início', tab: 'home', icon: Home },
        { label: 'Explorar pessoas', tab: 'explore', icon: Compass },
        { label: 'Vídeos', tab: 'videos', icon: Video },
        { label: 'Destaques', tab: 'highlights', icon: Sparkles },
        { label: 'Biblioteca digital', tab: 'library', icon: BookOpen },
      ],
    },
    {
      title: 'Serviços',
      links: [
        { label: 'Planos & subscrições', tab: 'plans', icon: CreditCard },
        { label: 'Selo oficial', tab: 'verification', icon: ShieldCheck },
        { label: 'Instalar aplicação', tab: 'download-app', icon: Download },
      ],
    },
    {
      title: 'Ajuda & confiança',
      links: [
        { label: 'Centro de ajuda', tab: 'help', icon: HelpCircle },
        { label: 'Termos & políticas', tab: 'policy-center', icon: ShieldCheck },
        { label: 'Configurações', tab: 'settings', icon: Globe },
      ],
    },
  ];

  const navigateFooter = (tab: string) => {
    if (!onNavigateTab) return;
    onNavigateTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="relative overflow-hidden bg-[#071A36] text-white pb-24 lg:pb-8">
      <audio
        ref={audioRef}
        preload="none"
        onEnded={() => setPlayingAudioId(null)}
        onPause={() => {
          if (audioRef.current?.paused) setPlayingAudioId(null);
        }}
      />

      {/* Destaques e atalhos da plataforma */}
      <div className="konecta-ticker border-b border-white/10">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-blue-200 shrink-0">
                <Megaphone size={14} />
              </span>
              <h4 className="font-bold uppercase text-[10px] sm:text-[11px] tracking-[0.14em] text-white/90 truncate">
                {hasPinnedNews ? 'Destaques & novidades' : 'Descubra a KONECTA'}
              </h4>
            </div>
            {onNavigateTab && (
              <button
                type="button"
                onClick={() => navigateFooter('highlights')}
                className="text-[11px] font-semibold text-blue-200 hover:text-white transition-colors whitespace-nowrap"
              >
                Ver todos <ArrowUpRight size={12} className="inline" />
              </button>
            )}
          </div>
          <div
            className="footer-marquee-viewport"
            style={{ ['--marquee-duration' as any]: `${marqueeDurationSec}s` }}
          >
            <div className="konecta-ticker-track">
              {renderMarqueeTrack(0)}
              {renderMarqueeTrack(1)}
            </div>
          </div>
        </div>
      </div>

      <div className="relative max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-9 sm:pt-12">
        <div className="pointer-events-none absolute -top-16 right-0 h-64 w-64 rounded-full bg-blue-500/10 blur-3xl" />

        {/* Marca e navegação */}
        <div className="relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.35fr_1fr_1fr_1fr] gap-8 lg:gap-10">
          <section className="space-y-5">
            <div className="flex items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#3992FF] to-[#1260D8] text-xl font-black text-white shadow-lg shadow-blue-950/30 ring-1 ring-white/20">
                K
              </span>
              <div>
                <div className="text-[25px] leading-none font-black tracking-[-0.06em] text-white">KONECTA</div>
                <div className="mt-1 text-[10px] font-bold uppercase tracking-[0.2em] text-blue-200">Angola</div>
              </div>
            </div>
            <p className="max-w-sm text-sm leading-6 text-blue-100/75">
              Conecta pessoas, ideias e oportunidades. Um espaço para partilhar, descobrir e crescer em comunidade.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="https://wa.me/244976848444"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#1877F2] px-3 py-2 text-xs font-bold text-white transition hover:bg-blue-500"
              >
                <MessageCircle size={14} /> Falar connosco
                <ArrowUpRight size={12} />
              </a>
              <div className="[&_button]:!min-h-10 [&_button]:!rounded-xl [&_button]:!border-white/15 [&_button]:!bg-white/[0.07] [&_button]:!px-3 [&_button]:!py-2 [&_button]:!text-xs [&_button]:!text-white">
                <PWAInstallButton variant="light" />
              </div>
            </div>
          </section>

          {footerGroups.map((group) => (
            <nav key={group.title} aria-label={group.title} className="space-y-4">
              <h3 className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-blue-200">{group.title}</h3>
              <ul className="space-y-3">
                {group.links.map((link) => {
                  const Icon = link.icon;
                  return (
                    <li key={link.tab}>
                      <button
                        type="button"
                        onClick={() => navigateFooter(link.tab)}
                        className="group inline-flex items-center gap-2.5 text-left text-[13px] text-blue-100/75 transition hover:text-white"
                      >
                        <Icon size={15} className="text-blue-300/80 transition group-hover:text-blue-200" />
                        <span>{link.label}</span>
                        <ArrowUpRight size={11} className="opacity-0 transition group-hover:opacity-100" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>
          ))}
        </div>

        {/* Subscrição em destaque: consentimento continua explícito */}
        <section className="relative mt-10 sm:mt-12 overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-[#12366D] to-[#0C2852] p-4 sm:p-6 shadow-xl shadow-black/10">
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_minmax(300px,480px)] lg:items-center gap-5">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-blue-200">
                <Mail size={19} />
              </span>
              <div>
                <h3 className="text-base sm:text-lg font-extrabold text-white">Novidades da KONECTA, no teu email</h3>
                <p className="mt-1 max-w-xl text-xs sm:text-sm leading-5 text-blue-100/75">
                  Recebe atualizações e novidades. A subscrição é opcional e podes cancelar quando quiseres.
                </p>
              </div>
            </div>
            <div className="rounded-xl bg-white p-3 sm:p-4">
              <EmailSubscribeForm variant="featured" />
            </div>
          </div>
        </section>

        {/* Ecossistema e informação legal */}
        <section className="mt-8 rounded-2xl border border-white/10 bg-white p-4 sm:p-5">
          <KonectaCompanyPlatforms variant="footer" />
        </section>

        <div className="mt-7 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-white/10 pt-5 pb-2">
          <p className="text-[11px] leading-5 text-blue-100/55">
            © {new Date().getFullYear()} KONECTA Angola. Todos os direitos reservados. <span className="hidden sm:inline">Feito em Angola.</span>
          </p>
          <div className="flex items-center gap-4">
            <span className="text-[11px] text-blue-100/55">Luanda, Angola</span>
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-[11px] font-semibold text-blue-100/80 transition hover:border-blue-300/40 hover:text-white"
              aria-label="Voltar ao topo da página"
            >
              Voltar ao topo <ArrowUp size={13} />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};

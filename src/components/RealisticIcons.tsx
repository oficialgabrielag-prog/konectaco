import React, { useId } from 'react';

export interface RealisticIconProps {
  size?: number;
  className?: string;
  active?: boolean;
}

/** Casa realista com telhado em ardósia, janela iluminada e porta de madeira */
export const RealHomeIcon: React.FC<RealisticIconProps> = ({ size = 24, className = '', active = false }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`roof-${uid}`} x1="4" y1="3" x2="24" y2="15" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={active ? '#1B498A' : '#325688'} />
          <stop offset="100%" stopColor="#0D2242" />
        </linearGradient>
        <linearGradient id={`wall-${uid}`} x1="7" y1="11" x2="21" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#E2E8F0" />
        </linearGradient>
        <linearGradient id={`door-${uid}`} x1="12" y1="16" x2="16" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F5BD35" />
          <stop offset="100%" stopColor="#B87A08" />
        </linearGradient>
      </defs>
      {/* Chimney */}
      <rect x="18.5" y="5.5" width="3" height="5" rx="0.8" fill="#102D57" />
      {/* Wall body */}
      <path d="M6 12.5L14 6L22 12.5V22.5C22 23.6 21.1 24.5 20 24.5H8C6.9 24.5 6 23.6 6 22.5V12.5Z" fill={`url(#wall-${uid})`} stroke="#CBD5E1" strokeWidth="0.7" />
      {/* Roof */}
      <path d="M3.2 13.2L13.3 4.6C13.7 4.25 14.3 4.25 14.7 4.6L24.8 13.2C25.2 13.55 25.25 14.15 24.9 14.55C24.55 14.95 23.95 15 23.55 14.65L14 6.5L4.45 14.65C4.05 15 3.45 14.95 3.1 14.55C2.75 14.15 2.8 13.55 3.2 13.2Z" fill={`url(#roof-${uid})`} />
      {/* Roof golden ridge */}
      <path d="M5 12.5L14 5L23 12.5" stroke="#F5BD35" strokeWidth="0.9" strokeLinecap="round" opacity={active ? 0.95 : 0.6} />
      {/* Door */}
      <path d="M11.5 17C11.5 16.17 12.17 15.5 13 15.5H15C15.83 15.5 16.5 16.17 16.5 17V24.5H11.5V17Z" fill={`url(#door-${uid})`} />
      <circle cx="15.2" cy="20.2" r="0.65" fill="#102D57" />
      {/* Window */}
      <rect x="7.8" y="13.5" width="2.8" height="2.8" rx="0.6" fill="#FDE68A" stroke="#102D57" strokeWidth="0.6" />
    </svg>
  );
};

/** Bússola metálica realista com agulha magnética */
export const RealExploreIcon: React.FC<RealisticIconProps> = ({ size = 24, className = '', active = false }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`rim-${uid}`} x1="3" y1="3" x2="25" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE17D" />
          <stop offset="50%" stopColor="#E6A822" />
          <stop offset="100%" stopColor="#9A6605" />
        </linearGradient>
        <radialGradient id={`dial-${uid}`} cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="80%" stopColor="#E6ECF5" />
          <stop offset="100%" stopColor="#CBD5E1" />
        </radialGradient>
      </defs>
      {/* Brass outer bezel */}
      <circle cx="14" cy="14" r="11.2" fill={`url(#rim-${uid})`} />
      {/* Dial face */}
      <circle cx="14" cy="14" r="9.2" fill={`url(#dial-${uid})`} stroke="#102D57" strokeWidth="0.6" />
      {/* Cardinal ticks */}
      <path d="M14 5.8V7.2M14 20.8V22.2M5.8 14H7.2M20.8 14H22.2" stroke="#102D57" strokeWidth="1.2" strokeLinecap="round" opacity="0.65" />
      {/* North red needle */}
      <path d="M14 14L17.9 8.6L15.4 15.4L14 14Z" fill="#E11D48" />
      <path d="M14 14L17.9 8.6L12.6 12.6L14 14Z" fill="#FB7185" />
      {/* South navy needle */}
      <path d="M14 14L10.1 19.4L12.6 12.6L14 14Z" fill="#102D57" />
      <path d="M14 14L10.1 19.4L15.4 15.4L14 14Z" fill="#1E4A8A" />
      {/* Center brass pivot */}
      <circle cx="14" cy="14" r="1.7" fill="#F5BD35" stroke="#102D57" strokeWidth="0.6" />
      {active && <circle cx="13.5" cy="13.5" r="0.6" fill="#FFFFFF" opacity="0.9" />}
    </svg>
  );
};

/** Camadas editoriais de Feed em relevo */
export const RealFeedIcon: React.FC<RealisticIconProps> = ({ size = 24, className = '', active = false }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`front-${uid}`} x1="4" y1="4" x2="22" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={active ? '#1B498A' : '#254C83'} />
          <stop offset="100%" stopColor="#0C1F3D" />
        </linearGradient>
      </defs>
      {/* Back sheet */}
      <rect x="6" y="15.5" width="17" height="8" rx="2.2" fill="#CBD5E1" stroke="#94A3B8" strokeWidth="0.6" />
      {/* Middle sheet */}
      <rect x="5" y="11" width="18" height="9" rx="2.2" fill="#F5BD35" stroke="#D99B16" strokeWidth="0.6" />
      {/* Front editorial card */}
      <rect x="4" y="4.5" width="20" height="11.5" rx="2.6" fill={`url(#front-${uid})`} />
      {/* Photo miniature inside card */}
      <rect x="6.5" y="7" width="5.5" height="6.5" rx="1.2" fill="#F5BD35" />
      <circle cx="8.3" cy="9" r="0.9" fill="#FFFFFF" />
      <path d="M7 12.5L8.8 10.6L10.3 12L11.5 11L12 13H7V12.5Z" fill="#102D57" opacity="0.7" />
      {/* Text lines */}
      <rect x="13.8" y="7.5" width="7.5" height="1.8" rx="0.9" fill="#FFFFFF" />
      <rect x="13.8" y="10.8" width="5.2" height="1.5" rx="0.75" fill="#93C5FD" opacity="0.85" />
    </svg>
  );
};

/** Claquete de cinema realista para Reels */
export const RealReelsIcon: React.FC<RealisticIconProps> = ({ size = 24, className = '', active = false }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`slate-${uid}`} x1="3" y1="8" x2="25" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#090D16" />
        </linearGradient>
        <linearGradient id={`play-${uid}`} x1="11" y1="13" x2="19" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE17D" />
          <stop offset="100%" stopColor="#EA9D0D" />
        </linearGradient>
      </defs>
      {/* Clapper body */}
      <rect x="3.5" y="10" width="21" height="14.5" rx="3" fill={`url(#slate-${uid})`} stroke="#334155" strokeWidth="0.7" />
      {/* Top hinged clapper bar */}
      <path d="M3.5 9C3.5 7.6 4.45 6.4 5.8 6.05L21.5 2.5C22.4 2.3 23.3 2.85 23.5 3.75L24.1 6.4L4.2 10.8L3.5 9Z" fill="#0F172A" stroke="#475569" strokeWidth="0.6" />
      {/* Clapper diagonal stripes */}
      <path d="M7.5 5.7L10 9.4M12.8 4.5L15.3 8.2M18.1 3.3L20.6 7" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="butt" />
      {/* Play prism */}
      <circle cx="14" cy="17.2" r="4.6" fill={active ? '#FFFFFF' : 'rgba(255,255,255,0.14)'} />
      <path d="M12.6 14.8L17 17.2L12.6 19.6V14.8Z" fill={`url(#play-${uid})`} />
    </svg>
  );
};

/** Edifício corporativo realista com vidro e pilares */
export const RealOrgIcon: React.FC<RealisticIconProps> = ({ size = 24, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`tower-${uid}`} x1="5" y1="3" x2="17" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#265496" />
          <stop offset="100%" stopColor="#0E2549" />
        </linearGradient>
        <linearGradient id={`annex-${uid}`} x1="17" y1="10" x2="24" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#CBD5E1" />
          <stop offset="100%" stopColor="#94A3B8" />
        </linearGradient>
      </defs>
      {/* Side wing */}
      <path d="M16.5 10.5H22.2C23.1 10.5 23.8 11.2 23.8 12.1V24.5H16.5V10.5Z" fill={`url(#annex-${uid})`} />
      {/* Main tower */}
      <path d="M4.2 6C4.2 4.9 5.1 4 6.2 4H15.5C16.6 4 17.5 4.9 17.5 6V24.5H4.2V6Z" fill={`url(#tower-${uid})`} />
      {/* Gold roof accent */}
      <rect x="6.5" y="2.8" width="8.7" height="1.5" rx="0.7" fill="#F5BD35" />
      {/* Lit windows */}
      <rect x="6.6" y="7" width="2.4" height="2.4" rx="0.5" fill="#BAE6FD" />
      <rect x="10.8" y="7" width="2.4" height="2.4" rx="0.5" fill="#FDE68A" />
      <rect x="6.6" y="11" width="2.4" height="2.4" rx="0.5" fill="#FDE68A" />
      <rect x="10.8" y="11" width="2.4" height="2.4" rx="0.5" fill="#BAE6FD" />
      <rect x="6.6" y="15" width="2.4" height="2.4" rx="0.5" fill="#BAE6FD" />
      <rect x="10.8" y="15" width="2.4" height="2.4" rx="0.5" fill="#BAE6FD" />
      <rect x="18.8" y="13" width="2.6" height="2" rx="0.4" fill="#1E3A8A" opacity="0.6" />
      <rect x="18.8" y="16.8" width="2.6" height="2" rx="0.4" fill="#1E3A8A" opacity="0.6" />
      {/* Revolving entrance door */}
      <rect x="8.8" y="20" width="4" height="4.5" rx="0.6" fill="#F5BD35" />
    </svg>
  );
};

/** Livro aberto realista com páginas em creme e marcador dourado/carmesim */
export const RealLibraryIcon: React.FC<RealisticIconProps> = ({ size = 24, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`cover-${uid}`} x1="2" y1="6" x2="26" y2="23" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1B4682" />
          <stop offset="100%" stopColor="#0B1E3D" />
        </linearGradient>
        <linearGradient id={`pages-${uid}`} x1="4" y1="6" x2="24" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFBEB" />
          <stop offset="100%" stopColor="#F3EAD8" />
        </linearGradient>
      </defs>
      {/* Hardcover base */}
      <path d="M2.5 8C2.5 6.9 3.4 6 4.5 6H12.5C13.3 6 14 6.6 14 7.4C14 6.6 14.7 6 15.5 6H23.5C24.6 6 25.5 6.9 25.5 8V21.5C25.5 22.6 24.6 23.5 23.5 23.5H15.5C14.7 23.5 14 23 14 22.3C14 23 13.3 23.5 12.5 23.5H4.5C3.4 23.5 2.5 22.6 2.5 21.5V8Z" fill={`url(#cover-${uid})`} />
      {/* Cream paper pages */}
      <path d="M4.2 7.5C4.2 6.95 4.65 6.5 5.2 6.5H12.2C13.1 6.5 13.8 7.15 14 8C14.2 7.15 14.9 6.5 15.8 6.5H22.8C23.35 6.5 23.8 6.95 23.8 7.5V20.5C23.8 21.05 23.35 21.5 22.8 21.5H15.8C14.9 21.5 14.2 21.9 14 22.5C13.8 21.9 13.1 21.5 12.2 21.5H5.2C4.65 21.5 4.2 21.05 4.2 20.5V7.5Z" fill={`url(#pages-${uid})`} />
      {/* Center spine shadow */}
      <path d="M14 8V22.5" stroke="#CBD5E1" strokeWidth="1.2" />
      {/* Ink lines on pages */}
      <path d="M6.4 10H11.5M6.4 13H11.5M6.4 16H10.2" stroke="#94A3B8" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M16.5 10H21.6M16.5 13H21.6M16.5 16H20" stroke="#94A3B8" strokeWidth="1.2" strokeLinecap="round" />
      {/* Satin bookmark ribbon */}
      <path d="M17.2 6.5H20V14.5L18.6 13.2L17.2 14.5V6.5Z" fill="#E11D48" />
    </svg>
  );
};

/** Comunidades - grupo de pessoas com profundidade */
export const RealCommunitiesIcon: React.FC<RealisticIconProps> = ({ size = 24, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`lead-${uid}`} x1="10" y1="6" x2="18" y2="23" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1D4B8F" />
          <stop offset="100%" stopColor="#0C2244" />
        </linearGradient>
        <linearGradient id={`peer-${uid}`} x1="4" y1="9" x2="24" y2="23" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE17D" />
          <stop offset="100%" stopColor="#D6940E" />
        </linearGradient>
      </defs>
      {/* Left member */}
      <circle cx="7.5" cy="11.5" r="2.7" fill={`url(#peer-${uid})`} />
      <path d="M3.2 21.5C3.2 18.6 5.1 16.5 7.5 16.5C9.2 16.5 10.6 17.5 11.3 19.2V22.5H3.8C3.4 22.5 3.2 22.1 3.2 21.5Z" fill={`url(#peer-${uid})`} />
      {/* Right member */}
      <circle cx="20.5" cy="11.5" r="2.7" fill={`url(#peer-${uid})`} />
      <path d="M24.8 21.5C24.8 18.6 22.9 16.5 20.5 16.5C18.8 16.5 17.4 17.5 16.7 19.2V22.5H24.2C24.6 22.5 24.8 22.1 24.8 21.5Z" fill={`url(#peer-${uid})`} />
      {/* Center foreground member */}
      <circle cx="14" cy="9.5" r="3.4" fill={`url(#lead-${uid})`} stroke="#FFFFFF" strokeWidth="0.9" />
      <path d="M7.8 23C7.8 18.9 10.5 16 14 16C17.5 16 20.2 18.9 20.2 23C20.2 23.6 19.7 24 19.1 24H8.9C8.3 24 7.8 23.6 7.8 23Z" fill={`url(#lead-${uid})`} stroke="#FFFFFF" strokeWidth="0.9" />
    </svg>
  );
};

/** Projetos - pasta / quadro kanban realista */
export const RealProjectsIcon: React.FC<RealisticIconProps> = ({ size = 24, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`folder-${uid}`} x1="3" y1="6" x2="24" y2="23" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE17D" />
          <stop offset="100%" stopColor="#D6940E" />
        </linearGradient>
      </defs>
      {/* Folder back tab */}
      <path d="M3.5 7.5C3.5 6.4 4.4 5.5 5.5 5.5H10.5L12.5 7.8H22.5C23.6 7.8 24.5 8.7 24.5 9.8V21.5C24.5 22.6 23.6 23.5 22.5 23.5H5.5C4.4 23.5 3.5 22.6 3.5 21.5V7.5Z" fill="#0F2A54" />
      {/* Blueprint cards peeking out */}
      <rect x="6.5" y="7.2" width="14" height="5" rx="1" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="0.6" />
      <rect x="8.2" y="8.8" width="6.5" height="1.2" rx="0.6" fill="#3B82F6" />
      {/* Front folder flap */}
      <rect x="3.5" y="10.2" width="21" height="13.3" rx="2.5" fill={`url(#folder-${uid})`} />
      {/* Top specular ridge */}
      <path d="M5 11.4H23" stroke="#FFFBEB" strokeWidth="0.9" strokeLinecap="round" opacity="0.7" />
      {/* Kanban bars emblem */}
      <rect x="8.5" y="14.2" width="3" height="6" rx="0.9" fill="#102D57" />
      <rect x="12.7" y="14.2" width="3" height="4.2" rx="0.9" fill="#102D57" opacity="0.82" />
      <rect x="16.9" y="14.2" width="3" height="5.1" rx="0.9" fill="#102D57" opacity="0.65" />
    </svg>
  );
};

/** Calendário de Eventos realista */
export const RealEventsIcon: React.FC<RealisticIconProps> = ({ size = 24, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`top-${uid}`} x1="4" y1="5" x2="24" y2="11" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F43F5E" />
          <stop offset="100%" stopColor="#BE123C" />
        </linearGradient>
      </defs>
      <rect x="4" y="6" width="20" height="18.5" rx="3" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="0.8" />
      <path d="M4 9C4 7.34 5.34 6 7 6H21C22.66 6 24 7.34 24 9V11.2H4V9Z" fill={`url(#top-${uid})`} />
      {/* Metal spiral rings */}
      <rect x="8.5" y="3.5" width="2.2" height="4.5" rx="1.1" fill="#102D57" />
      <rect x="17.3" y="3.5" width="2.2" height="4.5" rx="1.1" fill="#102D57" />
      {/* Date cells */}
      <rect x="7" y="13.8" width="3.5" height="3.2" rx="0.8" fill="#E2E8F0" />
      <rect x="12.2" y="13.8" width="3.5" height="3.2" rx="0.8" fill="#F5BD35" />
      <rect x="17.5" y="13.8" width="3.5" height="3.2" rx="0.8" fill="#E2E8F0" />
      <rect x="7" y="18.6" width="3.5" height="3.2" rx="0.8" fill="#E2E8F0" />
      <rect x="12.2" y="18.6" width="3.5" height="3.2" rx="0.8" fill="#102D57" opacity="0.2" />
      <rect x="17.5" y="18.6" width="3.5" height="3.2" rx="0.8" fill="#E2E8F0" />
    </svg>
  );
};

/** Troféu dourado realista com pedestal para Desafios */
export const RealChallengesIcon: React.FC<RealisticIconProps> = ({ size = 24, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`gold-${uid}`} x1="7" y1="4" x2="21" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF0A8" />
          <stop offset="45%" stopColor="#F5BD35" />
          <stop offset="100%" stopColor="#B87607" />
        </linearGradient>
      </defs>
      {/* Handles */}
      <path d="M8 6.5H5.5C4.4 6.5 3.5 7.4 3.5 8.5V10.2C3.5 12.1 5.1 13.7 7 13.7H8.5" stroke="#D6940E" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M20 6.5H22.5C23.6 6.5 24.5 7.4 24.5 8.5V10.2C24.5 12.1 22.9 13.7 21 13.7H19.5" stroke="#D6940E" strokeWidth="1.9" strokeLinecap="round" />
      {/* Chalice cup */}
      <path d="M7.5 5.2C7.5 4.54 8.04 4 8.7 4H19.3C19.96 4 20.5 4.54 20.5 5.2V11.2C20.5 14.8 17.6 17.7 14 17.7C10.4 17.7 7.5 14.8 7.5 11.2V5.2Z" fill={`url(#gold-${uid})`} />
      {/* Cup specular highlight */}
      <path d="M10.2 6.5V11.2C10.2 12.6 10.9 13.9 12 14.7" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" opacity="0.65" />
      {/* Stem */}
      <rect x="12.4" y="17.5" width="3.2" height="3.8" fill="#D6940E" />
      {/* Plinth */}
      <rect x="8.5" y="21" width="11" height="3.5" rx="1.2" fill="#102D57" />
      <rect x="9.5" y="21.5" width="9" height="0.8" rx="0.4" fill="#F5BD35" opacity="0.8" />
    </svg>
  );
};

/** Cartão metálico realista para Planos */
export const RealPlansIcon: React.FC<RealisticIconProps> = ({ size = 24, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`card-${uid}`} x1="3" y1="6" x2="25" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1D4B8F" />
          <stop offset="100%" stopColor="#091934" />
        </linearGradient>
      </defs>
      <rect x="2.8" y="6.2" width="22.4" height="15.6" rx="3" fill={`url(#card-${uid})`} />
      {/* Magnetic stripe */}
      <rect x="2.8" y="9.5" width="22.4" height="2.8" fill="#061022" />
      {/* EMV Gold Chip */}
      <rect x="5.5" y="14.2" width="4.8" height="3.6" rx="0.8" fill="#F5BD35" />
      <path d="M7.9 14.2V17.8M5.5 16H10.3" stroke="#9A6605" strokeWidth="0.6" />
      {/* Embossed digits bar */}
      <rect x="12.2" y="15.4" width="9.8" height="1.8" rx="0.9" fill="#FFFFFF" opacity="0.7" />
    </svg>
  );
};

/** Selo oficial realista de Conta Pessoal Verificada (roseta azul metálica com relevo) */
export const RealVerificationSealIcon: React.FC<RealisticIconProps> = ({ size = 18, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`seal-${uid}`} x1="3" y1="2" x2="21" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="48%" stopColor="#1D63ED" />
          <stop offset="100%" stopColor="#0E3BA6" />
        </linearGradient>
      </defs>
      {/* Fluted official rosette */}
      <path
        d="M12 1.6L14.3 3.2L17.1 2.9L18.3 5.4L20.9 6.6L20.6 9.4L22.2 11.7L20.6 14L20.9 16.8L18.3 18L17.1 20.5L14.3 20.2L12 21.8L9.7 20.2L6.9 20.5L5.7 18L3.1 16.8L3.4 14L1.8 11.7L3.4 9.4L3.1 6.6L5.7 5.4L6.9 2.9L9.7 3.2L12 1.6Z"
        fill={`url(#seal-${uid})`}
        stroke="#0A2B7A"
        strokeWidth="0.6"
      />
      {/* Top inner specular rim */}
      <circle cx="12" cy="11.7" r="7.4" stroke="#BAE6FD" strokeOpacity="0.45" strokeWidth="0.7" />
      {/* Embossed checkmark */}
      <path
        d="M8.3 11.8L10.8 14.3L16 9.1"
        stroke="#FFFFFF"
        strokeWidth="2.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/** Escudo heráldico realista de Organização Institucional Verificada */
export const RealOrgShieldCrestIcon: React.FC<RealisticIconProps> = ({ size = 18, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`crest-${uid}`} x1="4" y1="2" x2="20" y2="22" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE588" />
          <stop offset="50%" stopColor="#F5BD35" />
          <stop offset="100%" stopColor="#A66B04" />
        </linearGradient>
      </defs>
      <path
        d="M12 2L19.5 5.1V11.3C19.5 16.2 16.3 20.4 12 22C7.7 20.4 4.5 16.2 4.5 11.3V5.1L12 2Z"
        fill={`url(#crest-${uid})`}
        stroke="#784B02"
        strokeWidth="0.7"
      />
      {/* Inner navy heraldic field */}
      <path
        d="M12 4.1L17.4 6.4V11.2C17.4 15 15 18.2 12 19.6C9 18.2 6.6 15 6.6 11.2V6.4L12 4.1Z"
        fill="#102D57"
      />
      {/* Gold embossed check */}
      <path
        d="M9.1 11.8L11.1 13.8L15.1 9.6"
        stroke="#FFE07D"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/** Lupa de cristal realista */
export const RealSearchIcon: React.FC<RealisticIconProps> = ({ size = 22, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <radialGradient id={`lens-${uid}`} cx="38%" cy="35%" r="60%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="65%" stopColor="#E0F2FE" />
          <stop offset="100%" stopColor="#BAE6FD" />
        </radialGradient>
      </defs>
      {/* Brushed handle */}
      <path d="M15.8 15.8L20.8 20.8" stroke="#102D57" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M16.4 16.4L20.3 20.3" stroke="#F5BD35" strokeWidth="1.2" strokeLinecap="round" />
      {/* Rim & glass */}
      <circle cx="10.5" cy="10.5" r="7" fill={`url(#lens-${uid})`} stroke="#102D57" strokeWidth="2.1" />
      {/* Specular arc */}
      <path d="M7.3 8.2C8.1 7 9.4 6.4 10.8 6.4" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
};

/** Balão de Mensagens 3D realista */
export const RealMessagesIcon: React.FC<RealisticIconProps> = ({ size = 22, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`msg-${uid}`} x1="3" y1="3" x2="21" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#102D57" />
        </linearGradient>
      </defs>
      <path
        d="M4.5 5.2C4.5 4 5.5 3 6.7 3H19.3C20.5 3 21.5 4 21.5 5.2V14.3C21.5 15.5 20.5 16.5 19.3 16.5H10L5.3 20.6C4.9 20.95 4.5 20.7 4.5 20.2V5.2Z"
        fill={`url(#msg-${uid})`}
      />
      <rect x="8" y="7.5" width="9.5" height="1.8" rx="0.9" fill="#FFFFFF" />
      <rect x="8" y="11" width="6.2" height="1.8" rx="0.9" fill="#F5BD35" />
    </svg>
  );
};

/** Sino dourado realista de Notificações */
export const RealNotificationsIcon: React.FC<RealisticIconProps> = ({ size = 22, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`bell-${uid}`} x1="5" y1="3" x2="19" y2="19" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE17D" />
          <stop offset="55%" stopColor="#F5BD35" />
          <stop offset="100%" stopColor="#B87607" />
        </linearGradient>
      </defs>
      {/* Clapper */}
      <circle cx="12" cy="19.5" r="2.2" fill="#102D57" />
      {/* Top ring */}
      <circle cx="12" cy="3.6" r="1.4" fill="#B87607" />
      {/* Bell body */}
      <path
        d="M12 4.5C8.5 4.5 6.2 7.1 6.2 10.6V14.2L4.4 16.8C4.1 17.25 4.42 17.85 4.97 17.85H19.03C19.58 17.85 19.9 17.25 19.6 16.8L17.8 14.2V10.6C17.8 7.1 15.5 4.5 12 4.5Z"
        fill={`url(#bell-${uid})`}
        stroke="#9A6605"
        strokeWidth="0.6"
      />
      {/* Specular gleam */}
      <path d="M8.8 8.3C9.3 7.2 10.2 6.5 11.4 6.3" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" opacity="0.8" />
    </svg>
  );
};

/** Gráfico de Barras Dimensional para Dashboard */
export const RealDashboardIcon: React.FC<RealisticIconProps> = ({ size = 22, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`bar1-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#102D57" />
        </linearGradient>
        <linearGradient id={`bar2-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFE17D" />
          <stop offset="100%" stopColor="#D99B16" />
        </linearGradient>
      </defs>
      <rect x="3" y="19.2" width="18" height="2" rx="1" fill="#102D57" />
      <rect x="4.5" y="11" width="4" height="7.5" rx="1.2" fill={`url(#bar1-${uid})`} />
      <rect x="10" y="5" width="4" height="13.5" rx="1.2" fill={`url(#bar2-${uid})`} />
      <rect x="15.5" y="8.2" width="4" height="10.3" rx="1.2" fill="#10B981" />
    </svg>
  );
};

/** Engrenagem em aço escovado realista para Configurações */
export const RealSettingsIcon: React.FC<RealisticIconProps> = ({ size = 22, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`gear-${uid}`} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#64748B" />
          <stop offset="50%" stopColor="#334155" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>
      </defs>
      <path
        d="M10.4 2.3H13.6L14.2 4.7C14.8 4.9 15.4 5.2 15.9 5.6L18.1 4.4L20.3 6.6L19.1 8.8C19.5 9.3 19.8 9.9 20 10.5L22.3 11.1V14.3L20 14.9C19.8 15.5 19.5 16.1 19.1 16.6L20.3 18.8L18.1 21L15.9 19.8C15.4 20.2 14.8 20.5 14.2 20.7L13.6 23H10.4L9.8 20.7C9.2 20.5 8.6 20.2 8.1 19.8L5.9 21L3.7 18.8L4.9 16.6C4.5 16.1 4.2 15.5 4 14.9L1.7 14.3V11.1L4 10.5C4.2 9.9 4.5 9.3 4.9 8.8L3.7 6.6L5.9 4.4L8.1 5.6C8.6 5.2 9.2 4.9 9.8 4.7L10.4 2.3Z"
        fill={`url(#gear-${uid})`}
      />
      <circle cx="12" cy="12.7" r="4.1" fill="#F1F5F9" stroke="#94A3B8" strokeWidth="0.8" />
      <circle cx="12" cy="12.7" r="2" fill="#F5BD35" />
    </svg>
  );
};

/** Grelha de Aplicações tátil */
export const RealGridAppsIcon: React.FC<RealisticIconProps> = ({ size = 24, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="3.5" y="3.5" width="7.2" height="7.2" rx="2.1" fill="#102D57" />
    <rect x="13.3" y="3.5" width="7.2" height="7.2" rx="2.1" fill="#F5BD35" />
    <rect x="3.5" y="13.3" width="7.2" height="7.2" rx="2.1" fill="#2563EB" />
    <rect x="13.3" y="13.3" width="7.2" height="7.2" rx="2.1" fill="#102D57" />
  </svg>
);

/** Retrato Medalhão realista para Perfil */
export const RealProfileIcon: React.FC<RealisticIconProps> = ({ size = 24, className = '', active = false }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`prof-${uid}`} x1="4" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={active ? '#1D4B8F' : '#33598E'} />
          <stop offset="100%" stopColor="#0C2244" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="9.5" fill="#F1F5F9" stroke={active ? '#F5BD35' : '#94A3B8'} strokeWidth="1.5" />
      <circle cx="12" cy="9.2" r="3.2" fill={`url(#prof-${uid})`} />
      <path d="M6.4 18.6C7.5 15.8 9.6 14.3 12 14.3C14.4 14.3 16.5 15.8 17.6 18.6" fill={`url(#prof-${uid})`} />
    </svg>
  );
};

/** Lâmpada incandescente realista para Ideias */
export const RealIdeaBulbIcon: React.FC<RealisticIconProps> = ({ size = 24, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <radialGradient id={`bulb-${uid}`} cx="45%" cy="38%" r="58%">
          <stop offset="0%" stopColor="#FFFBEB" />
          <stop offset="55%" stopColor="#FDE047" />
          <stop offset="100%" stopColor="#EAB308" />
        </radialGradient>
      </defs>
      <path
        d="M12 2.5C8.4 2.5 5.5 5.4 5.5 9C5.5 11.4 6.8 13.5 8.7 14.6C9.1 14.9 9.4 15.4 9.5 16H14.5C14.6 15.4 14.9 14.9 15.3 14.6C17.2 13.5 18.5 11.4 18.5 9C18.5 5.4 15.6 2.5 12 2.5Z"
        fill={`url(#bulb-${uid})`}
        stroke="#CA8A04"
        strokeWidth="0.7"
      />
      <path d="M9.8 10.5L11.1 8.5L12.9 8.5L14.2 10.5M12 8.5V15.5" stroke="#92400E" strokeWidth="1" strokeLinecap="round" />
      <rect x="9.3" y="16.4" width="5.4" height="2" rx="0.8" fill="#64748B" />
      <rect x="9.8" y="19" width="4.4" height="1.8" rx="0.8" fill="#334155" />
      <path d="M10.8 21.2H13.2" stroke="#0F172A" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
};

/** Bloco e caneta tinteiro realista para Publicar Post */
export const RealPostWriteIcon: React.FC<RealisticIconProps> = ({ size = 24, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="3.5" y="4.5" width="14" height="16.5" rx="2.5" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1" />
    <rect x="6.2" y="8" width="7" height="1.6" rx="0.8" fill="#102D57" />
    <rect x="6.2" y="11.4" width="8.5" height="1.4" rx="0.7" fill="#CBD5E1" />
    <rect x="6.2" y="14.6" width="5.5" height="1.4" rx="0.7" fill="#CBD5E1" />
    {/* Gold & navy pen */}
    <path d="M18.6 4.2L20.8 6.4L13.4 13.8L10.6 14.4L11.2 11.6L18.6 4.2Z" fill="#102D57" />
    <path d="M17.2 5.6L19.4 7.8" stroke="#F5BD35" strokeWidth="1.8" />
    <path d="M10.6 14.4L12.1 12.9L11.5 12.3L10.6 14.4Z" fill="#F5BD35" />
  </svg>
);

/** Megafone realista para Destaques e Anúncios */
export const RealMegaphoneIcon: React.FC<RealisticIconProps> = ({ size = 20, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`horn-${uid}`} x1="4" y1="5" x2="20" y2="16" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE17D" />
          <stop offset="100%" stopColor="#D6940E" />
        </linearGradient>
      </defs>
      <path d="M7 13.5L9.5 19.5C9.8 20.2 10.6 20.5 11.3 20.2L12.5 19.6L10.3 13.5H7Z" fill="#102D57" />
      <path d="M18.5 4.2L9.5 8.2H5.2C4.1 8.2 3.2 9.1 3.2 10.2V12.8C3.2 13.9 4.1 14.8 5.2 14.8H9.5L18.5 18.8C19.5 19.2 20.5 18.5 20.5 17.4V5.6C20.5 4.5 19.5 3.8 18.5 4.2Z" fill={`url(#horn-${uid})`} />
      <rect x="4" y="8.6" width="4.5" height="5.8" rx="1.2" fill="#E11D48" />
    </svg>
  );
};

/** Coração rubi 3D realista para Vai Dar Namoro & Gostos */
export const RealHeartEmblemIcon: React.FC<RealisticIconProps> = ({ size = 22, className = '', active = true }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`hrt-${uid}`} x1="4" y1="4" x2="20" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FB7185" />
          <stop offset="48%" stopColor="#E11D48" />
          <stop offset="100%" stopColor="#9F1239" />
        </linearGradient>
      </defs>
      <path
        d="M12 20.6C12 20.6 3.2 15.1 3.2 8.9C3.2 5.9 5.5 3.6 8.4 3.6C10.1 3.6 11.4 4.4 12 5.6C12.6 4.4 13.9 3.6 15.6 3.6C18.5 3.6 20.8 5.9 20.8 8.9C20.8 15.1 12 20.6 12 20.6Z"
        fill={active ? `url(#hrt-${uid})` : 'rgba(148, 163, 184, 0.16)'}
        stroke={active ? '#9F1239' : 'currentColor'}
        strokeWidth={active ? '0.6' : '1.7'}
      />
      {active && (
        <path d="M6.4 7.6C6.9 6.5 7.9 5.9 9 5.9" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" opacity="0.75" />
      )}
    </svg>
  );
};

/** Pasta Executiva realista em couro e latão para Cunene Vagas */
export const RealBriefcaseIcon: React.FC<RealisticIconProps> = ({ size = 22, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`case-${uid}`} x1="3" y1="7" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F5BD35" />
          <stop offset="100%" stopColor="#B87607" />
        </linearGradient>
      </defs>
      <path d="M8.5 7V5.4C8.5 4.4 9.3 3.6 10.3 3.6H13.7C14.7 3.6 15.5 4.4 15.5 5.4V7" stroke="#FFE07D" strokeWidth="1.8" />
      <rect x="3" y="7" width="18" height="13.5" rx="2.6" fill={`url(#case-${uid})`} stroke="#784B02" strokeWidth="0.6" />
      <path d="M3 11.8H21" stroke="#784B02" strokeWidth="1.1" />
      <rect x="10.2" y="10.4" width="3.6" height="2.8" rx="0.7" fill="#102D57" />
    </svg>
  );
};

/** Marcador / Favorito realista em cetim dourado */
export const RealBookmarkIcon: React.FC<RealisticIconProps> = ({ size = 22, className = '', active = false }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`bm-${uid}`} x1="6" y1="3" x2="18" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE17D" />
          <stop offset="100%" stopColor="#D6940E" />
        </linearGradient>
      </defs>
      <path
        d="M6.2 4.5C6.2 3.67 6.87 3 7.7 3H16.3C17.13 3 17.8 3.67 17.8 4.5V20.4C17.8 20.9 17.22 21.2 16.82 20.9L12 17.3L7.18 20.9C6.78 21.2 6.2 20.9 6.2 20.4V4.5Z"
        fill={active ? `url(#bm-${uid})` : 'none'}
        stroke={active ? '#B87607' : 'currentColor'}
        strokeWidth="1.9"
      />
    </svg>
  );
};

/** Balão de comentário realista */
export const RealCommentIcon: React.FC<RealisticIconProps> = ({ size = 21, className = '', active = false }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`cm-${uid}`} x1="4" y1="4" x2="20" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0ECFF" />
          <stop offset="100%" stopColor="#BFDBFE" />
        </linearGradient>
      </defs>
      <path
        d="M12 3.5C6.8 3.5 3 7.1 3 11.7C3 14.1 4.1 16.3 5.9 17.8L4.9 20.8L8.4 19.3C9.5 19.7 10.7 19.9 12 19.9C17.2 19.9 21 16.3 21 11.7C21 7.1 17.2 3.5 12 3.5Z"
        fill={active ? `url(#cm-${uid})` : 'rgba(16, 45, 87, 0.06)'}
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <circle cx="8.6" cy="11.7" r="1.05" fill="currentColor" />
      <circle cx="12" cy="11.7" r="1.05" fill="currentColor" />
      <circle cx="15.4" cy="11.7" r="1.05" fill="currentColor" />
    </svg>
  );
};

/** Avião de papel dimensional realista para Partilhar */
export const RealShareIcon: React.FC<RealisticIconProps> = ({ size = 21, className = '' }) => {
  const uid = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`sh-${uid}`} x1="3" y1="4" x2="21" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#102D57" />
        </linearGradient>
      </defs>
      <path d="M21 3.5L3 10.6L9.7 13.7L18.4 6.6L12.1 15L14.8 21L21 3.5Z" fill={`url(#sh-${uid})`} />
      <path d="M9.7 13.7L12.1 15L11.2 18.6L9.7 13.7Z" fill="#F5BD35" />
    </svg>
  );
};

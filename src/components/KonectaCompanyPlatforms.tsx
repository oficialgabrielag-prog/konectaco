import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { RealHeartEmblemIcon, RealBriefcaseIcon } from './RealisticIcons';

interface KonectaCompanyPlatformsProps {
  variant?: 'card' | 'drawer' | 'footer' | 'login';
}

const KONECTA_PLATFORMS = [
  {
    id: 'vdn',
    name: 'Vai Dar Namoro',
    subtitle: 'Conexões e relacionamentos',
    url: 'https://freevdn.netlify.app',
    iconBg: 'bg-rose-50 border border-rose-200',
    image: '/assets/aistudio/IMG_20261201_110853_0f4bd1a7.jpg',
    renderIcon: (size: number) => <RealHeartEmblemIcon size={size} active />,
  },
  {
    id: 'cunene-vagas',
    name: 'CuneneVagas',
    subtitle: 'Empregos, lojas e oportunidades',
    url: 'https://www.cunenevagas.online',
    iconBg: 'bg-[#123B83] border border-[#1877F2]/30',
    image: '/assets/aistudio/IMG_20261201_111222_0ff6b7fe.jpg',
    renderIcon: (size: number) => <RealBriefcaseIcon size={size} />,
  },
];

const PlatformIcon: React.FC<{ platform: any; size: number }> = ({ platform, size }) => {
  const [failed, setFailed] = React.useState(false);
  if (platform.image && !failed) {
    return (
      <img
        src={platform.image}
        alt={platform.name}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover object-center rounded-md"
      />
    );
  }
  return platform.renderIcon(size);
};

const renderPlatformIcon = (platform: any, size: number) => (
  <PlatformIcon platform={platform} size={size} />
);

export const KonectaCompanyPlatforms: React.FC<KonectaCompanyPlatformsProps> = ({
  variant = 'card',
}) => {
  if (variant === 'login') {
    return (
      <section className="company-apps">
        <h3>Também da empresa KONNECTA</h3>

        <div className="company-apps-list">
          {KONECTA_PLATFORMS.map((platform) => (
            <a
              key={platform.id}
              href={platform.url}
              target="_blank"
              rel="noopener noreferrer"
              className="company-app"
            >
              <span
                className={`w-[54px] h-[54px] rounded-[13px] flex items-center justify-center shrink-0 overflow-hidden ${platform.iconBg}`}
              >
                {renderPlatformIcon(platform, 26)}
              </span>

              <div className="company-app-info">
                <strong>{platform.name}</strong>
                <span>{platform.subtitle}</span>
              </div>

              <span className="app-arrow">↗</span>
            </a>
          ))}
        </div>
      </section>
    );
  }

  if (variant === 'footer') {
    return (
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-4">
        <span className="font-bold uppercase text-[10px] tracking-wider text-[#65676B] whitespace-nowrap shrink-0">
          Também da KONECTA:
        </span>
        <nav className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {KONECTA_PLATFORMS.map((platform) => (
            <a
              key={platform.id}
              href={platform.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-2 py-1 text-[#1C1E21] hover:text-[#1877F2] transition-colors shrink-0"
            >
              <span
                className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 overflow-hidden transition-transform group-hover:scale-105 ${platform.iconBg}`}
              >
                {renderPlatformIcon(platform, 13)}
              </span>
              <span className="text-xs font-bold whitespace-nowrap">
                {platform.name}
              </span>
              <ArrowUpRight size={13} className="text-[#65676B] group-hover:text-[#1877F2] shrink-0 transition-colors" />
            </a>
          ))}
        </nav>
      </div>
    );
  }

  if (variant === 'drawer') {
    return (
      <div className="mt-4 pt-3.5 border-t border-[#E4E6EB] space-y-2.5">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#65676B] px-1">
          Também da empresa KONECTA
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {KONECTA_PLATFORMS.map((platform) => (
            <a
              key={platform.id}
              href={platform.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 p-2.5 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] border border-[#E4E6EB] transition-colors"
            >
              <span
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 overflow-hidden ${platform.iconBg}`}
              >
                {renderPlatformIcon(platform, 18)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-bold text-[#1C1E21] truncate">
                  {platform.name}
                </span>
                <span className="block text-[11px] text-[#65676B] truncate">
                  {platform.subtitle}
                </span>
              </span>
              <ArrowUpRight size={15} className="text-[#65676B] shrink-0" />
            </a>
          ))}
        </div>
      </div>
    );
  }

  return (
    <section className="bg-white rounded-xl border border-[#E4E6EB] p-4 space-y-3 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
      <div className="space-y-0.5">
        <span className="text-[10px] font-bold uppercase tracking-wider text-[#1877F2] block">
          Ecossistema KONECTA
        </span>
        <h3 className="text-sm font-bold text-[#1C1E21]">
          Outras Plataformas
        </h3>
      </div>

      <div className="space-y-2">
        {KONECTA_PLATFORMS.map((platform) => (
          <a
            key={platform.id}
            href={platform.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-center gap-3 p-2.5 rounded-xl bg-[#F0F2F5]/70 hover:bg-[#F0F2F5] border border-[#E4E6EB] transition-colors"
          >
            <span
              className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 overflow-hidden transition-transform group-hover:scale-105 ${platform.iconBg}`}
            >
              {renderPlatformIcon(platform, 18)}
            </span>
            <div className="min-w-0 flex-1">
              <h4 className="text-xs font-bold text-[#1C1E21] group-hover:text-[#1877F2] transition-colors truncate">
                {platform.name}
              </h4>
              <p className="text-[11px] text-[#65676B] truncate">
                {platform.subtitle}
              </p>
            </div>
            <ArrowUpRight
              size={15}
              className="text-[#65676B] group-hover:text-[#1877F2] shrink-0 transition-colors"
            />
          </a>
        ))}
      </div>
    </section>
  );
};

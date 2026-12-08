import React, { useMemo } from 'react';
import { ExternalLink, Globe, Link2 } from 'lucide-react';
import {
  DetectedLink,
  extractDetectedLinks,
  tokenizeTextWithLinks,
} from '../lib/linkDetector';

interface LinkifiedTextProps {
  text?: string | null;
  className?: string;
  linkClassName?: string;
}

function navigateInternalPath(path: string) {
  if (typeof window === 'undefined') return;
  window.history.pushState({}, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

export const LinkifiedText: React.FC<LinkifiedTextProps> = ({
  text,
  linkClassName = 'text-[#1877F2] hover:underline font-medium break-all',
}) => {
  const tokens = useMemo(() => tokenizeTextWithLinks(text || ''), [text]);

  if (!text) return null;

  return (
    <>
      {tokens.map((token, idx) => {
        if (token.type === 'text') {
          return <React.Fragment key={idx}>{token.value}</React.Fragment>;
        }

        if (token.isInternal && token.internalPath) {
          return (
            <a
              key={idx}
              href={token.internalPath}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                navigateInternalPath(token.internalPath!);
              }}
              className={linkClassName}
            >
              {token.value}
            </a>
          );
        }

        return (
          <a
            key={idx}
            href={token.href}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => {
              e.stopPropagation();
            }}
            className={linkClassName}
          >
            {token.value}
          </a>
        );
      })}
    </>
  );
};

interface DetectedLinkCardsProps {
  text?: string | null;
  maxCards?: number;
  compact?: boolean;
  composerPreview?: boolean;
  className?: string;
}

export const DetectedLinkCards: React.FC<DetectedLinkCardsProps> = ({
  text,
  maxCards = 1,
  compact = false,
  composerPreview = false,
  className = '',
}) => {
  const links = useMemo(
    () => extractDetectedLinks(text || '').slice(0, maxCards),
    [text, maxCards]
  );

  if (links.length === 0) return null;

  const renderCard = (link: DetectedLink) => {
    const label = link.isInternal
      ? link.internalLabel || 'Abrir na KONECTA'
      : 'Abrir ligação';
    const cleanPath = link.path && link.path !== '/' ? link.path : '';
    const subtitle = cleanPath
      ? `${link.host}${cleanPath.length > 48 ? `${cleanPath.slice(0, 45)}...` : cleanPath}`
      : link.host;

    const cardContent = (
      <div
        className={`flex items-center justify-between gap-2.5 rounded-xl border transition-colors ${
          composerPreview
            ? 'bg-[#F0F7FF] border-[#CFE3FF] px-3 py-2'
            : compact
              ? 'bg-[#F7F8FA] hover:bg-[#EEF3FA] border-[#E4E6EB] px-2.5 py-2'
              : 'bg-[#F7F8FA] hover:bg-[#EEF3FA] border-[#E4E6EB] px-3 py-2.5'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`rounded-lg flex items-center justify-center shrink-0 ${
              compact ? 'w-7 h-7' : 'w-8 h-8'
            } ${
              link.isInternal
                ? 'bg-[#1877F2]/10 text-[#1877F2]'
                : 'bg-white border border-[#E4E6EB] text-[#173F7D]'
            }`}
          >
            {composerPreview ? (
              <Link2 size={compact ? 14 : 15} />
            ) : (
              <Globe size={compact ? 14 : 15} />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#1C1E21] truncate">
              {composerPreview ? `Ligação detetada · ${link.host}` : link.host}
            </p>
            <p className="text-[11px] text-[#65676B] truncate">{subtitle}</p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1877F2] shrink-0">
          {!compact && <span>{composerPreview ? 'Válida' : label}</span>}
          <ExternalLink size={12} />
        </span>
      </div>
    );

    if (composerPreview) {
      return (
        <div key={link.href} onClick={(e) => e.stopPropagation()}>
          {cardContent}
        </div>
      );
    }

    if (link.isInternal && link.internalPath) {
      return (
        <a
          key={link.href}
          href={link.internalPath}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            navigateInternalPath(link.internalPath!);
          }}
          className="block"
        >
          {cardContent}
        </a>
      );
    }

    return (
      <a
        key={link.href}
        href={link.href}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className="block"
      >
        {cardContent}
      </a>
    );
  };

  return (
    <div className={`space-y-1.5 ${className}`} onClick={(e) => e.stopPropagation()}>
      {links.map(renderCard)}
    </div>
  );
};

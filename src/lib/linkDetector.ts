export interface DetectedLink {
  raw: string;
  href: string;
  displayText: string;
  host: string;
  path: string;
  isInternal: boolean;
  internalPath: string | null;
  internalLabel: string | null;
}

export type TextToken =
  | { type: 'text'; value: string }
  | ({ type: 'link'; value: string } & DetectedLink);

const NON_LINK_FILE_EXTENSIONS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico', 'avif',
  'mp4', 'mov', 'webm', 'mkv', 'm4v', '3gp', 'avi',
  'mp3', 'm4a', 'aac', 'wav', 'ogg', 'flac',
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv',
  'zip', 'rar', '7z', 'tar', 'gz', 'apk',
  'json', 'js', 'ts', 'tsx', 'jsx', 'css', 'html', 'xml'
]);

const INTERNAL_ROUTE_LABELS: Record<string, string> = {
  p: 'Abrir publicação',
  r: 'Ver Reel',
  i: 'Ver ideia',
  c: 'Abrir comunidade',
  u: 'Ver perfil',
  l: 'Abrir na Biblioteca',
  s: 'Ver Story',
  v: 'Ver vídeo',
  organizations: 'Ver organização',
};

const CANDIDATE_URL_REGEX =
  /(?:https?:\/\/|www\.)[^\s<>"{}|\\^[\]`]+|(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,14}(?::\d{1,5})?(?:\/[^\s<>"{}|\\^[\]`]*)?/gi;

function trimTrailingPunctuation(raw: string): { clean: string; trailing: string } {
  let clean = raw;
  let trailing = '';

  while (clean.length > 0) {
    const lastChar = clean[clean.length - 1];
    if ('.,;:!?\'\"'.includes(lastChar)) {
      trailing = lastChar + trailing;
      clean = clean.slice(0, -1);
      continue;
    }
    if (lastChar === ')') {
      const openCount = (clean.match(/\(/g) || []).length;
      const closeCount = (clean.match(/\)/g) || []).length;
      if (closeCount > openCount) {
        trailing = lastChar + trailing;
        clean = clean.slice(0, -1);
        continue;
      }
    }
    if (lastChar === ']' || lastChar === '}') {
      trailing = lastChar + trailing;
      clean = clean.slice(0, -1);
      continue;
    }
    break;
  }

  return { clean, trailing };
}

function isLikelyFileNameWithoutScheme(candidate: string): boolean {
  if (/^(?:https?:\/\/|www\.)/i.test(candidate)) return false;
  if (candidate.includes('/') || candidate.includes('?') || candidate.includes('#') || candidate.includes(':')) {
    return false;
  }
  const parts = candidate.toLowerCase().split('.');
  if (parts.length !== 2) return false;
  return NON_LINK_FILE_EXTENSIONS.has(parts[1]);
}

function isInternalHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === 'konectaangola.online' || host === 'www.konectaangola.online') {
    return true;
  }
  if (typeof window !== 'undefined' && window.location?.hostname) {
    return host === window.location.hostname.toLowerCase();
  }
  return false;
}

export function buildDetectedLink(raw: string): DetectedLink | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const hasScheme = /^https?:\/\//i.test(trimmed);
  const normalized = hasScheme ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return null;
    }

    const host = parsed.hostname.replace(/^www\./i, '');
    const pathPart = `${parsed.pathname === '/' ? '' : parsed.pathname}${parsed.search}${parsed.hash}`;
    const displayText = trimmed.length > 64 ? `${host}${pathPart}`.slice(0, 61) + '...' : trimmed;

    let isInternal = false;
    let internalPath: string | null = null;
    let internalLabel: string | null = null;

    if (isInternalHost(parsed.hostname)) {
      const match = parsed.pathname.match(/^\/(p|r|i|c|u|l|s|v|organizations)\/([^/?#]+)/i);
      if (match) {
        isInternal = true;
        internalPath = `${parsed.pathname}${parsed.search}${parsed.hash}`;
        internalLabel = INTERNAL_ROUTE_LABELS[match[1].toLowerCase()] || 'Abrir na KONECTA';
      }
    }

    return {
      raw: trimmed,
      href: parsed.toString(),
      displayText,
      host,
      path: pathPart,
      isInternal,
      internalPath,
      internalLabel,
    };
  } catch {
    return null;
  }
}

export function tokenizeTextWithLinks(text: string): TextToken[] {
  if (!text) return [];

  const tokens: TextToken[] = [];
  let lastIndex = 0;
  CANDIDATE_URL_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = CANDIDATE_URL_REGEX.exec(text)) !== null) {
    const rawMatch = match[0];
    const startIdx = match.index;

    // Do not treat email domains or mid-identifier fragments as standalone links
    const prevChar = startIdx > 0 ? text[startIdx - 1] : '';
    if (prevChar && /[@\w./\\]/.test(prevChar)) {
      continue;
    }

    const { clean, trailing } = trimTrailingPunctuation(rawMatch);
    if (!clean || isLikelyFileNameWithoutScheme(clean)) {
      continue;
    }

    const link = buildDetectedLink(clean);
    if (!link) {
      continue;
    }

    if (startIdx > lastIndex) {
      tokens.push({ type: 'text', value: text.slice(lastIndex, startIdx) });
    }

    tokens.push({
      type: 'link',
      value: clean,
      ...link,
    });

    lastIndex = startIdx + rawMatch.length - trailing.length;
    if (trailing.length > 0) {
      // Let remaining text (including trailing punctuation) be emitted naturally
      CANDIDATE_URL_REGEX.lastIndex = lastIndex;
    }
  }

  if (lastIndex < text.length) {
    tokens.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return tokens;
}

export function extractDetectedLinks(text: string): DetectedLink[] {
  if (!text) return [];
  const tokens = tokenizeTextWithLinks(text);
  const seen = new Set<string>();
  const links: DetectedLink[] = [];

  for (const token of tokens) {
    if (token.type !== 'link') continue;
    if (seen.has(token.href)) continue;
    seen.add(token.href);
    links.push({
      raw: token.raw,
      href: token.href,
      displayText: token.displayText,
      host: token.host,
      path: token.path,
      isInternal: token.isInternal,
      internalPath: token.internalPath,
      internalLabel: token.internalLabel,
    });
  }

  return links;
}

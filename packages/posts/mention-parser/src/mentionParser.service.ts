export interface ParsedSocialEntities {
  mentions: string[];
  hashtags: string[];
}

export function extractSocialEntities(text: string): ParsedSocialEntities {
  if (typeof text !== 'string' || !text.trim()) {
    return { mentions: [], hashtags: [] };
  }

  const mentionsSet = new Set<string>();
  const hashtagsSet = new Set<string>();

  const mentionMatches = text.match(/(?:^|\s)@([a-zA-Z0-9_]{2,32})/g) || [];
  for (const m of mentionMatches) {
    const clean = m.trim().slice(1).toLowerCase();
    if (clean) mentionsSet.add(clean);
    if (mentionsSet.size >= 20) break;
  }

  const hashtagMatches = text.match(/(?:^|\s)#([\p{L}0-9_]{2,40})/gu) || [];
  for (const h of hashtagMatches) {
    const clean = h.trim().slice(1).toLowerCase();
    if (clean) hashtagsSet.add(clean);
    if (hashtagsSet.size >= 20) break;
  }

  return {
    mentions: Array.from(mentionsSet),
    hashtags: Array.from(hashtagsSet)
  };
}

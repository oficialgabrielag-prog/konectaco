export type EngagementWindowDays = 7 | 14 | 30;

export interface DailyEngagementPoint {
  dateKey: string;
  label: string;
  fullDateLabel: string;
  ideas: number;
  votes: number;
  comments: number;
  posts: number;
  total: number;
}

export interface DailyEngagementSummary {
  days: EngagementWindowDays;
  startDateKey: string;
  endDateKey: string;
  series: DailyEngagementPoint[];
  totals: {
    ideas: number;
    votes: number;
    comments: number;
    posts: number;
    total: number;
  };
  peakDay: {
    dateKey: string;
    label: string;
    fullDateLabel: string;
    total: number;
  } | null;
  activeDays: number;
}

export interface EngagementTimestampRow {
  created_at?: string | null;
  status?: string | null;
}

const PT_MONTH_ABBR = [
  'jan',
  'fev',
  'mar',
  'abr',
  'mai',
  'jun',
  'jul',
  'ago',
  'set',
  'out',
  'nov',
  'dez',
] as const;

export function normalizeEngagementWindowDays(value: unknown): EngagementWindowDays {
  const num = Number(value);
  if (num === 7) return 7;
  if (num === 30) return 30;
  return 14;
}

export function toUtcDateKey(input: string | Date | null | undefined): string | null {
  if (!input) return null;
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return null;
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDayShortLabel(dateKey: string): string {
  const [, month, day] = dateKey.split('-');
  if (!month || !day) return dateKey;
  return `${day}/${month}`;
}

export function formatDayFullLabel(dateKey: string): string {
  const [year, month, day] = dateKey.split('-');
  const monthIdx = Number(month) - 1;
  const monthName = PT_MONTH_ABBR[monthIdx] || month;
  if (!year || !day) return dateKey;
  return `${Number(day)} ${monthName} ${year}`;
}

export function getWindowStartIso(days: EngagementWindowDays, now: Date = new Date()): string {
  const endUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const startUtc = endUtc - (days - 1) * 24 * 60 * 60 * 1000;
  return new Date(startUtc).toISOString();
}

export function buildDailyDateBuckets(
  days: EngagementWindowDays,
  now: Date = new Date()
): DailyEngagementPoint[] {
  const safeDays = normalizeEngagementWindowDays(days);
  const endUtcMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const buckets: DailyEngagementPoint[] = [];

  for (let offset = safeDays - 1; offset >= 0; offset--) {
    const dayDate = new Date(endUtcMs - offset * 24 * 60 * 60 * 1000);
    const dateKey = toUtcDateKey(dayDate)!;
    buckets.push({
      dateKey,
      label: formatDayShortLabel(dateKey),
      fullDateLabel: formatDayFullLabel(dateKey),
      ideas: 0,
      votes: 0,
      comments: 0,
      posts: 0,
      total: 0,
    });
  }

  return buckets;
}

export function aggregateDailyEngagement(params: {
  days: EngagementWindowDays;
  now?: Date;
  ideas?: EngagementTimestampRow[] | null;
  ideaVotes?: EngagementTimestampRow[] | null;
  ideaComments?: EngagementTimestampRow[] | null;
  postComments?: EngagementTimestampRow[] | null;
  posts?: EngagementTimestampRow[] | null;
}): DailyEngagementSummary {
  const safeDays = normalizeEngagementWindowDays(params.days);
  const series = buildDailyDateBuckets(safeDays, params.now);
  const byDateKey = new Map<string, DailyEngagementPoint>();
  for (const point of series) {
    byDateKey.set(point.dateKey, point);
  }

  const increment = (
    rows: EngagementTimestampRow[] | null | undefined,
    field: 'ideas' | 'votes' | 'comments' | 'posts',
    excludeRemoved: boolean
  ) => {
    if (!Array.isArray(rows)) return;
    for (const row of rows) {
      if (!row) continue;
      if (excludeRemoved && String(row.status || '').toLowerCase() === 'removed') {
        continue;
      }
      const key = toUtcDateKey(row.created_at);
      if (!key) continue;
      const bucket = byDateKey.get(key);
      if (!bucket) continue;
      bucket[field] += 1;
    }
  };

  increment(params.ideas, 'ideas', true);
  increment(params.ideaVotes, 'votes', false);
  increment(params.ideaComments, 'comments', true);
  increment(params.postComments, 'comments', true);
  increment(params.posts, 'posts', true);

  const totals = {
    ideas: 0,
    votes: 0,
    comments: 0,
    posts: 0,
    total: 0,
  };

  let peakDay: DailyEngagementSummary['peakDay'] = null;
  let activeDays = 0;

  for (const point of series) {
    point.total = point.ideas + point.votes + point.comments;
    totals.ideas += point.ideas;
    totals.votes += point.votes;
    totals.comments += point.comments;
    totals.posts += point.posts;
    totals.total += point.total;

    if (point.total > 0) {
      activeDays += 1;
      if (!peakDay || point.total > peakDay.total) {
        peakDay = {
          dateKey: point.dateKey,
          label: point.label,
          fullDateLabel: point.fullDateLabel,
          total: point.total,
        };
      }
    }
  }

  return {
    days: safeDays,
    startDateKey: series[0]?.dateKey || '',
    endDateKey: series[series.length - 1]?.dateKey || '',
    series,
    totals,
    peakDay,
    activeDays,
  };
}

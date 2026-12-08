import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, RefreshCw, TrendingUp } from 'lucide-react';
import { d1Client } from '../../../lib/d1Client';
import {
  DailyEngagementPoint,
  DailyEngagementSummary,
  EngagementWindowDays,
} from '../engagementMetrics';

interface AdminEngagementChartsProps {
  refreshSignal?: number;
  initialWindow?: EngagementWindowDays;
}

type ChartMode = 'area' | 'bar';
type SeriesKey = 'ideas' | 'votes' | 'comments';

const SERIES_CONFIG: Array<{
  key: SeriesKey;
  label: string;
  color: string;
  textColorClass: string;
  swatchClass: string;
}> = [
  {
    key: 'ideas',
    label: 'Ideias criadas',
    color: '#102D57',
    textColorClass: 'text-[#102D57]',
    swatchClass: 'bg-[#102D57]',
  },
  {
    key: 'votes',
    label: 'Votos',
    color: '#D97706',
    textColorClass: 'text-amber-700',
    swatchClass: 'bg-amber-500',
  },
  {
    key: 'comments',
    label: 'Comentários',
    color: '#0F766E',
    textColorClass: 'text-teal-700',
    swatchClass: 'bg-teal-600',
  },
];

const WINDOW_OPTIONS: Array<{ value: EngagementWindowDays; label: string }> = [
  { value: 7, label: '7 dias' },
  { value: 14, label: '14 dias' },
  { value: 30, label: '30 dias' },
];

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    dataKey?: string;
    name?: string;
    value?: number;
    color?: string;
    payload?: DailyEngagementPoint;
  }>;
}

const EngagementTooltip: React.FC<CustomTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="bg-white border border-gray-200 rounded-2xl shadow-lg px-4 py-3 min-w-[196px]">
      <p className="text-xs font-bold text-konecta-navy border-b border-gray-100 pb-2 mb-2">
        {point.fullDateLabel}
      </p>
      <div className="space-y-1.5">
        {payload.map((entry) => (
          <div key={String(entry.dataKey)} className="flex items-center justify-between gap-4 text-xs">
            <span className="flex items-center gap-2 text-gray-600 font-medium">
              <span
                className="w-2.5 h-2.5 rounded-xs shrink-0"
                style={{ backgroundColor: entry.color || '#102D57' }}
              />
              {entry.name}
            </span>
            <span className="font-bold text-gray-900 tabular-nums">
              {Number(entry.value || 0).toLocaleString('pt-AO')}
            </span>
          </div>
        ))}
      </div>
      <div className="border-t border-gray-100 mt-2 pt-2 flex items-center justify-between text-xs">
        <span className="text-gray-500 font-medium">Total no dia</span>
        <span className="font-extrabold text-konecta-navy tabular-nums">
          {point.total.toLocaleString('pt-AO')}
        </span>
      </div>
    </div>
  );
};

export const AdminEngagementCharts: React.FC<AdminEngagementChartsProps> = ({
  refreshSignal = 0,
  initialWindow = 14,
}) => {
  const [windowDays, setWindowDays] = useState<EngagementWindowDays>(initialWindow);
  const [chartMode, setChartMode] = useState<ChartMode>('area');
  const [visibleSeries, setVisibleSeries] = useState<Record<SeriesKey, boolean>>({
    ideas: true,
    votes: true,
    comments: true,
  });
  const [summary, setSummary] = useState<DailyEngagementSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadEngagement = useCallback(async (days: EngagementWindowDays) => {
    setLoading(true);
    setError(null);
    try {
      const res = await d1Client.admin.getDailyEngagement(days);
      if (res.error && !res.data) {
        setError(res.error);
      } else if (res.data) {
        setSummary(res.data);
      }
    } catch (err: any) {
      setError(err?.message || 'Não foi possível carregar as métricas diárias de engajamento.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEngagement(windowDays);
  }, [windowDays, refreshSignal, loadEngagement]);

  const toggleSeries = (key: SeriesKey) => {
    setVisibleSeries((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      // Prevent hiding all three series at once
      if (!next.ideas && !next.votes && !next.comments) {
        return prev;
      }
      return next;
    });
  };

  const activeSeriesList = useMemo(
    () => SERIES_CONFIG.filter((s) => visibleSeries[s.key]),
    [visibleSeries]
  );

  const chartData = summary?.series || [];
  const hasActivity = Boolean(summary && summary.totals.total > 0);

  return (
    <div className="mt-8 bg-white border border-gray-100 rounded-3xl p-5 sm:p-7 shadow-xs space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-gray-100 pb-5">
        <div>
          <h4 className="text-lg font-bold text-konecta-navy tracking-tight">
            Engajamento Diário da Comunidade
          </h4>
          <p className="text-sm text-gray-500 mt-0.5">
            Evolução diária de criação de ideias, votos e novos comentários nos últimos {windowDays} dias.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Period Selector */}
          <div
            className="inline-flex items-center bg-gray-100 p-1 rounded-2xl gap-1"
            role="group"
            aria-label="Período das métricas diárias"
          >
            {WINDOW_OPTIONS.map((option) => {
              const isActive = windowDays === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setWindowDays(option.value)}
                  aria-pressed={isActive}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    isActive
                      ? 'bg-white text-konecta-navy shadow-xs'
                      : 'text-gray-600 hover:text-gray-900'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          {/* Chart Type Switcher */}
          <div
            className="inline-flex items-center bg-gray-100 p-1 rounded-2xl gap-1"
            role="group"
            aria-label="Tipo de gráfico"
          >
            <button
              type="button"
              onClick={() => setChartMode('area')}
              aria-pressed={chartMode === 'area'}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                chartMode === 'area'
                  ? 'bg-white text-konecta-navy shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <TrendingUp size={15} aria-hidden="true" />
              <span>Tendência</span>
            </button>
            <button
              type="button"
              onClick={() => setChartMode('bar')}
              aria-pressed={chartMode === 'bar'}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                chartMode === 'bar'
                  ? 'bg-white text-konecta-navy shadow-xs'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <BarChart3 size={15} aria-hidden="true" />
              <span>Barras</span>
            </button>
          </div>
        </div>
      </div>

      {/* Period Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-gray-100 bg-gray-50/60 p-4">
          <p className="text-xs font-medium text-gray-500">Ideias criadas</p>
          <p className="text-2xl font-extrabold text-konecta-navy tabular-nums mt-1">
            {(summary?.totals.ideas ?? 0).toLocaleString('pt-AO')}
          </p>
        </div>
        <div className="rounded-2xl border border-gray-100 bg-gray-50/60 p-4">
          <p className="text-xs font-medium text-gray-500">Votos registados</p>
          <p className="text-2xl font-extrabold text-amber-700 tabular-nums mt-1">
            {(summary?.totals.votes ?? 0).toLocaleString('pt-AO')}
          </p>
        </div>
        <div className="rounded-2xl border border-gray-100 bg-gray-50/60 p-4">
          <p className="text-xs font-medium text-gray-500">Novos comentários</p>
          <p className="text-2xl font-extrabold text-teal-700 tabular-nums mt-1">
            {(summary?.totals.comments ?? 0).toLocaleString('pt-AO')}
          </p>
        </div>
        <div className="rounded-2xl border border-gray-100 bg-gray-50/60 p-4">
          <p className="text-xs font-medium text-gray-500">Dia de maior atividade</p>
          {summary?.peakDay ? (
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-extrabold text-konecta-navy tabular-nums">
                {summary.peakDay.total.toLocaleString('pt-AO')}
              </span>
              <span className="text-xs font-semibold text-gray-500">
                em {summary.peakDay.label}
              </span>
            </div>
          ) : (
            <p className="text-sm font-semibold text-gray-400 mt-2">Sem registos</p>
          )}
        </div>
      </div>

      {/* Series Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {SERIES_CONFIG.map((item) => {
            const active = visibleSeries[item.key];
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => toggleSeries(item.key)}
                aria-pressed={active}
                className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap transition-all cursor-pointer ${
                  active
                    ? 'bg-white border-gray-200 text-gray-900 shadow-2xs'
                    : 'bg-gray-50 border-gray-100 text-gray-400 hover:text-gray-600'
                }`}
              >
                <span
                  className={`w-2.5 h-2.5 rounded-xs shrink-0 transition-opacity ${
                    active ? item.swatchClass : 'bg-gray-300'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {summary && (
          <p className="text-xs text-gray-500 tabular-nums">
            {summary.activeDays} de {summary.days} dias com atividade ({summary.totals.total.toLocaleString('pt-AO')} interações)
          </p>
        )}
      </div>

      {/* Chart Area */}
      {error && !summary ? (
        <div className="h-[320px] rounded-2xl border border-red-100 bg-red-50/40 flex flex-col items-center justify-center text-center p-6 gap-3">
          <p className="text-sm font-semibold text-red-700">{error}</p>
          <button
            type="button"
            onClick={() => loadEngagement(windowDays)}
            className="min-h-[40px] px-4 rounded-xl bg-white border border-red-200 text-xs font-bold text-red-700 hover:bg-red-50 inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>Tentar novamente</span>
          </button>
        </div>
      ) : loading && !summary ? (
        <div className="h-[320px] sm:h-[360px] rounded-2xl bg-gray-50 border border-gray-100 animate-pulse flex items-center justify-center">
          <span className="text-xs font-semibold text-gray-400">
            A carregar métricas diárias...
          </span>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="w-full h-[320px] sm:h-[360px] min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === 'area' ? (
                <AreaChart
                  data={chartData}
                  margin={{ top: 10, right: 12, left: -16, bottom: 4 }}
                >
                  <defs>
                    <linearGradient id="konectaIdeasGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#102D57" stopOpacity={0.26} />
                      <stop offset="95%" stopColor="#102D57" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="konectaVotesGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#F5BD35" stopOpacity={0.34} />
                      <stop offset="95%" stopColor="#F5BD35" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="konectaCommentsGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0F766E" stopOpacity={0.26} />
                      <stop offset="95%" stopColor="#0F766E" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#6B7280', fontSize: 11, fontWeight: 500 }}
                    tickLine={false}
                    axisLine={{ stroke: '#E5E7EB' }}
                    minTickGap={windowDays === 30 ? 22 : 10}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#6B7280', fontSize: 11, fontWeight: 500 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip content={<EngagementTooltip />} />
                  {activeSeriesList.map((series) => {
                    const fillId =
                      series.key === 'ideas'
                        ? 'url(#konectaIdeasGrad)'
                        : series.key === 'votes'
                        ? 'url(#konectaVotesGrad)'
                        : 'url(#konectaCommentsGrad)';
                    return (
                      <Area
                        key={series.key}
                        type="monotone"
                        dataKey={series.key}
                        name={series.label}
                        stroke={series.color}
                        strokeWidth={2.25}
                        fill={fillId}
                        activeDot={{ r: 5, strokeWidth: 2, stroke: '#FFFFFF' }}
                      />
                    );
                  })}
                </AreaChart>
              ) : (
                <BarChart
                  data={chartData}
                  margin={{ top: 10, right: 12, left: -16, bottom: 4 }}
                  barGap={4}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#6B7280', fontSize: 11, fontWeight: 500 }}
                    tickLine={false}
                    axisLine={{ stroke: '#E5E7EB' }}
                    minTickGap={windowDays === 30 ? 22 : 10}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#6B7280', fontSize: 11, fontWeight: 500 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip content={<EngagementTooltip />} cursor={{ fill: '#F3F4F6', opacity: 0.6 }} />
                  {activeSeriesList.map((series) => (
                    <Bar
                      key={series.key}
                      dataKey={series.key}
                      name={series.label}
                      fill={series.color}
                      radius={[5, 5, 0, 0]}
                      maxBarSize={windowDays === 7 ? 28 : windowDays === 14 ? 18 : 12}
                    />
                  ))}
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>

          {!hasActivity && !loading && (
            <p className="text-xs text-gray-500 text-center">
              Ainda não foram registadas ideias, votos ou comentários neste intervalo de {windowDays} dias.
            </p>
          )}
        </div>
      )}
    </div>
  );
};

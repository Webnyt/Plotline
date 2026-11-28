import React, { useMemo, useState } from 'react';
import { Film, BookOpen, Headphones, Compass } from 'lucide-react';
import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Tooltip,
  Legend,
} from 'recharts';
import { MediaType, ItemStatus } from '../core/schema';
import { PlotlineGraph } from '../core/graph';
import { computeTasteDNA } from '../core/analytics';

interface TasteDnaRadarCardProps {
  graph: PlotlineGraph;
  userId: string;
  userName: string;
  activeMediaFilter: MediaType | 'All';
  onSelectMediaFilter: (filter: MediaType | 'All') => void;
}

type RadarMetricMode = 'share' | 'counts';

interface RadarDatum {
  subject: string;
  mediaType: MediaType;
  userValue: number;
  secondaryValue: number;
  userSharePct: number;
  catalogSharePct: number;
  totalCount: number;
  completedCount: number;
  likedCount: number;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{
    payload?: RadarDatum;
  }>;
  mode: RadarMetricMode;
}

const TasteRadarTooltip: React.FC<CustomTooltipProps> = ({ active, payload, mode }) => {
  if (!active || !payload || payload.length === 0) return null;
  const datum = payload[0]?.payload;
  if (!datum) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white/95 backdrop-blur-xs px-3.5 py-2.5 shadow-md text-xs space-y-1">
      <p className="font-bold text-slate-900">{datum.subject}</p>
      {mode === 'share' ? (
        <>
          <p className="text-slate-700 tabular-nums">
            Your mix: <span className="font-bold text-[#FF5A5F]">{datum.userSharePct}%</span>{' '}
            <span className="text-slate-500">({datum.totalCount} titles)</span>
          </p>
          <p className="text-slate-600 tabular-nums">
            Catalog baseline: <span className="font-semibold text-slate-800">{datum.catalogSharePct}%</span>
          </p>
        </>
      ) : (
        <>
          <p className="text-slate-700 tabular-nums">
            Active & saved: <span className="font-bold text-[#FF5A5F]">{datum.totalCount}</span>
          </p>
          <p className="text-slate-600 tabular-nums">
            Completed: <span className="font-semibold text-[#2563EB]">{datum.completedCount}</span>
          </p>
        </>
      )}
      <p className="text-[11px] text-slate-500 tabular-nums">
        {datum.likedCount} liked
      </p>
    </div>
  );
};

export const TasteDnaRadarCard: React.FC<TasteDnaRadarCardProps> = ({
  graph,
  userId,
  userName,
  activeMediaFilter,
  onSelectMediaFilter,
}) => {
  const [metricMode, setMetricMode] = useState<RadarMetricMode>('share');

  const tasteDNA = useMemo(() => computeTasteDNA(graph, userId), [graph, userId]);

  const { radarData, maxCountAxis, dominantSummary } = useMemo(() => {
    const interactions = graph.getUserInteractionsList(userId);
    const catalogTotals: Record<MediaType, number> = {
      [MediaType.MOVIE]: 0,
      [MediaType.BOOK]: 0,
      [MediaType.PODCAST]: 0,
    };

    for (const item of graph.itemNodes.values()) {
      catalogTotals[item.mediaType] += 1;
    }

    const catalogSize =
      catalogTotals[MediaType.MOVIE] +
      catalogTotals[MediaType.BOOK] +
      catalogTotals[MediaType.PODCAST];

    const completedByType: Record<MediaType, number> = {
      [MediaType.MOVIE]: 0,
      [MediaType.BOOK]: 0,
      [MediaType.PODCAST]: 0,
    };
    const likedByType: Record<MediaType, number> = {
      [MediaType.MOVIE]: 0,
      [MediaType.BOOK]: 0,
      [MediaType.PODCAST]: 0,
    };

    for (const { item, edge } of interactions) {
      if (edge.status === ItemStatus.COMPLETED) {
        completedByType[item.mediaType] += 1;
      }
      if (edge.isLiked) {
        likedByType[item.mediaType] += 1;
      }
    }

    const axes: { mediaType: MediaType; subject: string }[] = [
      { mediaType: MediaType.MOVIE, subject: 'Movies' },
      { mediaType: MediaType.BOOK, subject: 'Books' },
      { mediaType: MediaType.PODCAST, subject: 'Podcasts' },
    ];

    const data: RadarDatum[] = axes.map(({ mediaType, subject }) => {
      const userSharePct = tasteDNA.mediaPercentages[mediaType];
      const catalogSharePct =
        catalogSize > 0 ? Math.round((catalogTotals[mediaType] / catalogSize) * 100) : 0;
      const totalCount = tasteDNA.mediaCounts[mediaType];
      const completedCount = completedByType[mediaType];
      const likedCount = likedByType[mediaType];

      return {
        subject,
        mediaType,
        userValue: metricMode === 'share' ? userSharePct : totalCount,
        secondaryValue: metricMode === 'share' ? catalogSharePct : completedCount,
        userSharePct,
        catalogSharePct,
        totalCount,
        completedCount,
        likedCount,
      };
    });

    const highestCount = Math.max(
      4,
      ...axes.map(({ mediaType }) => tasteDNA.mediaCounts[mediaType])
    );

    const sorted = [...data].sort((a, b) => b.userSharePct - a.userSharePct);
    const top = sorted[0];
    const second = sorted[1];

    let summaryText = 'Add titles to compute your format balance';
    if (tasteDNA.totalInteractions > 0) {
      if (top.userSharePct - second.userSharePct <= 8) {
        summaryText = `Balanced profile across ${top.subject} & ${second.subject}`;
      } else {
        summaryText = `${top.subject}-anchored consumption (${top.userSharePct}% of taste edges)`;
      }
    }

    return {
      radarData: data,
      maxCountAxis: highestCount,
      dominantSummary: summaryText,
    };
  }, [graph, userId, tasteDNA, metricMode]);

  const axisIcon = (mediaType: MediaType) => {
    if (mediaType === MediaType.MOVIE) return Film;
    if (mediaType === MediaType.BOOK) return BookOpen;
    return Headphones;
  };

  return (
    <section
      aria-label="Taste DNA Radar"
      className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-5"
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 tracking-tight">
            Taste DNA
          </h2>
          <p className="text-xs text-slate-500">
            Consumption balance across Movies, Books, and Podcasts for {userName}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Taste DNA radar metric"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200 self-start sm:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={metricMode === 'share'}
            onClick={() => setMetricMode('share')}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              metricMode === 'share'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Share (%)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={metricMode === 'counts'}
            onClick={() => setMetricMode('counts')}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              metricMode === 'counts'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Title Counts
          </button>
        </div>
      </div>

      {tasteDNA.totalInteractions === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center space-y-2">
          <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-slate-400 flex items-center justify-center mx-auto">
            <Compass className="w-5 h-5" />
          </div>
          <p className="text-sm font-bold text-slate-800">
            No consumption balance recorded yet
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Watch a film, bookmark a book, or rate a podcast to plot your three-axis Taste DNA footprint here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Left: Recharts Radar Chart */}
          <div className="lg:col-span-6 w-full h-[290px] min-w-0">
            <ResponsiveContainer
              width="100%"
              height={290}
              minWidth={0}
              initialDimension={{ width: 420, height: 290 }}
            >
              <RadarChart cx="50%" cy="52%" outerRadius="74%" data={radarData}>
                <PolarGrid stroke="#E2E8F0" />
                <PolarAngleAxis
                  dataKey="subject"
                  tick={{ fill: '#0F172A', fontSize: 12, fontWeight: 700 }}
                />
                <PolarRadiusAxis
                  angle={90}
                  domain={metricMode === 'share' ? [0, 100] : [0, maxCountAxis]}
                  tick={{ fill: '#94A3B8', fontSize: 10 }}
                  axisLine={false}
                />
                <Radar
                  name={metricMode === 'share' ? 'Catalog Baseline (%)' : 'Completed Titles'}
                  dataKey="secondaryValue"
                  stroke={metricMode === 'share' ? '#64748B' : '#2563EB'}
                  strokeWidth={1.75}
                  strokeDasharray={metricMode === 'share' ? '4 4' : undefined}
                  fill={metricMode === 'share' ? '#94A3B8' : '#2563EB'}
                  fillOpacity={metricMode === 'share' ? 0.14 : 0.18}
                />
                <Radar
                  name={metricMode === 'share' ? 'Your Share (%)' : 'Active & Saved'}
                  dataKey="userValue"
                  stroke="#FF5A5F"
                  strokeWidth={2.5}
                  fill="#FF5A5F"
                  fillOpacity={0.28}
                  dot={{ r: 4, fill: '#FF5A5F', stroke: '#FFFFFF', strokeWidth: 1.5 }}
                  activeDot={{ r: 6, fill: '#FF5A5F', stroke: '#FFFFFF', strokeWidth: 2 }}
                />
                <Tooltip
                  content={({ active, payload }) => (
                    <TasteRadarTooltip
                      active={active}
                      payload={payload as CustomTooltipProps['payload']}
                      mode={metricMode}
                    />
                  )}
                />
                <Legend
                  wrapperStyle={{ fontSize: '12px', paddingTop: '6px' }}
                  iconType="circle"
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>

          {/* Right: Structured Breakdown & Interactive Format Filter */}
          <div className="lg:col-span-6 space-y-4">
            <div className="space-y-1">
              <p className="text-sm font-bold text-slate-900">{dominantSummary}</p>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums">
                <span>{tasteDNA.totalInteractions} graph interactions</span>
                <span aria-hidden="true">·</span>
                <span>{tasteDNA.completedCount} completed</span>
                <span aria-hidden="true">·</span>
                <span>{tasteDNA.likedCount} liked</span>
                {tasteDNA.avgRating !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{tasteDNA.avgRating.toFixed(1)} avg rating</span>
                  </>
                )}
              </div>
            </div>

            {/* Clean Hairline 3-Row Media Balance Table */}
            <div className="divide-y divide-slate-100 border-y border-slate-200">
              {radarData.map((row) => {
                const Icon = axisIcon(row.mediaType);
                const isSelected = activeMediaFilter === row.mediaType;
                const diffFromCatalog = row.userSharePct - row.catalogSharePct;

                return (
                  <button
                    key={row.mediaType}
                    type="button"
                    onClick={() =>
                      onSelectMediaFilter(isSelected ? 'All' : row.mediaType)
                    }
                    className={`w-full py-3 px-2 flex items-center justify-between gap-3 text-left transition-colors rounded-lg ${
                      isSelected
                        ? 'bg-[#FF5A5F]/6'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-[#FF5A5F] text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {row.subject}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {row.totalCount} {row.totalCount === 1 ? 'title' : 'titles'} ·{' '}
                          {row.completedCount} completed · {row.likedCount} liked
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0 tabular-nums">
                      <p className="text-sm font-bold text-slate-900">
                        {row.userSharePct}%
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {diffFromCatalog > 0
                          ? `+${diffFromCatalog}% vs catalog`
                          : diffFromCatalog < 0
                          ? `${diffFromCatalog}% vs catalog`
                          : 'Matches catalog'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Unboxed Metadata: Top Genres & Moods (Zero-Pill Rule) */}
            {(tasteDNA.topGenres.length > 0 || tasteDNA.topMoods.length > 0) && (
              <div className="space-y-1.5 text-xs">
                {tasteDNA.topGenres.length > 0 && (
                  <p className="text-slate-600 leading-relaxed">
                    <span className="font-semibold text-slate-900">Top genres: </span>
                    {tasteDNA.topGenres.slice(0, 4).map((g, idx) => (
                      <React.Fragment key={g.name}>
                        {idx > 0 && (
                          <span className="text-slate-400 mx-1.5" aria-hidden="true">
                            ·
                          </span>
                        )}
                        <span className="tabular-nums">
                          {g.name} ({g.count})
                        </span>
                      </React.Fragment>
                    ))}
                  </p>
                )}
                {tasteDNA.topMoods.length > 0 && (
                  <p className="text-slate-600 leading-relaxed">
                    <span className="font-semibold text-slate-900">Dominant moods: </span>
                    {tasteDNA.topMoods.slice(0, 4).map((m, idx) => (
                      <React.Fragment key={m.name}>
                        {idx > 0 && (
                          <span className="text-slate-400 mx-1.5" aria-hidden="true">
                            ·
                          </span>
                        )}
                        <span className="tabular-nums">
                          {m.name} ({m.count})
                        </span>
                      </React.Fragment>
                    ))}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};

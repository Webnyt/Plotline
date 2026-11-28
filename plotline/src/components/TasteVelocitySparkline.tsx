import React, { useMemo, useState, useId } from 'react';
import * as d3 from 'd3';
import { TrendingUp } from 'lucide-react';
import { PlotlineGraph } from '../core/graph';
import { computeTasteVelocity, TasteVelocityPoint } from '../core/analytics';

interface TasteVelocitySparklineProps {
  graph: PlotlineGraph;
  userId: string;
}

type VelocityMode = 'cumulative' | 'daily';

const SVG_WIDTH = 640;
const SVG_HEIGHT = 104;
const MARGIN = { top: 12, right: 12, bottom: 20, left: 12 };
const INNER_WIDTH = SVG_WIDTH - MARGIN.left - MARGIN.right;
const INNER_HEIGHT = SVG_HEIGHT - MARGIN.top - MARGIN.bottom;

export const TasteVelocitySparkline: React.FC<TasteVelocitySparklineProps> = ({
  graph,
  userId,
}) => {
  const [mode, setMode] = useState<VelocityMode>('cumulative');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const gradientId = useId();

  const summary = useMemo(() => computeTasteVelocity(graph, userId, 30), [graph, userId]);
  const { points, totalEdges, recent7dGain, window30dGain, peakDaily } = summary;

  const chartGeometry = useMemo(() => {
    if (points.length === 0) {
      return null;
    }

    const firstDate = points[0].date;
    const lastDate = points[points.length - 1].date;

    const xScale = d3
      .scaleTime()
      .domain([firstDate, lastDate])
      .range([MARGIN.left, MARGIN.left + INNER_WIDTH]);

    const rawMax =
      mode === 'cumulative'
        ? d3.max(points, (d) => d.cumulativeTotal) ?? 0
        : d3.max(points, (d) => d.dailyInteractions) ?? 0;

    const yMax = Math.max(mode === 'cumulative' ? 4 : 2, rawMax);

    const yScale = d3
      .scaleLinear()
      .domain([0, yMax])
      .nice()
      .range([MARGIN.top + INNER_HEIGHT, MARGIN.top]);

    const getValue = (d: TasteVelocityPoint) =>
      mode === 'cumulative' ? d.cumulativeTotal : d.dailyInteractions;

    const lineGenerator = d3
      .line<TasteVelocityPoint>()
      .x((d) => xScale(d.date))
      .y((d) => yScale(getValue(d)))
      .curve(d3.curveMonotoneX);

    const areaGenerator = d3
      .area<TasteVelocityPoint>()
      .x((d) => xScale(d.date))
      .y0(MARGIN.top + INNER_HEIGHT)
      .y1((d) => yScale(getValue(d)))
      .curve(d3.curveMonotoneX);

    const linePath = lineGenerator(points) ?? '';
    const areaPath = areaGenerator(points) ?? '';

    const plottedPoints = points.map((p, idx) => ({
      index: idx,
      point: p,
      cx: xScale(p.date),
      cy: yScale(getValue(p)),
      value: getValue(p),
    }));

    const yTickMid = Math.round(yScale.domain()[1] / 2);
    const yMidCoord = yScale(yTickMid);
    const yTopCoord = yScale(yScale.domain()[1]);
    const yBaseCoord = yScale(0);

    return {
      xScale,
      yScale,
      linePath,
      areaPath,
      plottedPoints,
      yMidCoord,
      yTopCoord,
      yBaseCoord,
      yMaxTick: yScale.domain()[1],
    };
  }, [points, mode]);

  const activePoint =
    chartGeometry && hoveredIndex !== null
      ? chartGeometry.plottedPoints[hoveredIndex] ?? null
      : chartGeometry
      ? chartGeometry.plottedPoints[chartGeometry.plottedPoints.length - 1]
      : null;

  const isHovering = hoveredIndex !== null && activePoint !== null;

  const handlePointerScrub = (clientX: number, rect: DOMRect) => {
    if (!chartGeometry || points.length === 0 || rect.width <= 0) return;
    const svgX = ((clientX - rect.left) / rect.width) * SVG_WIDTH;
    const clampedX = Math.max(MARGIN.left, Math.min(MARGIN.left + INNER_WIDTH, svgX));
    const hoveredDate = chartGeometry.xScale.invert(clampedX);
    const bisect = d3.bisector<TasteVelocityPoint, Date>((d) => d.date).center;
    const idx = bisect(points, hoveredDate);
    setHoveredIndex(Math.max(0, Math.min(points.length - 1, idx)));
  };

  const midPointLabel = points[Math.floor(points.length / 2)]?.dateLabel ?? '';
  const startPointLabel = points[0]?.dateLabel ?? '';

  return (
    <section
      aria-label="Taste Velocity 30-day interaction sparkline"
      className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#FF5A5F]/10 text-[#FF5A5F] flex items-center justify-center shrink-0 mt-0.5">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h2 className="text-sm font-bold text-slate-900 tracking-tight">
                Taste Velocity
              </h2>
              <span className="text-xs text-slate-500">
                Last 30 days · Graph interactions
              </span>
            </div>

            {totalEdges === 0 ? (
              <p className="text-xs text-slate-500 mt-1">
                Like or save any title below to start charting your 30-day consumption trend.
              </p>
            ) : (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-xs text-slate-600 tabular-nums">
                {isHovering && activePoint ? (
                  <>
                    <span className="font-bold text-slate-900">
                      {activePoint.point.dateLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#FF5A5F]">
                      {mode === 'cumulative'
                        ? `${activePoint.point.cumulativeTotal} total edges`
                        : `${activePoint.point.dailyInteractions} ${
                            activePoint.point.dailyInteractions === 1
                              ? 'interaction'
                              : 'interactions'
                          }`}
                    </span>
                    {mode === 'cumulative' && activePoint.point.dailyInteractions > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-600 font-semibold">
                          +{activePoint.point.dailyInteractions} that day
                        </span>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <span className="font-bold text-slate-900">
                      {totalEdges} {totalEdges === 1 ? 'edge' : 'edges'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#FF5A5F]">
                      +{recent7dGain} past 7d
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>+{window30dGain} in 30d</span>
                    {peakDaily > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Peak {peakDaily}/day</span>
                      </>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Mode Switcher */}
        <div
          role="group"
          aria-label="Sparkline display mode"
          className="inline-flex items-center p-1 rounded-xl bg-slate-100 self-start sm:self-center shrink-0"
        >
          <button
            type="button"
            aria-pressed={mode === 'cumulative'}
            onClick={() => setMode('cumulative')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors ${
              mode === 'cumulative'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Cumulative
          </button>
          <button
            type="button"
            aria-pressed={mode === 'daily'}
            onClick={() => setMode('daily')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors ${
              mode === 'daily'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Daily
          </button>
        </div>
      </div>

      {/* D3 SVG Sparkline */}
      {chartGeometry && (
        <div className="relative">
          <svg
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            className="w-full h-24 sm:h-28 overflow-visible touch-none select-none cursor-crosshair"
            role="img"
            aria-label={`30-day Taste Velocity ${mode} chart showing ${totalEdges} total graph interactions`}
            onMouseMove={(e) =>
              handlePointerScrub(e.clientX, e.currentTarget.getBoundingClientRect())
            }
            onPointerMove={(e) =>
              handlePointerScrub(e.clientX, e.currentTarget.getBoundingClientRect())
            }
            onMouseLeave={() => setHoveredIndex(null)}
            onPointerLeave={() => setHoveredIndex(null)}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FF5A5F" stopOpacity={0.28} />
                <stop offset="85%" stopColor="#FF5A5F" stopOpacity={0.04} />
                <stop offset="100%" stopColor="#FF5A5F" stopOpacity={0} />
              </linearGradient>
            </defs>

            {/* Subtle horizontal reference lines */}
            <line
              x1={MARGIN.left}
              x2={MARGIN.left + INNER_WIDTH}
              y1={chartGeometry.yTopCoord}
              y2={chartGeometry.yTopCoord}
              stroke="#F1F5F9"
              strokeWidth={1}
            />
            <line
              x1={MARGIN.left}
              x2={MARGIN.left + INNER_WIDTH}
              y1={chartGeometry.yMidCoord}
              y2={chartGeometry.yMidCoord}
              stroke="#F1F5F9"
              strokeWidth={1}
              strokeDasharray="3 3"
            />
            <line
              x1={MARGIN.left}
              x2={MARGIN.left + INNER_WIDTH}
              y1={chartGeometry.yBaseCoord}
              y2={chartGeometry.yBaseCoord}
              stroke="#E2E8F0"
              strokeWidth={1}
            />

            {/* D3 Area Fill */}
            <path d={chartGeometry.areaPath} fill={`url(#${gradientId})`} />

            {/* Daily interaction stems when in daily mode or subtle activity markers */}
            {mode === 'daily' &&
              chartGeometry.plottedPoints.map((pt) =>
                pt.value > 0 ? (
                  <line
                    key={pt.point.dateKey}
                    x1={pt.cx}
                    x2={pt.cx}
                    y1={chartGeometry.yBaseCoord}
                    y2={pt.cy}
                    stroke="#FF5A5F"
                    strokeOpacity={0.25}
                    strokeWidth={3}
                    strokeLinecap="round"
                  />
                ) : null
              )}

            {/* D3 Monotone Sparkline Stroke */}
            <path
              d={chartGeometry.linePath}
              fill="none"
              stroke={totalEdges === 0 ? '#CBD5E1' : '#FF5A5F'}
              strokeWidth={2.25}
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Active / Terminal Point Guide & Marker */}
            {activePoint && (
              <g>
                {isHovering && (
                  <line
                    x1={activePoint.cx}
                    x2={activePoint.cx}
                    y1={MARGIN.top}
                    y2={chartGeometry.yBaseCoord}
                    stroke="#CBD5E1"
                    strokeWidth={1}
                    strokeDasharray="3 3"
                  />
                )}
                <circle
                  cx={activePoint.cx}
                  cy={activePoint.cy}
                  r={isHovering ? 5 : 3.5}
                  fill={totalEdges === 0 ? '#94A3B8' : '#FF5A5F'}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                />
              </g>
            )}

            {/* X-Axis 30-day date markers */}
            <text
              x={MARGIN.left}
              y={SVG_HEIGHT - 3}
              textAnchor="start"
              className="fill-slate-400 text-[10px] font-medium tabular-nums"
            >
              {startPointLabel}
            </text>
            <text
              x={MARGIN.left + INNER_WIDTH / 2}
              y={SVG_HEIGHT - 3}
              textAnchor="middle"
              className="fill-slate-400 text-[10px] font-medium tabular-nums"
            >
              {midPointLabel}
            </text>
            <text
              x={MARGIN.left + INNER_WIDTH}
              y={SVG_HEIGHT - 3}
              textAnchor="end"
              className="fill-slate-500 text-[10px] font-semibold tabular-nums"
            >
              Today
            </text>
          </svg>
        </div>
      )}
    </section>
  );
};

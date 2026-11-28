import React, { useState, useMemo } from 'react';
import {
  Film,
  BookOpen,
  Headphones,
  GitBranch,
  ArrowRight,
  Route,
  Network,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import {
  MediaItem,
  MediaType,
  UserProfile,
  cleanFeatureLabel,
} from '../core/schema';
import { PlotlineGraph } from '../core/graph';
import {
  computeTasteDNA,
  findMediaBridgeBFS,
  getLocalBipartiteSubgraph,
} from '../core/analytics';
import { MediaPoster } from './MediaPoster';
import { getFormatColor } from './FormatMeta';

interface GraphLabViewProps {
  graph: PlotlineGraph;
  users: UserProfile[];
  activeUser: UserProfile;
  focusItemId: string;
  onSwitchUser: (userId: string) => void;
  onSetFocusItemId: (itemId: string) => void;
  onSelectItem: (item: MediaItem) => void;
  onExploreFeature: (featureKey: string) => void;
}

const BRIDGE_PRESETS: { label: string; startId: string; targetId: string }[] = [
  {
    label: 'Interstellar -> Radiolab',
    startId: 'mov_interstellar',
    targetId: 'pod_radiolab',
  },
  {
    label: 'The Bear -> Legends & Lattes',
    startId: 'mov_thebear',
    targetId: 'book_legendslattes',
  },
  {
    label: 'Darknet Diaries -> Blade Runner 2049',
    startId: 'pod_darknet',
    targetId: 'mov_br2049',
  },
  {
    label: 'Kubo -> Song Exploder',
    startId: 'mov_kubo',
    targetId: 'pod_songexploder',
  },
];

export const GraphLabView: React.FC<GraphLabViewProps> = ({
  graph,
  users,
  activeUser,
  focusItemId,
  onSwitchUser,
  onSetFocusItemId,
  onSelectItem,
  onExploreFeature,
}) => {
  const [startId, setStartId] = useState<string>('mov_interstellar');
  const [targetId, setTargetId] = useState<string>('pod_radiolab');
  const [selectedFeatureInspector, setSelectedFeatureInspector] = useState<string | null>(
    null
  );
  const [profileSubTab, setProfileSubTab] = useState<'recent' | 'dna'>('recent');

  const tasteDNA = useMemo(
    () => computeTasteDNA(graph, activeUser.userId),
    [graph, activeUser.userId]
  );

  const allItems = useMemo(
    () =>
      Array.from(graph.itemNodes.values()).sort((a, b) =>
        a.title.localeCompare(b.title)
      ),
    [graph]
  );

  const interactions = useMemo(
    () => graph.getUserInteractionsList(activeUser.userId),
    [graph, activeUser.userId]
  );

  const topRated = useMemo(
    () =>
      [...interactions]
        .filter((x) => x.edge.rating !== null || x.edge.isLiked)
        .sort((a, b) => (b.edge.rating ?? 4) - (a.edge.rating ?? 4))
        .slice(0, 3),
    [interactions]
  );

  const recentReviews = useMemo(
    () => interactions.filter((x) => Boolean(x.edge.review)),
    [interactions]
  );

  const nodeStats = useMemo(() => graph.getTotalNodes(), [graph]);
  const edgeStats = useMemo(
    () => graph.getTotalEdges(activeUser.userId),
    [graph, activeUser.userId]
  );
  const density = useMemo(() => graph.getGraphDensity(), [graph]);

  const bridgeResult = useMemo(
    () => findMediaBridgeBFS(graph, startId, targetId),
    [graph, startId, targetId]
  );

  const subgraph = useMemo(
    () => getLocalBipartiteSubgraph(graph, focusItemId, 6, 6),
    [graph, focusItemId]
  );

  const focusItem = graph.itemNodes.get(focusItemId);

  // Compute coordinates for SVG bipartite layout (3 columns: Center -> Features -> 2-Hop Neighbors)
  const svgGraphLayout = useMemo(() => {
    const centerNode = subgraph.nodes.find((n) => n.kind === 'CENTER_ITEM');
    const featureNodes = subgraph.nodes.filter((n) => n.kind === 'FEATURE');
    const neighborNodes = subgraph.nodes.filter((n) => n.kind === 'NEIGHBOR_ITEM');

    const pos = new Map<string, { x: number; y: number }>();
    if (centerNode) {
      pos.set(centerNode.id, { x: 115, y: 180 });
    }
    featureNodes.forEach((n, idx) => {
      const step = 310 / Math.max(featureNodes.length, 1);
      pos.set(n.id, { x: 350, y: 35 + step * (idx + 0.5) });
    });
    neighborNodes.forEach((n, idx) => {
      const step = 310 / Math.max(neighborNodes.length, 1);
      pos.set(n.id, { x: 590, y: 35 + step * (idx + 0.5) });
    });

    return { centerNode, featureNodes, neighborNodes, pos };
  }, [subgraph]);

  const dominantMedia = (Object.keys(tasteDNA.mediaPercentages) as MediaType[]).sort(
    (a, b) => tasteDNA.mediaPercentages[b] - tasteDNA.mediaPercentages[a]
  )[0];

  const inspectedFeatureItems = selectedFeatureInspector
    ? graph.getItemsByFeature(selectedFeatureInspector)
    : [];

  return (
    <div className="space-y-6">
      {/* ========================================================= */}
      {/* SECTION 1: Likewise Taste DNA Profile + Persona Switcher  */}
      {/* ========================================================= */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Profile Card & Taste DNA Breakdown (Screenshot 5) */}
        <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-5 sm:p-7 space-y-6">
          {/* Demo Persona Switcher Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <span className="text-xs font-semibold text-slate-500">
              Switch Demo Graph Persona:
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {users.map((u) => {
                const active = u.userId === activeUser.userId;
                return (
                  <button
                    key={u.userId}
                    type="button"
                    onClick={() => onSwitchUser(u.userId)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {u.personaLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Avatar + Bio + Stats */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <div
              className={`w-20 h-20 rounded-full bg-gradient-to-br ${activeUser.avatarGradient} text-white text-2xl font-extrabold flex items-center justify-center shrink-0 shadow-sm`}
            >
              {activeUser.avatarInitials}
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                    {activeUser.name}
                  </h1>
                  <p className="text-xs font-medium text-slate-500">
                    {activeUser.handle} · {activeUser.personaTagline}
                  </p>
                </div>

                <div className="flex items-center gap-4 text-xs text-slate-500 tabular-nums">
                  <span>
                    <strong className="text-slate-900">{activeUser.followers}</strong> Followers
                  </span>
                  <span>
                    <strong className="text-slate-900">{activeUser.following}</strong> Following
                  </span>
                </div>
              </div>

              <p className="text-sm text-slate-600 leading-relaxed">{activeUser.bio}</p>
            </div>
          </div>

          {/* 3 Taste DNA Percentage Cards (Screenshot 5: 55% TV & Movies, 40% Books, 5% Podcasts) */}
          <div className="grid grid-cols-3 gap-3">
            {[
              { type: MediaType.MOVIE, Icon: Film, color: '#3B82F6' },
              { type: MediaType.BOOK, Icon: BookOpen, color: '#10B981' },
              { type: MediaType.PODCAST, Icon: Headphones, color: '#8B5CF6' },
            ].map(({ type, Icon }) => {
              const pct = tasteDNA.mediaPercentages[type];
              const count = tasteDNA.mediaCounts[type];
              const isDominant = tasteDNA.totalInteractions > 0 && type === dominantMedia;

              return (
                <div
                  key={type}
                  className={`rounded-2xl p-3.5 sm:p-4 text-center border transition-all ${
                    isDominant
                      ? 'border-[#FF5A5F] bg-[#FF5A5F]/5 shadow-xs'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-center gap-2">
                    <Icon className="w-5 h-5 text-slate-700 shrink-0" />
                    <span className="text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums">
                      {pct}%
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-slate-700 mt-1 truncate">
                    {type}
                  </p>
                  <p className="text-[11px] text-slate-400 tabular-nums">
                    {count} edge{count === 1 ? '' : 's'}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Coral Top Genre & Mood Tags (Screenshot 5 + Zero Dead Ends) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Live Out-Degree Top Genres & Moods
              </h2>
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                O(|E_user|) = {tasteDNA.totalInteractions}
              </span>
            </div>

            {tasteDNA.totalInteractions === 0 ? (
              <p className="text-xs text-slate-500 bg-slate-50 rounded-xl px-3.5 py-2.5">
                0 user edges yet. Like or save titles in For You / Explore to populate Taste DNA tags live!
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {tasteDNA.topGenres.map((g) => (
                  <button
                    key={g.name}
                    type="button"
                    onClick={() => onExploreFeature(`genre:${g.name}`)}
                    className="px-3.5 py-1.5 rounded-full bg-[#FF5A5F] hover:bg-[#F97316] text-white text-xs font-semibold transition-colors tabular-nums"
                  >
                    {g.name} ({g.count})
                  </button>
                ))}
                {tasteDNA.topMoods.slice(0, 3).map((m) => (
                  <button
                    key={m.name}
                    type="button"
                    onClick={() => onExploreFeature(`mood:${m.name}`)}
                    className="px-3.5 py-1.5 rounded-full bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 text-[#B45309] text-xs font-semibold transition-colors tabular-nums"
                  >
                    {m.name} ({m.count})
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Top Rated & Recent Activity (Screenshot 5 Lower Half) */}
        <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Top Rated</h2>
            <div className="flex items-center gap-2 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setProfileSubTab('recent')}
                className={`px-2.5 py-1 rounded-lg ${
                  profileSubTab === 'recent'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-500 hover:bg-slate-100'
                }`}
              >
                Reviews
              </button>
              <button
                type="button"
                onClick={() => setProfileSubTab('dna')}
                className={`px-2.5 py-1 rounded-lg ${
                  profileSubTab === 'dna'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-500 hover:bg-slate-100'
                }`}
              >
                Graph Stats
              </button>
            </div>
          </div>

          {topRated.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-6 text-center text-xs text-slate-500">
              No rated items yet for {activeUser.name}.
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              {topRated.map(({ item, edge }) => (
                <button
                  key={item.itemId}
                  type="button"
                  onClick={() => onSelectItem(item)}
                  className="text-left hover:scale-[1.02] transition-transform"
                >
                  <MediaPoster
                    item={item}
                    size="lg"
                    ratingBadge={edge.rating ?? item.rating}
                  />
                </button>
              ))}
            </div>
          )}

          {profileSubTab === 'recent' ? (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                Recent Reviews & Notes
              </h3>
              {recentReviews.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Rate and review any title to build your Taste DNA log.
                </p>
              ) : (
                recentReviews.slice(0, 2).map(({ item, edge }) => (
                  <div
                    key={item.itemId}
                    className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-900">{item.title}</span>
                      <span className="font-semibold text-[#F59E0B] tabular-nums">
                        ★ {edge.rating ?? 5}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed italic">
                      “{edge.review}”
                    </p>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-slate-500">Total Graph Nodes |V|</p>
                <p className="text-lg font-bold text-slate-900 font-mono tabular-nums">
                  {nodeStats.totalNodes}
                </p>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  {nodeStats.titleNodes} titles + {nodeStats.featureNodes} features
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-[11px] text-slate-500">Total Graph Edges |E|</p>
                <p className="text-lg font-bold text-slate-900 font-mono tabular-nums">
                  {edgeStats.totalEdges}
                </p>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  Density {(density * 100).toFixed(1)}%
                </p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ========================================================= */}
      {/* SECTION 2: Interactive Bipartite Graph Visualizer         */}
      {/* ========================================================= */}
      <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-7 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Network className="w-5 h-5 text-[#FF5A5F]" />
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                Interactive Bipartite Graph Explorer
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-500">
              Visualizing <span className="font-mono text-slate-700">V_Title ∪ V_Feature</span>{' '}
              adjacency lists. Click any neighbor title to re-center, or click any feature hub to inspect its O(1) inverted index.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="focus-item-select" className="text-xs font-semibold text-slate-600">
              Focal Node:
            </label>
            <select
              id="focus-item-select"
              value={focusItemId}
              onChange={(e) => {
                onSetFocusItemId(e.target.value);
                setSelectedFeatureInspector(null);
              }}
              className="h-10 px-3 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm font-semibold text-slate-900 max-w-[240px]"
            >
              {allItems.map((item) => (
                <option key={item.itemId} value={item.itemId}>
                  {item.title} ({item.mediaType})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-[#3B82F6]" />
            <span>TV & Movies</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-[#10B981]" />
            <span>Books</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-full bg-[#8B5CF6]" />
            <span>Podcasts</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#F59E0B]" />
            <span>Feature Hub (Mood / Genre / Creator)</span>
          </span>
        </div>

        {/* SVG Bipartite Canvas + Side Adjacency Inspector */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
          <div className="xl:col-span-8 rounded-2xl border border-slate-200 bg-slate-50/70 p-2 sm:p-4 overflow-x-auto">
            <svg
              viewBox="0 0 720 360"
              className="w-full min-w-[580px] h-auto select-none"
              role="img"
              aria-label="Interactive bipartite graph visualization"
            >
              {/* Column Labels */}
              <text x="115" y="20" textAnchor="middle" className="fill-slate-400 text-[10px] font-mono">
                SEED TITLE (V_Title)
              </text>
              <text x="350" y="20" textAnchor="middle" className="fill-slate-400 text-[10px] font-mono">
                SHARED FEATURES (V_Feature)
              </text>
              <text x="590" y="20" textAnchor="middle" className="fill-slate-400 text-[10px] font-mono">
                2-HOP NEIGHBORS (V_Title)
              </text>

              {/* Edges */}
              {subgraph.edges.map((edge, idx) => {
                const p1 = svgGraphLayout.pos.get(edge.source);
                const p2 = svgGraphLayout.pos.get(edge.target);
                if (!p1 || !p2) return null;
                const isHighlighted =
                  selectedFeatureInspector === edge.source ||
                  selectedFeatureInspector === edge.target;
                return (
                  <path
                    key={`${edge.source}-${edge.target}-${idx}`}
                    d={`M ${p1.x} ${p1.y} C ${(p1.x + p2.x) / 2} ${p1.y}, ${(p1.x + p2.x) / 2} ${p2.y}, ${p2.x} ${p2.y}`}
                    fill="none"
                    stroke={isHighlighted ? '#FF5A5F' : '#CBD5E1'}
                    strokeWidth={isHighlighted ? 2.2 : 1.4}
                    strokeOpacity={isHighlighted ? 0.95 : 0.75}
                  />
                );
              })}

              {/* Center Node */}
              {svgGraphLayout.centerNode && (() => {
                const p = svgGraphLayout.pos.get(svgGraphLayout.centerNode.id)!;
                const color = getFormatColor(
                  svgGraphLayout.centerNode.mediaType ?? MediaType.MOVIE
                ).hex;
                return (
                  <g
                    onClick={() => focusItem && onSelectItem(focusItem)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={p.x - 95}
                      y={p.y - 26}
                      width="190"
                      height="52"
                      rx="14"
                      fill="#0F172A"
                      stroke={color}
                      strokeWidth="2.5"
                    />
                    <text
                      x={p.x}
                      y={p.y - 3}
                      textAnchor="middle"
                      className="fill-white text-[12px] font-bold"
                    >
                      {svgGraphLayout.centerNode.label.length > 22
                        ? svgGraphLayout.centerNode.label.slice(0, 20) + '…'
                        : svgGraphLayout.centerNode.label}
                    </text>
                    <text
                      x={p.x}
                      y={p.y + 14}
                      textAnchor="middle"
                      className="fill-slate-300 text-[10px] font-mono"
                    >
                      {svgGraphLayout.centerNode.mediaType} · deg {svgGraphLayout.centerNode.degree}
                    </text>
                  </g>
                );
              })()}

              {/* Feature Hub Nodes */}
              {svgGraphLayout.featureNodes.map((node) => {
                const p = svgGraphLayout.pos.get(node.id)!;
                const active = selectedFeatureInspector === node.id;
                return (
                  <g
                    key={node.id}
                    onClick={() =>
                      setSelectedFeatureInspector(active ? null : node.id)
                    }
                    className="cursor-pointer"
                  >
                    <rect
                      x={p.x - 74}
                      y={p.y - 17}
                      width="148"
                      height="34"
                      rx="10"
                      fill={active ? '#F59E0B' : '#FFFBEB'}
                      stroke="#F59E0B"
                      strokeWidth="1.5"
                    />
                    <text
                      x={p.x}
                      y={p.y + 4}
                      textAnchor="middle"
                      className={`text-[11px] font-semibold ${
                        active ? 'fill-white' : 'fill-amber-950'
                      }`}
                    >
                      {node.label.length > 16
                        ? node.label.slice(0, 14) + '…'
                        : node.label}{' '}
                      ({node.degree})
                    </text>
                  </g>
                );
              })}

              {/* 2-Hop Neighbor Title Nodes */}
              {svgGraphLayout.neighborNodes.map((node) => {
                const p = svgGraphLayout.pos.get(node.id)!;
                const color = getFormatColor(node.mediaType ?? MediaType.MOVIE).hex;
                return (
                  <g
                    key={node.id}
                    onClick={() => {
                      onSetFocusItemId(node.id);
                      setSelectedFeatureInspector(null);
                    }}
                    className="cursor-pointer"
                  >
                    <rect
                      x={p.x - 95}
                      y={p.y - 19}
                      width="190"
                      height="38"
                      rx="11"
                      fill="#FFFFFF"
                      stroke={color}
                      strokeWidth="2"
                    />
                    <text
                      x={p.x}
                      y={p.y - 1}
                      textAnchor="middle"
                      className="fill-slate-900 text-[11px] font-bold"
                    >
                      {node.label.length > 22
                        ? node.label.slice(0, 20) + '…'
                        : node.label}
                    </text>
                    <text
                      x={p.x}
                      y={p.y + 12}
                      textAnchor="middle"
                      className="fill-slate-500 text-[9px] font-mono"
                    >
                      {node.mediaType}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Right Adjacency Inspector */}
          <div className="xl:col-span-4 rounded-2xl border border-slate-200 bg-white p-4 space-y-3 flex flex-col justify-between">
            {selectedFeatureInspector ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold text-[#B45309]">
                    feature_to_items[“{cleanFeatureLabel(selectedFeatureInspector)}”]
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedFeatureInspector(null)}
                    className="text-xs text-slate-400 hover:text-slate-700"
                  >
                    Reset
                  </button>
                </div>
                <p className="text-xs text-slate-500 tabular-nums">
                  O(1) inverted index returns {inspectedFeatureItems.length} connected titles:
                </p>
                <div className="space-y-1.5 max-h-[210px] overflow-y-auto pr-1">
                  {inspectedFeatureItems.map((it) => (
                    <button
                      key={it.itemId}
                      type="button"
                      onClick={() => onSetFocusItemId(it.itemId)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-left flex items-center justify-between text-xs"
                    >
                      <span className="font-semibold text-slate-900 truncate">
                        {it.title}
                      </span>
                      <span className="text-slate-500 shrink-0 ml-2">{it.mediaType}</span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onExploreFeature(selectedFeatureInspector)}
                  className="w-full py-2 rounded-xl bg-[#FF5A5F] text-white text-xs font-bold hover:bg-[#FF5A5F]/90"
                >
                  Open Hub in Explore
                </button>
              </div>
            ) : focusItem ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold text-slate-800">
                    item_to_features[“{focusItem.itemId}”]
                  </span>
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                    deg = {graph.itemToFeatures.get(focusItem.itemId)?.size ?? 0}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  Click any amber feature node in the diagram to inspect its reverse{' '}
                  <span className="font-mono">feature_to_items</span> adjacency set, or click any right-hand neighbor to traverse.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {Array.from(graph.itemToFeatures.get(focusItem.itemId) ?? []).map(
                    (feat) => (
                      <button
                        key={feat}
                        type="button"
                        onClick={() => setSelectedFeatureInspector(feat)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-amber-100 text-[11px] font-mono text-slate-700 transition-colors"
                      >
                        {feat}
                      </button>
                    )
                  )}
                </div>
              </div>
            ) : null}

            <div className="pt-3 border-t border-slate-100 text-[11px] font-mono text-slate-400 flex items-center justify-between tabular-nums">
              <span>|V| = {nodeStats.totalNodes}</span>
              <span>|E| = {edgeStats.bipartiteEdges}</span>
              <span>O(1) Lookup</span>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* SECTION 3: "Six Degrees of Media" BFS Bridge Finder       */}
      {/* ========================================================= */}
      <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-7 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Route className="w-5 h-5 text-[#FF5A5F]" />
              <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                “Six Degrees of Media” BFS Bridge Finder
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-500">
              Computes the shortest conceptual path between any two titles across Movies, Books, and Podcasts via Breadth-First Search (<span className="font-mono">O(|V| + |E|)</span>).
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              const prevStart = startId;
              setStartId(targetId);
              setTargetId(prevStart);
            }}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 self-start"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Swap Endpoints</span>
          </button>
        </div>

        {/* Selectors + Presets */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="bfs-start" className="block text-xs font-semibold text-slate-600">
              Start Title (Source Node)
            </label>
            <select
              id="bfs-start"
              value={startId}
              onChange={(e) => setStartId(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900"
            >
              {allItems.map((item) => (
                <option key={item.itemId} value={item.itemId}>
                  {item.title} — {item.mediaType}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="bfs-target" className="block text-xs font-semibold text-slate-600">
              Target Title (Destination Node)
            </label>
            <select
              id="bfs-target"
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm font-semibold text-slate-900"
            >
              {allItems.map((item) => (
                <option key={item.itemId} value={item.itemId}>
                  {item.title} — {item.mediaType}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500">Quick cross-media paths:</span>
          {BRIDGE_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setStartId(preset.startId);
                setTargetId(preset.targetId);
              }}
              className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-[#FF5A5F]/10 hover:text-[#FF5A5F] text-xs font-semibold text-slate-700 transition-colors"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Shortest Path Chain Result */}
        {bridgeResult.pathFound ? (
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Sparkles className="w-4 h-4 text-[#FF5A5F]" />
                <span>Shortest Bridge Found</span>
              </div>
              <div className="flex items-center gap-3 text-xs font-mono text-slate-600 tabular-nums">
                <span>Hops: {bridgeResult.hops}</span>
                <span>·</span>
                <span>Visited: {bridgeResult.visitedCount} nodes</span>
              </div>
            </div>

            {/* Visual Node Chain */}
            <div className="flex flex-wrap items-center gap-2.5">
              {bridgeResult.pathNodes.map((nodeId, idx) => {
                const item = graph.itemNodes.get(nodeId);
                const isLast = idx === bridgeResult.pathNodes.length - 1;

                if (item) {
                  const fmt = getFormatColor(item.mediaType);
                  return (
                    <React.Fragment key={`${nodeId}-${idx}`}>
                      <button
                        type="button"
                        onClick={() => onSelectItem(item)}
                        className={`px-3.5 py-2 rounded-xl border bg-white hover:shadow-xs transition-all text-left ${fmt.border}`}
                      >
                        <p className={`text-[10px] font-bold uppercase ${fmt.text}`}>
                          {item.mediaType}
                        </p>
                        <p className="text-xs sm:text-sm font-bold text-slate-900">
                          {item.title}
                        </p>
                      </button>
                      {!isLast && <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />}
                    </React.Fragment>
                  );
                }

                return (
                  <React.Fragment key={`${nodeId}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => onExploreFeature(nodeId)}
                      className="px-3 py-2 rounded-xl bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#92400E] hover:bg-[#F59E0B]/25 transition-colors text-left"
                    >
                      <p className="text-[10px] font-mono uppercase opacity-75">
                        Feature Hub
                      </p>
                      <p className="text-xs sm:text-sm font-bold">
                        {cleanFeatureLabel(nodeId)}
                      </p>
                    </button>
                    {!isLast && <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />}
                  </React.Fragment>
                );
              })}
            </div>

            {/* Step-by-Step BFS Execution Trace Inspector */}
            <div className="pt-3 border-t border-slate-200/80 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <GitBranch className="w-3.5 h-3.5 text-[#FF5A5F]" />
                  <span>BFS Execution Trace Log</span>
                </h3>
                <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                  {bridgeResult.stepTraces.length} steps shown
                </span>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-60 overflow-y-auto">
                {bridgeResult.stepTraces.map((step) => (
                  <div
                    key={step.stepNumber}
                    className="px-3.5 py-2 flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums w-6 shrink-0 pt-0.5">
                        #{step.stepNumber}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded font-mono text-[10px] font-bold shrink-0 ${
                          step.nodeType === 'ITEM'
                            ? 'bg-slate-900 text-white'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {step.nodeType}
                      </span>
                      <span className="text-slate-700 leading-relaxed">
                        {step.explanation}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                      q={step.queueSize}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-6 text-center text-sm text-slate-600">
            No bipartite path found between these two titles.
          </div>
        )}
      </section>
    </div>
  );
};

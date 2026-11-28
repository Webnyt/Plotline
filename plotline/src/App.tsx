/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Home,
  Compass,
  MessageCircleQuestion,
  Bookmark,
  Sparkles,
  RotateCcw,
  LogIn,
  LogOut,
  LayoutGrid,
  SlidersHorizontal,
} from 'lucide-react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  MediaItem,
  MediaType,
  ItemStatus,
  CommunityAsk,
  CustomList,
  UserEdge,
  UserProfile,
  RecommendationCard,
} from './core/schema';
import { PlotlineGraph } from './core/graph';
import { getMuseSuggestionForAsk, getStarterPicks, getWatchNext, isMovie } from './core/recommender';
import { computeTasteDNA } from './core/analytics';
import { CATALOG_ITEMS } from './data/catalog';
import { DEMO_USERS, INITIAL_USER_EDGES, INITIAL_CUSTOM_LISTS } from './data/users';
import { INITIAL_ASKS } from './data/asks';
import { useAuth } from './contexts/AuthContext';
import {
  db,
  OperationType,
  handleFirestoreError,
  syncUserProfileToFirestore,
  syncUserEdgeToFirestore,
  syncCustomListToFirestore,
} from './lib/firebase';
import { VideoBoxHomeView } from './components/VideoBoxHomeView';
import { LibraryView, LibraryCategoryTab } from './components/LibraryView';
import { CategoriesView } from './components/CategoriesView';
import { AsksView } from './components/AsksView';
import { MyStuffView } from './components/MyStuffView';
import { TasteView } from './components/TasteView';
import { StarterPicksModal } from './components/StarterPicksModal';
import { HomeDiscovery } from './components/HomeDiscovery';
import { Logo } from './components/Logo';
import { SplashScreen } from './components/SplashScreen';
import { TasteQuizModal, TasteAnswers } from './components/TasteQuizModal';
import { ItemDetailModal } from './components/ItemDetailModal';
import { WatchModal } from './components/WatchModal';

type NavTab = 'for-you' | 'explore' | 'asks' | 'my-stuff' | 'taste';

const STORAGE_KEY = 'plotline_graph_state_v1';

interface PersistedState {
  activeUserId: string;
  edges: UserEdge[];
  asks: CommunityAsk[];
  customLists: Record<string, CustomList[]>;
}

function serializeEdges(graph: PlotlineGraph): UserEdge[] {
  const list: UserEdge[] = [];
  for (const userMap of graph.userEdges.values()) {
    for (const edge of userMap.values()) {
      list.push(edge);
    }
  }
  return list;
}

function loadInitialState(): {
  graph: PlotlineGraph;
  activeUserId: string;
  asks: CommunityAsk[];
  customLists: Record<string, CustomList[]>;
} {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: PersistedState = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.edges) && Array.isArray(parsed.asks)) {
        const seedTimestampMap = new Map(
          INITIAL_USER_EDGES.map((e) => [`${e.userId}::${e.itemId}`, e.updatedAt])
        );
        const hydratedEdges = parsed.edges.map((e) => ({
          ...e,
          updatedAt: e.updatedAt || seedTimestampMap.get(`${e.userId}::${e.itemId}`),
        }));
        return {
          graph: new PlotlineGraph(CATALOG_ITEMS, hydratedEdges),
          activeUserId: parsed.activeUserId || DEMO_USERS[0].userId,
          asks: parsed.asks,
          customLists: parsed.customLists || INITIAL_CUSTOM_LISTS,
        };
      }
    }
  } catch {
    // Fallback to seed state
  }
  return {
    graph: new PlotlineGraph(CATALOG_ITEMS, INITIAL_USER_EDGES),
    activeUserId: DEMO_USERS[0].userId,
    asks: INITIAL_ASKS,
    customLists: INITIAL_CUSTOM_LISTS,
  };
}

const NAV_ITEMS: { id: NavTab; label: string; Icon: React.FC<{ className?: string }> }[] = [
  { id: 'for-you', label: 'Home', Icon: Home },
  { id: 'explore', label: 'Explore', Icon: Compass },
  { id: 'asks', label: 'Asks', Icon: MessageCircleQuestion },
  { id: 'my-stuff', label: 'My Stuff', Icon: Bookmark },
  { id: 'taste', label: 'My Taste', Icon: Sparkles },
];

export default function App() {
  const {
    user,
    loading: authLoading,
    authError,
    signInWithGoogle,
    signOutUser,
    getFreshToken,
  } = useAuth();

  const [initial] = useState(() => loadInitialState());
  const [graph, setGraph] = useState<PlotlineGraph>(initial.graph);
  const [activeUserId, setActiveUserId] = useState<string>(initial.activeUserId);
  const [asks, setAsks] = useState<CommunityAsk[]>(initial.asks);
  const [customListsByUser, setCustomListsByUser] = useState<Record<string, CustomList[]>>(
    initial.customLists
  );

  const [activeTab, setActiveTab] = useState<NavTab>('for-you');
  const [selectedItem, setSelectedItem] = useState<MediaItem | null>(null);
  const [watchingItem, setWatchingItem] = useState<MediaItem | null>(null);

  const [libraryCategory, setLibraryCategory] = useState<LibraryCategoryTab>('ALL');
  const [exploreSubView, setExploreSubView] = useState<'library' | 'categories'>('library');
  const [pivotItemId, setPivotItemId] = useState<string | null>(null);
  const [activeFeatureKey, setActiveFeatureKey] = useState<string | null>(null);
  const [exploreQuery, setExploreQuery] = useState<string>('');
  const [tasteFocusItemId, setTasteFocusItemId] = useState<string | null>(null);
  // undefined = not loaded yet; null = signed-in user hasn't seen starter picks
  const [onboardedAt, setOnboardedAt] = useState<string | null | undefined>(undefined);
  const [starterPicks, setStarterPicks] = useState<RecommendationCard[] | null>(null);
  const autoStarterShownRef = React.useRef(false);
  const [quizOpen, setQuizOpen] = useState(false);
  const [starterFromAnswers, setStarterFromAnswers] = useState(false);

  // Splash: at least ~1.2s, and until sign-in state is known.
  const [splash, setSplash] = useState<'show' | 'leaving' | 'gone'>('show');
  const [splashMinDone, setSplashMinDone] = useState(false);
  const [splashMaxDone, setSplashMaxDone] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSplashMinDone(true), 1200);
    const cap = setTimeout(() => setSplashMaxDone(true), 4000); // never block longer
    return () => {
      clearTimeout(t);
      clearTimeout(cap);
    };
  }, []);
  useEffect(() => {
    if (splash !== 'show' || !splashMinDone || (authLoading && !splashMaxDone)) return;
    setSplash('leaving');
  }, [splash, splashMinDone, splashMaxDone, authLoading]);
  useEffect(() => {
    if (splash !== 'leaving') return;
    const t = setTimeout(() => setSplash('gone'), 320);
    return () => clearTimeout(t);
  }, [splash]);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (authError && !authError.includes('popup-closed-by-user')) {
      showToast(authError);
    }
  }, [authError, showToast]);

  // Build dynamic authenticated UserProfile when signed in with Google
  const authProfile: UserProfile | null = useMemo(() => {
    if (!user) return null;
    const name = user.displayName || user.email?.split('@')[0] || 'My Account';
    const initials =
      name
        .split(/\s+/)
        .map((p) => p[0]?.toUpperCase() || '')
        .join('')
        .slice(0, 2) || 'PL';
    const handle =
      '@' +
      (user.email?.split('@')[0] || name)
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '_')
        .slice(0, 18);

    return {
      userId: user.uid,
      name,
      handle,
      bio: 'Signed in with Google. Your watch history, likes and lists are saved to your account.',
      personaLabel: 'My Account',
      personaTagline: 'Synced · Google Account',
      avatarInitials: initials,
      avatarGradient: 'from-[#FF5A5F] to-[#F97316]',
      followers: '—',
      following: '—',
    };
  }, [user]);

  const allProfiles: UserProfile[] = useMemo(() => {
    return authProfile ? [authProfile, ...DEMO_USERS] : DEMO_USERS;
  }, [authProfile]);

  const isViewingAuthUser = Boolean(user && activeUserId === user.uid);

  // Switch automatically when auth state changes (sign-in / sign-out) without locking out demo persona switching
  const prevAuthUidRef = React.useRef<string | null>(null);
  useEffect(() => {
    const nextUid = user?.uid ?? null;
    if (nextUid !== prevAuthUidRef.current) {
      prevAuthUidRef.current = nextUid;
      if (nextUid) {
        setActiveUserId(nextUid);
      } else if (!DEMO_USERS.some((u) => u.userId === activeUserId)) {
        setActiveUserId(DEMO_USERS[0].userId);
      }
    }
  }, [user, activeUserId]);

  // Persist demo persona local state
  useEffect(() => {
    try {
      const payload: PersistedState = {
        activeUserId: DEMO_USERS.some((u) => u.userId === activeUserId)
          ? activeUserId
          : DEMO_USERS[0].userId,
        edges: serializeEdges(graph).filter((e) =>
          DEMO_USERS.some((u) => u.userId === e.userId)
        ),
        asks,
        customLists: customListsByUser,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }, [graph, activeUserId, asks, customListsByUser]);

  // Load Community Asks from Cloud SQL backend
  const fetchAsksFromBackend = useCallback(async () => {
    try {
      const token = user ? await getFreshToken() : null;
      const res = await fetch('/api/asks', {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.asks) && data.asks.length > 0) {
        setAsks(data.asks);
      }
    } catch {
      // Keep local seed if offline
    }
  }, [user, getFreshToken]);

  useEffect(() => {
    void fetchAsksFromBackend();
  }, [fetchAsksFromBackend]);

  // Load authenticated user's Cloud SQL state & attach Firestore real-time listeners
  useEffect(() => {
    if (authLoading || !user) return;

    let cancelled = false;

    const loadBackendMe = async () => {
      try {
        const token = await getFreshToken();
        if (!token || cancelled) return;

        const res = await fetch('/api/me', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;

        setOnboardedAt(data.user?.onboardedAt ?? null);
        const syncedGraph = new PlotlineGraph(CATALOG_ITEMS, []);
        if (Array.isArray(data.edges)) {
          for (const row of data.edges) {
            const edgeUpdatedAt = row.updatedAt
              ? new Date(row.updatedAt).toISOString()
              : undefined;
            syncedGraph.setUserEdge(user.uid, row.itemId, {
              status: (row.status as ItemStatus) || ItemStatus.NONE,
              isLiked: Boolean(row.isLiked),
              rating: row.rating ?? null,
              review: row.review ?? undefined,
              updatedAt: edgeUpdatedAt,
              watchProgress: Number(row.watchProgress) || 0,
              watchSeconds: Number(row.watchSeconds) || 0,
              lastWatchedAt: row.lastWatchedAt
                ? new Date(row.lastWatchedAt).toISOString()
                : undefined,
              skipped: Boolean(row.skipped),
            });
          }
          setGraph((prev) => {
            const next = prev.clone();
            for (const row of data.edges) {
              const edgeUpdatedAt = row.updatedAt
                ? new Date(row.updatedAt).toISOString()
                : undefined;
              next.setUserEdge(user.uid, row.itemId, {
                status: (row.status as ItemStatus) || ItemStatus.NONE,
                isLiked: Boolean(row.isLiked),
                rating: row.rating ?? null,
                review: row.review ?? undefined,
                updatedAt: edgeUpdatedAt,
                watchProgress: Number(row.watchProgress) || 0,
                watchSeconds: Number(row.watchSeconds) || 0,
                lastWatchedAt: row.lastWatchedAt
                  ? new Date(row.lastWatchedAt).toISOString()
                  : undefined,
                skipped: Boolean(row.skipped),
              });
            }
            return next;
          });
        }

        if (Array.isArray(data.customLists)) {
          setCustomListsByUser((prev) => ({
            ...prev,
            [user.uid]: data.customLists.map(
              (l: {
                id: number;
                name: string;
                description: string;
                itemIds: string[];
              }) => ({
                id: String(l.id),
                name: l.name,
                ownerName: user.displayName || 'Me',
                description: l.description || '',
                itemIds: Array.isArray(l.itemIds) ? l.itemIds : [],
              })
            ),
          }));
        }

        // Initial Firestore profile sync using freshly loaded edges
        const dna = computeTasteDNA(syncedGraph, user.uid);
        void syncUserProfileToFirestore({
          uid: user.uid,
          email: user.email || `${user.uid}@plotline.local`,
          displayName: user.displayName || 'Plotline Explorer',
          bio: 'Signed in with Google. Your watch history, likes and lists are saved to your account.',
          moviesPct: dna.mediaPercentages[MediaType.MOVIE],
          booksPct: dna.mediaPercentages[MediaType.BOOK],
          podcastsPct: dna.mediaPercentages[MediaType.PODCAST],
          totalInteractions: dna.totalInteractions,
        }).catch((err) => {
          console.warn('Firestore profile sync skipped:', err);
        });
      } catch (err) {
        console.error('Failed to sync authenticated user data:', err);
      }
    };

    void loadBackendMe();

    // Real-time Firestore listener on user's graphEdges (strictly gated on auth ready + uid)
    const edgesPath = `users/${user.uid}/graphEdges`;
    const edgesQuery = query(
      collection(db, 'users', user.uid, 'graphEdges'),
      where('uid', '==', user.uid)
    );

    const unsubEdges = onSnapshot(
      edgesQuery,
      (snapshot) => {
        if (cancelled || snapshot.empty) return;
        setGraph((prev) => {
          const next = prev.clone();
          snapshot.forEach((docSnap) => {
            const d = docSnap.data();
            if (typeof d.itemId === 'string') {
              const ts =
                d.updatedAt && typeof d.updatedAt.toDate === 'function'
                  ? d.updatedAt.toDate().toISOString()
                  : typeof d.updatedAt === 'string'
                  ? d.updatedAt
                  : undefined;
              next.setUserEdge(user.uid, d.itemId, {
                status: (d.status as ItemStatus) || ItemStatus.NONE,
                isLiked: Boolean(d.isLiked),
                rating: typeof d.rating === 'number' ? d.rating : null,
                review: typeof d.review === 'string' ? d.review : undefined,
                updatedAt: ts,
              });
            }
          });
          return next;
        });
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, edgesPath);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes('Quota exceeded')) {
            showToast('Firestore daily quota reached; changes continue saving to Cloud SQL.');
          }
        }
      }
    );

    return () => {
      cancelled = true;
      unsubEdges();
    };
  }, [authLoading, user, getFreshToken]);

  const activeUser =
    allProfiles.find((u) => u.userId === activeUserId) ?? allProfiles[0];
  const userLists = customListsByUser[activeUserId] ?? [];

  // Helper to persist edge mutation to Cloud SQL + Firestore when signed in
  const persistAuthenticatedEdge = useCallback(
    async (nextGraph: PlotlineGraph, itemId: string, watchSecondsDelta = 0) => {
      if (!user || activeUserId !== user.uid) return;
      const edge = nextGraph.getUserEdge(user.uid, itemId);
      if (!edge) return;

      const token = await getFreshToken();
      if (token) {
        fetch(`/api/me/edges/${encodeURIComponent(itemId)}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            status: edge.status,
            isLiked: edge.isLiked,
            rating: edge.rating,
            review: edge.review ?? null,
            watchProgress: Math.round(edge.watchProgress ?? 0),
            skipped: edge.skipped ?? false,
            ...(watchSecondsDelta > 0 ? { watchSecondsDelta: Math.round(watchSecondsDelta) } : {}),
          }),
        }).catch((err) => console.error('Cloud SQL edge sync failed:', err));
      }

      const dna = computeTasteDNA(nextGraph, user.uid);
      void syncUserEdgeToFirestore({
        uid: user.uid,
        itemId,
        status: edge.status,
        isLiked: edge.isLiked,
        rating: edge.rating,
        review: edge.review,
      }).catch((err) => {
        console.warn('Firestore edge sync skipped:', err);
      });
      void syncUserProfileToFirestore({
        uid: user.uid,
        email: user.email || `${user.uid}@plotline.local`,
        displayName: user.displayName || 'Plotline Explorer',
        bio: authProfile?.bio || '',
        moviesPct: dna.mediaPercentages[MediaType.MOVIE],
        booksPct: dna.mediaPercentages[MediaType.BOOK],
        podcastsPct: dna.mediaPercentages[MediaType.PODCAST],
        totalInteractions: dna.totalInteractions,
      }).catch((err) => {
        console.warn('Firestore profile sync skipped:', err);
      });
    },
    [user, activeUserId, getFreshToken, authProfile]
  );

  // Graph Mutation Handlers
  const handleToggleLike = (itemId: string) => {
    const next = graph.clone();
    const edge = next.toggleLike(activeUserId, itemId);
    setGraph(next);
    void persistAuthenticatedEdge(next, itemId);

    const item = next.itemNodes.get(itemId);
    if (item) {
      showToast(
        edge.isLiked
          ? `Liked "${item.title}". We'll suggest more like it`
          : `Removed your like from "${item.title}"`
      );
    }
  };

  const handleUpdateStatus = (itemId: string, status: ItemStatus) => {
    const next = graph.clone();
    next.updateUserStatus(activeUserId, itemId, status);
    setGraph(next);
    void persistAuthenticatedEdge(next, itemId);

    const item = next.itemNodes.get(itemId);
    if (item) {
      showToast(
        status === ItemStatus.NONE
          ? `Removed "${item.title}" from My Stuff`
          : `Updated "${item.title}" -> ${status}`
      );
    }
  };

  const handleCycleStatus = (itemId: string) => {
    const curr = graph.getUserEdge(activeUserId, itemId)?.status ?? ItemStatus.NONE;
    const order: ItemStatus[] = [
      ItemStatus.NONE,
      ItemStatus.WANT_TO_CONSUME,
      ItemStatus.IN_PROGRESS,
      ItemStatus.COMPLETED,
    ];
    const nextStatus = order[(order.indexOf(curr) + 1) % order.length];
    handleUpdateStatus(itemId, nextStatus);
  };

  const handleRate = (itemId: string, rating: number) => {
    const next = graph.clone();
    next.setRating(activeUserId, itemId, rating);
    setGraph(next);
    void persistAuthenticatedEdge(next, itemId);

    const item = next.itemNodes.get(itemId);
    if (item) {
      showToast(`Rated "${item.title}" ${rating}★`);
    }
  };

  // Watch Theater & Usage Tracking Handlers
  const graphRef = React.useRef(graph);
  graphRef.current = graph;

  const unsentSecondsRef = React.useRef(new Map<string, number>());

  const handleSetSkipped = useCallback(
    (itemId: string, skipped: boolean, quiet = false) => {
      const next = graphRef.current.clone();
      next.setSkipped(activeUserId, itemId, skipped);
      graphRef.current = next;
      setGraph(next);
      void persistAuthenticatedEdge(next, itemId);
      const item = next.itemNodes.get(itemId);
      if (item && !quiet) {
        showToast(
          skipped
            ? `Got it. We'll show fewer like "${item.title}"`
            : `"${item.title}" is back in your picks`
        );
      }
    },
    [activeUserId, persistAuthenticatedEdge, showToast]
  );

  const handleWatchItem = useCallback((item: MediaItem) => {
    setSelectedItem(null);
    setWatchingItem(item);
  }, []);

  const handleRecordWatchProgress = useCallback(
    (
      itemId: string,
      progressPct: number,
      deltaSeconds: number,
      markCompleted = false
    ) => {
      const prev = graphRef.current;
      const prevEdge = prev.getUserEdge(activeUserId, itemId);
      const prevStatus = prevEdge?.status ?? ItemStatus.NONE;
      const next = prev.clone();
      const updatedEdge = next.recordWatchUsage(
        activeUserId,
        itemId,
        progressPct,
        deltaSeconds,
        markCompleted
      );
      graphRef.current = next;
      setGraph(next);

      // Save to the server when something meaningful changed: status, a new
      // 10% step of progress, or "finished". Seconds are batched until then.
      const unsent = (unsentSecondsRef.current.get(itemId) ?? 0) + Math.max(0, deltaSeconds);
      const prevBucket = Math.floor((prevEdge?.watchProgress ?? 0) / 10);
      const nextBucket = Math.floor((updatedEdge.watchProgress ?? 0) / 10);
      if (prevStatus !== updatedEdge.status || markCompleted || nextBucket > prevBucket || unsent >= 120) {
        unsentSecondsRef.current.set(itemId, 0);
        void persistAuthenticatedEdge(next, itemId, unsent);
      } else {
        unsentSecondsRef.current.set(itemId, unsent);
      }
      if (markCompleted || (prevStatus !== ItemStatus.COMPLETED && updatedEdge.status === ItemStatus.COMPLETED)) {
        const item = next.itemNodes.get(itemId);
        if (item) {
          showToast(`Finished "${item.title}". Your next picks are updated`);
        }
      }
    },
    [activeUserId, persistAuthenticatedEdge, showToast]
  );

  const handleRecordWatchLinkClick = useCallback(
    (itemId: string) => {
      handleRecordWatchProgress(itemId, 25, 15, false);
      const item = graphRef.current.itemNodes.get(itemId);
      if (item) {
        showToast(`Opened watch link · Recorded usage for "${item.title}"`);
      }
    },
    [handleRecordWatchProgress, showToast]
  );

  // Zero Dead End Navigation Helpers
  const handleExploreFeature = (featureKey: string) => {
    setPivotItemId(null);
    setExploreQuery('');
    setActiveFeatureKey(featureKey);
    setExploreSubView('library');
    setActiveTab('explore');
  };

  const handleFindSimilar = (itemId: string) => {
    setActiveFeatureKey(null);
    setExploreQuery('');
    setPivotItemId(itemId);
    setExploreSubView('library');
    setActiveTab('explore');
  };

  const handleOpenSearch = (queryText: string) => {
    setPivotItemId(null);
    setActiveFeatureKey(null);
    setExploreQuery(queryText);
    setExploreSubView('library');
    setActiveTab('explore');
  };

  const handleInspectInGraph = (itemId: string) => {
    setTasteFocusItemId(itemId);
    setActiveTab('taste');
  };

  // Starter picks (new users) and "Up next" (based on what you finished)
  // No taste yet: ask the 3 questions first. Otherwise show more picks.
  const openStarterPicks = useCallback(() => {
    if (graphRef.current.getTasteSignals(activeUserId).length === 0) {
      setQuizOpen(true);
    } else {
      setStarterFromAnswers(false);
      setStarterPicks(getStarterPicks(graphRef.current, activeUserId, 8));
    }
  }, [activeUserId]);

  const quizOptions = useMemo(() => {
    const movies = CATALOG_ITEMS.filter(isMovie);
    const count = (key: 'genres' | 'moods') => {
      const m = new Map<string, number>();
      for (const it of movies) for (const v of it[key]) m.set(v, (m.get(v) ?? 0) + 1);
      return Array.from(m.entries())
        .filter(([, n]) => n >= 2)
        .sort((a, b) => b[1] - a[1])
        .map(([v]) => v);
    };
    const known = [
      'mov_matrix', 'mov_dark_knight', 'mov_inception', 'vb_avengers_endgame',
      'mov_john_wick', 'mov_interstellar', 'mov_parasite', 'mov_barbie',
      'mov_la_la_land', 'mov_dune', 'vb_hunger_games', 'mov_knivesout',
    ];
    const byId = new Map(movies.map((m) => [m.itemId, m]));
    return {
      genres: count('genres'),
      moods: count('moods').slice(0, 12),
      movies: known.map((id) => byId.get(id)).filter((m): m is MediaItem => Boolean(m)),
    };
  }, []);

  const handleQuizFinish = useCallback(
    (answers: TasteAnswers) => {
      setQuizOpen(false);
      // Movies they said they loved become LIKED edges (saved to the account).
      let next = graphRef.current;
      if (answers.lovedItemIds.length > 0) {
        next = graphRef.current.clone();
        for (const id of answers.lovedItemIds) {
          if (!next.getUserEdge(activeUserId, id)?.isLiked) next.toggleLike(activeUserId, id);
        }
        graphRef.current = next;
        setGraph(next);
        for (const id of answers.lovedItemIds) void persistAuthenticatedEdge(next, id);
      }
      setStarterFromAnswers(true);
      setStarterPicks(
        getStarterPicks(next, activeUserId, 8, { genres: answers.genres, moods: answers.moods })
      );
    },
    [activeUserId, persistAuthenticatedEdge]
  );

  const finishStarterPicks = useCallback(async () => {
    setStarterPicks(null);
    if (!user || onboardedAt) return;
    setOnboardedAt(new Date().toISOString());
    try {
      const token = await getFreshToken();
      if (token) {
        await fetch('/api/me/onboarding', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      }
    } catch (err) {
      console.warn('Could not save onboarding state:', err);
    }
  }, [user, onboardedAt, getFreshToken]);

  // Show starter picks once to a signed-in user who is brand new.
  useEffect(() => {
    if (!user || activeUserId !== user.uid || onboardedAt !== null) return;
    if (autoStarterShownRef.current) return;
    if (graph.hasAnyActivity(user.uid)) return;
    autoStarterShownRef.current = true;
    setQuizOpen(true);
  }, [user, activeUserId, onboardedAt, graph, openStarterPicks]);

  const watchNext = useMemo(() => getWatchNext(graph, activeUserId, 4), [graph, activeUserId]);

  // Trending: most-watched titles across all users this week (server).
  const [serverTrending, setServerTrending] = useState<Map<string, number>>(new Map());
  useEffect(() => {
    let cancelled = false;
    fetch('/api/trending')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data || !Array.isArray(data.trending)) return;
        setServerTrending(
          new Map(
            data.trending.map((t: { itemId: string; watchers: number }) => [t.itemId, Number(t.watchers) || 0])
          )
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeTab]);

  // Asks & Muse Handlers (persisting to Cloud SQL when authenticated)
  const handleUpvoteSuggestion = async (askId: string, suggestionId: string) => {
    let delta = 1;
    setAsks((prev) =>
      prev.map((ask) => {
        if (ask.id !== askId) return ask;
        return {
          ...ask,
          suggestions: ask.suggestions.map((sug) => {
            if (sug.id !== suggestionId) return sug;
            const nextUpvoted = !sug.upvotedByMe;
            delta = nextUpvoted ? 1 : -1;
            return {
              ...sug,
              upvotedByMe: nextUpvoted,
              upvotes: sug.upvotes + delta,
            };
          }),
        };
      })
    );

    if (user) {
      const numericId = Number(suggestionId);
      const token = await getFreshToken();
      if (token && Number.isInteger(numericId) && numericId > 0) {
        fetch(`/api/asks/${encodeURIComponent(askId)}/suggestions/${numericId}/upvote`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ delta }),
        }).catch((err) => console.error('Failed to persist upvote:', err));
      }
    }
  };

  const handleAskMuse = async (askId: string) => {
    const targetAsk = asks.find((a) => a.id === askId);
    if (!targetAsk) return;
    const match = getMuseSuggestionForAsk(graph, targetAsk);
    if (!match) {
      showToast('Muse found no remaining unmentioned titles for this Ask.');
      return;
    }

    setAsks((prev) =>
      prev.map((ask) => {
        if (ask.id !== askId) return ask;
        return {
          ...ask,
          suggestions: [
            {
              id: `sug_muse_${Date.now()}`,
              itemId: match.item.itemId,
              suggestedBy: 'Muse',
              isMuse: true,
              museReason: match.reason,
              upvotes: 1,
              upvotedByMe: true,
              commentText: 'Suggested by Muse',
            },
            ...ask.suggestions,
          ],
        };
      })
    );

    if (user) {
      const token = await getFreshToken();
      if (token) {
        fetch(`/api/asks/${encodeURIComponent(askId)}/suggestions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            itemId: match.item.itemId,
            isMuse: true,
            museReason: match.reason,
            commentText: 'Suggested by Muse',
          }),
        })
          .then(() => fetchAsksFromBackend())
          .catch((err) => console.error('Failed to persist Muse suggestion:', err));
      }
    }

    showToast(`Muse suggested "${match.item.title}" via graph neighbor traversal`);
  };

  const handleAddSuggestion = async (askId: string, itemId: string, note: string) => {
    setAsks((prev) =>
      prev.map((ask) => {
        if (ask.id !== askId) return ask;
        if (ask.suggestions.some((s) => s.itemId === itemId)) {
          showToast('That title is already suggested in this thread.');
          return ask;
        }
        return {
          ...ask,
          suggestions: [
            ...ask.suggestions,
            {
              id: `sug_${Date.now()}`,
              itemId,
              suggestedBy: activeUser.name,
              isMuse: false,
              upvotes: 1,
              upvotedByMe: true,
              commentText: note,
            },
          ],
        };
      })
    );

    if (user) {
      const token = await getFreshToken();
      if (token) {
        fetch(`/api/asks/${encodeURIComponent(askId)}/suggestions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            itemId,
            isMuse: false,
            commentText: note,
          }),
        })
          .then(() => fetchAsksFromBackend())
          .catch((err) => console.error('Failed to persist suggestion:', err));
      }
    }

    showToast('Added your suggestion to the Ask thread');
  };

  const handleAddComment = async (askId: string, text: string) => {
    setAsks((prev) =>
      prev.map((ask) => {
        if (ask.id !== askId) return ask;
        return {
          ...ask,
          comments: [
            ...ask.comments,
            {
              id: `c_${Date.now()}`,
              authorName: activeUser.name,
              authorInitials: activeUser.avatarInitials,
              text,
              timestamp: 'Just now',
            },
          ],
        };
      })
    );

    if (user) {
      const token = await getFreshToken();
      if (token) {
        fetch(`/api/asks/${encodeURIComponent(askId)}/comments`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ text }),
        }).catch((err) => console.error('Failed to persist comment:', err));
      }
    }
  };

  const handleCreateAsk = async (
    question: string,
    mediaFocus: MediaType | 'All',
    moodTags: string[]
  ) => {
    const clientAskId = `ask_${Date.now()}`;
    const newAsk: CommunityAsk = {
      id: clientAskId,
      authorName: activeUser.name,
      authorHandle: activeUser.handle,
      authorInitials: activeUser.avatarInitials,
      question,
      mediaFocus,
      genreTags: [],
      moodTags,
      votes: 1,
      views: 1,
      cardGradient: 'from-[#FF5A5F] via-[#F97316] to-[#B45309]',
      suggestions: [],
      comments: [],
    };
    setAsks((prev) => [newAsk, ...prev]);

    if (user) {
      const token = await getFreshToken();
      if (token) {
        fetch('/api/asks', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            clientAskId,
            question,
            mediaFocus,
            moodTags,
          }),
        }).catch((err) => console.error('Failed to persist ask:', err));
      }
    }

    showToast('Posted new Ask to Community');
  };

  // Custom Lists Handlers (syncing to Cloud SQL & Firestore for signed-in users)
  const handleCreateList = async (name: string, description: string) => {
    let listId = `list_${Date.now()}`;

    if (isViewingAuthUser && user) {
      const token = await getFreshToken();
      if (token) {
        try {
          const res = await fetch('/api/me/lists', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ name, description }),
          });
          if (res.ok) {
            const data = await res.json();
            if (data.list?.id) listId = String(data.list.id);
          }
        } catch (err) {
          console.error('Failed to create list in Cloud SQL:', err);
        }
      }

      void syncCustomListToFirestore({
        uid: user.uid,
        listId,
        name,
        description,
        itemIds: [],
      }).catch((err) => {
        console.warn('Firestore custom list sync skipped:', err);
      });
    }

    const newList: CustomList = {
      id: listId,
      name,
      ownerName: activeUser.name,
      description,
      itemIds: [],
    };
    setCustomListsByUser((prev) => ({
      ...prev,
      [activeUserId]: [newList, ...(prev[activeUserId] ?? [])],
    }));
    showToast(`Created list "${name}"`);
  };

  const handleToggleItemInCustomList = async (listId: string, itemId: string) => {
    const existingList = (customListsByUser[activeUserId] ?? []).find(
      (list) => list.id === listId
    );
    const updatedList: CustomList | null = existingList
      ? {
          ...existingList,
          itemIds: existingList.itemIds.includes(itemId)
            ? existingList.itemIds.filter((id) => id !== itemId)
            : [...existingList.itemIds, itemId],
        }
      : null;

    if (!updatedList) return;

    setCustomListsByUser((prev) => ({
      ...prev,
      [activeUserId]: (prev[activeUserId] ?? []).map((list) =>
        list.id === listId ? updatedList : list
      ),
    }));

    if (isViewingAuthUser && user) {
      const numericId = Number(listId);
      const token = await getFreshToken();
      if (token && Number.isInteger(numericId) && numericId > 0) {
        fetch(`/api/me/lists/${numericId}/toggle`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ itemId }),
        }).catch((err) => console.error('Failed to update list in Cloud SQL:', err));
      }

      void syncCustomListToFirestore({
        uid: user.uid,
        listId: updatedList.id,
        name: updatedList.name,
        description: updatedList.description,
        itemIds: updatedList.itemIds,
      }).catch((err) => {
        console.warn('Firestore custom list sync skipped:', err);
      });
    }
  };

  const handleGoogleSignIn = async () => {
    const signedIn = await signInWithGoogle();
    if (signedIn) {
      showToast(`Signed in as ${signedIn.displayName || signedIn.email}`);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setActiveUserId(DEMO_USERS[0].userId);
    showToast('Signed out to demo mode');
  };

  const handleResetDemoData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setGraph(new PlotlineGraph(CATALOG_ITEMS, INITIAL_USER_EDGES));
    setActiveUserId(user ? user.uid : DEMO_USERS[0].userId);
    setAsks(INITIAL_ASKS);
    setCustomListsByUser(INITIAL_CUSTOM_LISTS);
    showToast('Reset demo personas to clean state');
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      {/* ========================================================= */}
      {/* DESKTOP TOP BAR (Strict 3-Zone Contract)                  */}
      {/* ========================================================= */}
      <header className="hidden md:block sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('for-you')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#FF5A5F] rounded-lg"
          >
            <Logo size={34} textClassName="text-xl" />
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="flex items-center gap-7 text-sm font-semibold">
            {NAV_ITEMS.map(({ id, label }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`py-2 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#FF5A5F] text-slate-900'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary Account / Sign-in Control */}
          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('taste')}
                  className="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition-colors"
                >
                  <span className="w-5 h-5 rounded-full bg-[#FF5A5F] text-white text-[10px] font-bold flex items-center justify-center">
                    {authProfile?.avatarInitials}
                  </span>
                  <span className="max-w-[120px] truncate">{authProfile?.name}</span>
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  aria-label="Sign out"
                  className="h-9 px-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 text-xs font-semibold flex items-center gap-1 whitespace-nowrap transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="h-9 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
              >
                <LogIn className="w-3.5 h-3.5 text-[#FF5A5F]" />
                <span>Sign in with Google</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* ========================================================= */}
      {/* MOBILE COMPACT TOP BAR (<= 48px)                          */}
      {/* ========================================================= */}
      <header className="md:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 h-12 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setActiveTab('for-you')}
          className="flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <Logo size={28} textClassName="text-base" />
        </button>

        {user ? (
          <button
            type="button"
            onClick={handleSignOut}
            className="h-8 px-2.5 rounded-lg bg-slate-100 text-slate-800 text-xs font-semibold flex items-center gap-1.5"
          >
            <span className="max-w-[100px] truncate">{authProfile?.name}</span>
            <LogOut className="w-3 h-3" />
          </button>
        ) : (
          <button
            type="button"
            onClick={handleGoogleSignIn}
            className="h-8 px-3 rounded-lg bg-slate-900 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <LogIn className="w-3 h-3 text-[#FF5A5F]" />
            <span>Sign in</span>
          </button>
        )}
      </header>

      {/* ========================================================= */}
      {/* MAIN CONTENT VIEWPORT                                     */}
      {/* ========================================================= */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-7 pb-24 md:pb-12">
        {activeTab === 'for-you' && (
          <HomeDiscovery
            graph={graph}
            userId={activeUserId}
            serverTrending={serverTrending}
            onWatch={handleWatchItem}
            onSkip={(id) => handleSetSkipped(id, true)}
            onSelect={setSelectedItem}
            onExploreFeature={handleExploreFeature}
            onOpenStarterPicks={openStarterPicks}
          />
        )}

        {activeTab === 'for-you' && (
          <VideoBoxHomeView
            graph={graph}
            userId={activeUserId}
            userName={activeUser.name}
            onWatchItem={handleWatchItem}
            onSelectItem={setSelectedItem}
            onToggleLike={handleToggleLike}
            onUpdateStatus={handleUpdateStatus}
            onCycleStatus={handleCycleStatus}
            onExploreFeature={handleExploreFeature}
            onFindSimilar={handleFindSimilar}
            onInspectInGraph={handleInspectInGraph}
            onOpenSearch={handleOpenSearch}
            onOpenLibraryCategory={(cat) => {
              setLibraryCategory(cat);
              setPivotItemId(null);
              setActiveFeatureKey(null);
              setExploreSubView('library');
              setActiveTab('explore');
            }}
          />
        )}

        {activeTab === 'explore' && (
          <div className="space-y-5">
            {/* Explore Sub-View Switcher: Library Filter Matrix vs Visual Categories */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white rounded-2xl border border-slate-200 px-4 py-3">
              <div>
                <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
                  Explore Plotline
                </h1>
                <p className="text-xs text-slate-500">
                  Browse the multi-dimensional filter shelf or explore visual groups by genre, mood, and platform.
                </p>
              </div>
              <div
                role="tablist"
                aria-label="Explore view mode"
                className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200 self-start sm:self-auto"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={exploreSubView === 'library'}
                  onClick={() => setExploreSubView('library')}
                  className={`min-h-[36px] px-3.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
                    exploreSubView === 'library'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Library</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={exploreSubView === 'categories'}
                  onClick={() => setExploreSubView('categories')}
                  className={`min-h-[36px] px-3.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
                    exploreSubView === 'categories'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5 text-[#FF5A5F]" />
                  <span>Categories</span>
                </button>
              </div>
            </div>

            {exploreSubView === 'library' ? (
              <LibraryView
                graph={graph}
                userId={activeUserId}
                activeCategory={libraryCategory}
                pivotItemId={pivotItemId}
                activeFeatureKey={activeFeatureKey}
                initialQuery={exploreQuery}
                onSetCategory={setLibraryCategory}
                onSetPivotItem={setPivotItemId}
                onSetActiveFeature={setActiveFeatureKey}
                onSetQuery={setExploreQuery}
                onWatchItem={handleWatchItem}
                onSelectItem={setSelectedItem}
                onToggleLike={handleToggleLike}
                onCycleStatus={handleCycleStatus}
                onInspectInGraph={handleInspectInGraph}
              />
            ) : (
              <CategoriesView
                graph={graph}
                userId={activeUserId}
                onWatchItem={handleWatchItem}
                onSelectItem={setSelectedItem}
                onToggleLike={handleToggleLike}
                onCycleStatus={handleCycleStatus}
                onExploreFeature={handleExploreFeature}
                onOpenLibraryCategory={(cat) => {
                  setLibraryCategory(cat);
                  setPivotItemId(null);
                  setActiveFeatureKey(null);
                  setExploreQuery('');
                  setExploreSubView('library');
                }}
              />
            )}
          </div>
        )}

        {activeTab === 'asks' && (
          <AsksView
            graph={graph}
            userId={activeUserId}
            userName={activeUser.name}
            userInitials={activeUser.avatarInitials}
            asks={asks}
            onUpvoteSuggestion={handleUpvoteSuggestion}
            onAskMuse={handleAskMuse}
            onAddSuggestion={handleAddSuggestion}
            onAddComment={handleAddComment}
            onCreateAsk={handleCreateAsk}
            onSelectItem={setSelectedItem}
            onUpdateStatus={handleUpdateStatus}
            onRate={handleRate}
          />
        )}

        {activeTab === 'my-stuff' && (
          <MyStuffView
            graph={graph}
            userId={activeUserId}
            userName={activeUser.name}
            customLists={userLists}
            onSelectItem={setSelectedItem}
            onUpdateStatus={handleUpdateStatus}
            onToggleLike={handleToggleLike}
            onInspectInGraph={handleInspectInGraph}
            onCreateList={handleCreateList}
            onToggleItemInCustomList={handleToggleItemInCustomList}
            onWatchItem={handleWatchItem}
          />
        )}

        {activeTab === 'taste' && (
          <TasteView
            graph={graph}
            userId={activeUserId}
            userName={activeUser.name}
            focusItemId={tasteFocusItemId}
            onClearFocus={() => setTasteFocusItemId(null)}
            onWatch={handleWatchItem}
            onSkip={(id) => handleSetSkipped(id, true)}
            onUnskip={(id) => handleSetSkipped(id, false)}
            onSelect={setSelectedItem}
            onOpenStarterPicks={openStarterPicks}
            onExploreFeature={handleExploreFeature}
          />
        )}
      </main>

      {/* Quiet Editorial Footer (Desktop) */}
      <footer className="hidden md:block border-t border-slate-200 bg-white py-5">
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between text-xs text-slate-500">
          <span>
            Plotline · {CATALOG_ITEMS.length} titles · Picks that learn from what you watch
          </span>
          <div className="flex items-center gap-4">
            <select
              aria-label="Switch persona"
              value={activeUserId}
              onChange={(e) => {
                setActiveUserId(e.target.value);
                const u = allProfiles.find((x) => x.userId === e.target.value);
                if (u) showToast(`Switched profile to ${u.name}`);
              }}
              className="h-8 px-2.5 rounded-lg bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700"
            >
              {allProfiles.map((u) => (
                <option key={u.userId} value={u.userId}>
                  {u.name} · {u.personaLabel}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleResetDemoData}
              className="inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-[#FF5A5F] transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Demo State</span>
            </button>
          </div>
        </div>
      </footer>

      {/* ========================================================= */}
      {/* MOBILE BOTTOM 5-TAB BAR (56px, thumb-zone ergonomics)     */}
      {/* ========================================================= */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 h-14"
      >
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active ? 'text-[#FF5A5F]' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
                {label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Item Detail Modal */}
      {selectedItem && (
        <ItemDetailModal
          item={selectedItem}
          graph={graph}
          userId={activeUserId}
          onClose={() => setSelectedItem(null)}
          onToggleLike={handleToggleLike}
          onUpdateStatus={handleUpdateStatus}
          onRate={handleRate}
          onExploreFeature={handleExploreFeature}
          onFindSimilar={handleFindSimilar}
          onInspectInGraph={handleInspectInGraph}
          onSelectItem={setSelectedItem}
          onWatchItem={handleWatchItem}
          onRecordWatchLinkClick={handleRecordWatchLinkClick}
        />
      )}

      {/* Cinema Watch Theater Modal */}
      {watchingItem && (
        <WatchModal
          item={watchingItem}
          graph={graph}
          userId={activeUserId}
          onClose={() => setWatchingItem(null)}
          onRecordWatchProgress={handleRecordWatchProgress}
          onToggleLike={handleToggleLike}
          onRate={handleRate}
          onUpdateStatus={handleUpdateStatus}
          onFindSimilar={(itemId) => {
            setWatchingItem(null);
            handleFindSimilar(itemId);
          }}
          upNext={watchNext.filter((c) => c.item.itemId !== watchingItem.itemId)}
          onWatchNext={(item) => setWatchingItem(item)}
          onSkip={(id) => handleSetSkipped(id, true)}
        />
      )}

      {/* New-user taste questions, then starter picks */}
      {quizOpen && (
        <TasteQuizModal
          userName={activeUser.name}
          genreOptions={quizOptions.genres}
          moodOptions={quizOptions.moods}
          movieOptions={quizOptions.movies}
          onFinish={handleQuizFinish}
          onClose={() => {
            setQuizOpen(false);
            void finishStarterPicks();
          }}
        />
      )}

      {splash !== 'gone' && <SplashScreen leaving={splash === 'leaving'} />}

      {/* New-user starter picks */}
      {starterPicks && (
        <StarterPicksModal
          userName={activeUser.name}
          picks={starterPicks}
          fromAnswers={starterFromAnswers}
          onWatch={(item) => {
            void finishStarterPicks();
            handleWatchItem(item);
          }}
          onSkip={(id) => handleSetSkipped(id, true, true)}
          onDone={() => void finishStarterPicks()}
        />
      )}

      {/* Non-blocking Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-18 md:bottom-6 right-4 sm:right-6 z-50 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold shadow-lg border border-slate-800"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

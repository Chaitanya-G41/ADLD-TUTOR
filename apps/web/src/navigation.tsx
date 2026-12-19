import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { findTopic } from './content';

export interface RouteParent {
  to: string;
  label: string;
}

/**
 * Single source of truth for route hierarchy in the top-bar back button.
 * Top-level navigation destinations have `null` (except `/syllabus`, whose
 * Level 1 parent is `/` Overview).
 */
export const ROUTE_PARENT_DEFINITIONS: ReadonlyArray<{
  pattern: string;
  parent: RouteParent | null;
  match: (pathname: string) => boolean;
}> = [
  { pattern: '/', parent: null, match: (p) => p === '/' },
  {
    pattern: '/syllabus',
    parent: { to: '/', label: 'Overview' },
    match: (p) => p === '/syllabus',
  },
  {
    pattern: '/topic/:topicId',
    parent: { to: '/syllabus', label: 'Syllabus' },
    match: (p) => /^\/topics?\/[^/]+$/.test(p),
  },
  { pattern: '/lab', parent: null, match: (p) => p === '/lab' },
  {
    pattern: '/lab/:id',
    parent: { to: '/lab', label: 'Virtual lab' },
    match: (p) => p.startsWith('/lab/') && p.length > '/lab/'.length,
  },
  { pattern: '/practice', parent: null, match: (p) => p === '/practice' },
  { pattern: '/assignments', parent: null, match: (p) => p === '/assignments' },
  { pattern: '/announcements', parent: null, match: (p) => p === '/announcements' },
  { pattern: '/doubts', parent: null, match: (p) => p === '/doubts' },
  { pattern: '/prelab', parent: null, match: (p) => p === '/prelab' },
  { pattern: '/lab-notebook', parent: null, match: (p) => p === '/lab-notebook' },
  {
    pattern: '/login',
    parent: { to: '/', label: 'Overview' },
    match: (p) => p === '/login',
  },
  {
    pattern: '/onboarding',
    parent: { to: '/', label: 'Overview' },
    match: (p) => p === '/onboarding',
  },
  {
    pattern: '/account',
    parent: { to: '/', label: 'Overview' },
    match: (p) => p === '/account',
  },
  { pattern: '/faculty', parent: null, match: (p) => p === '/faculty' },
  {
    pattern: '/faculty/*',
    parent: { to: '/faculty', label: 'Faculty Home' },
    match: (p) => p.startsWith('/faculty/') && p.length > '/faculty/'.length,
  },
];

const FALLBACK_PARENT: RouteParent = { to: '/', label: 'Overview' };

export function normalizePathname(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  return pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
}

export function getRouteParent(pathname: string): RouteParent | null {
  const normalized = normalizePathname(pathname);
  const topic = normalized.match(/^\/topics?\/([^/]+)$/)?.[1];
  const unit = topic && findTopic(topic)?.unit;
  if (unit) return { to: '/syllabus?unit=U' + unit.unit, label: 'Unit ' + unit.unit };
  for (const entry of ROUTE_PARENT_DEFINITIONS) {
    if (entry.match(normalized)) {
      return entry.parent;
    }
  }
  return FALLBACK_PARENT;
}

export interface BackOverride {
  label: string;
  onBack: () => void;
}

interface BackOverrideContextValue {
  override: BackOverride | null;
  setOverride: (next: BackOverride | null) => void;
}

const BackOverrideContext = createContext<BackOverrideContextValue>({
  override: null,
  setOverride: () => {},
});

export function BackOverrideProvider({ children }: { children: ReactNode }) {
  const [override, setOverrideState] = useState<BackOverride | null>(null);

  const setOverride = useCallback((next: BackOverride | null) => {
    setOverrideState(next);
  }, []);

  const value = useMemo(() => ({ override, setOverride }), [override, setOverride]);

  return (
    <BackOverrideContext.Provider value={value}>
      {children}
    </BackOverrideContext.Provider>
  );
}

export function useBackOverrideState() {
  return useContext(BackOverrideContext).override;
}

export function useRegisterBackOverride(override: BackOverride | null) {
  const { setOverride } = useContext(BackOverrideContext);

  useEffect(() => {
    setOverride(override);
    return () => setOverride(null);
  }, [override, setOverride]);
}

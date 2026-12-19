import { useEffect, useState } from 'react';
import type { AuthSession } from '../types/domain';
import { apiFetch } from './http';

export interface Overview {
  resume?: { topic: string; step: string };
  status: Record<string, string>;
  mastery: Record<string, number>;
  due: { topic: string; due_at: string }[];
  assignments: { id: string; title: string; deadline: string }[];
  announcements: { id: string; title: string }[];
  notebook: string[];
  prelabs: number[];
  health?: Record<string, boolean>;
  queues?: Record<string, number>;
  sections?: string[];
}

export function useOverview(session: AuthSession | null) {
  const key = session && [session.userId, session.role, session.totpVerified].join('/');
  const [result, setResult] = useState<{ key: string; data?: Overview; error?: string }>();
  useEffect(() => {
    if (!key) {
      setResult(undefined);
      return;
    }
    const controller = new AbortController();
    apiFetch('/api/overview', { signal: controller.signal }).then(async response => {
      if (!response.ok) throw Error();
      const data: Overview = await response.json();
      if (!controller.signal.aborted) setResult({ key, data });
    }).catch(() => {
      if (!controller.signal.aborted) setResult({ key, error: 'Could not load your course data. Refresh to retry.' });
    });
    return () => controller.abort();
  }, [key]);
  return result?.key === key ? result : undefined;
}

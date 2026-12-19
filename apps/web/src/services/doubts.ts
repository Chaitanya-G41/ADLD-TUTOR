import type {
  AuthSession,
  DoubtReply,
  DoubtThread,
  SimulatorSnapshot,
  UserRole,
} from '../types/domain';
import { units } from '../content';
import { apiFetch, readApiError } from '../api/http';
import { refreshNotifications } from './notifications';

/**
 * In-memory session cache holding threads returned by the backend during the
 * current page session (populated via GET /api/doubts/threads,
 * GET /api/doubts/threads/{id}, or POST /api/doubts/threads).
 * Never persisted in localStorage as a substitute for backend storage.
 */
let sessionThreads: DoubtThread[] = [];

export interface SimilarDoubtMatch {
  id: string;
  title: string;
  topicId: string;
  solved: boolean;
}

export interface ModerationQueueItem {
  post_id: string;
  thread_id: string;
  body: string;
  off_track_count: number;
  hidden: boolean;
  created_at: string;
}

export interface DoubtThreadsFetchResult {
  threads: DoubtThread[];
  fromBackend: boolean;
  status: 'api' | 'unavailable' | 'unauthenticated' | 'error';
  error: string | null;
}

interface RawBackendPost {
  id: string;
  author: string;
  is_anonymous: boolean;
  body: string;
  verified: boolean;
  reactions: Record<string, number>;
  created_at: string;
}

interface RawBackendThread {
  id: string;
  topic: string;
  title: string;
  author: string;
  state: string;
  is_anonymous: boolean;
  what_i_tried: string;
  where_stuck: string;
  simulator_snapshot?: SimulatorSnapshot;
  solved_post_id?: string | null;
  helpful?: number;
  off_track?: number;
  created_at: string;
  posts: RawBackendPost[];
}

function unitForTopic(topicId: string): number {
  const found = units.find((u) => u.topics.some((t) => t.id === topicId));
  return found?.unit ?? 1;
}

function mapRawThread(raw: RawBackendThread): DoubtThread {
  const replies: DoubtReply[] = raw.posts.map(post => ({
    id: post.id, threadId: raw.id, authorLabel: post.author,
    authorRole: post.is_anonymous ? 'anonymous' : 'student',
    isAnonymous: post.is_anonymous, body: post.body, createdAt: post.created_at,
    helpfulCount: post.reactions.helpful, isVerified: post.verified,
    isSolution: raw.solved_post_id === post.id,
  }));
  return {
    id: raw.id, title: raw.title,
    description: raw.what_i_tried + '\n\nWhere I got stuck: ' + raw.where_stuck,
    unit: unitForTopic(raw.topic), topicId: raw.topic, authorLabel: raw.author,
    authorRole: raw.is_anonymous ? 'anonymous' : 'student', isAnonymous: raw.is_anonymous,
    createdAt: raw.created_at, updatedAt: replies.at(-1)?.createdAt ?? raw.created_at,
    solved: Boolean(raw.solved_post_id), helpfulCount: raw.helpful ?? 0,
    offTrackFlags: raw.off_track ?? 0, collapsedAsOffTrack: false,
    snapshot: raw.simulator_snapshot, replies,
  };
}

function upsertSessionThread(thread: DoubtThread): DoubtThread[] {
  const idx = sessionThreads.findIndex((t) => t.id === thread.id);
  if (idx === -1) {
    sessionThreads = [thread, ...sessionThreads];
  } else {
    sessionThreads = sessionThreads.map((t) => (t.id === thread.id ? thread : t));
  }
  return sessionThreads;
}

export function detectOffTopicNudge(title: string, description: string): string | null {
  const text = `${title} ${description}`.toLowerCase();
  const nonAdldKeywords = ['hostel', 'canteen', 'attendance', 'scholarship', 'exam fee'];
  if (nonAdldKeywords.some((kw) => text.includes(kw))) {
    return 'This looks like a general campus query. Doubt Hub is strictly for CS234AI ADLD & Computer Organization course doubts.';
  }
  return null;
}

export function findSimilarThreads(
  draftTitle: string,
  threads: DoubtThread[],
): DoubtThread[] {
  const words = draftTitle
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);
  if (words.length === 0) return [];
  return threads
    .filter((thread) => {
      const hay = `${thread.title} ${thread.description} ${thread.topicId}`.toLowerCase();
      return words.some((w) => hay.includes(w));
    })
    .slice(0, 4);
}

export async function searchSimilarDoubts(
  query: string,
  topicId?: string,
): Promise<SimilarDoubtMatch[]> {
  const q = query.trim();
  if (q.length < 3) return [];
  try {
    const params = new URLSearchParams({ q });
    if (topicId) params.set('topic', topicId);
    const res = await apiFetch(`/api/doubts/similar?${params.toString()}`);
    const ct = res.headers.get('content-type') ?? '';
    if (res.ok && ct.includes('application/json')) {
      const data = (await res.json()) as
        | { matches?: Array<{ id: string; title: string; topic?: string; topicId?: string; solved?: boolean }> }
        | Array<{ id: string; title: string; topic?: string; topicId?: string; solved?: boolean }>;
      const list = Array.isArray(data) ? data : (data.matches ?? []);
      return list.map((m) => ({
        id: m.id,
        title: m.title,
        topicId: m.topicId ?? m.topic ?? topicId ?? 'U1-SIGNED',
        solved: Boolean(m.solved),
      }));
    }
  } catch {
    // Ignore live search errors.
  }
  return [];
}

export async function validateImageAttachment(
  file: File,
): Promise<{ dataUrl?: string; name?: string; error?: string }> {
  const allowed = ['image/png', 'image/jpeg', 'image/webp'];
  if (!allowed.includes(file.type)) {
    return { error: 'Please select a PNG, JPG, or WebP image file.' };
  }
  if (file.size > 2 * 1024 * 1024) {
    return { error: 'Image must be 2 MB or smaller.' };
  }
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve({
        dataUrl: typeof reader.result === 'string' ? reader.result : undefined,
        name: file.name,
      });
    };
    reader.onerror = () => resolve({ error: 'Could not read image file.' });
    reader.readAsDataURL(file);
  });
}

export async function fetchDoubtThreadById(
  threadId: string,
): Promise<DoubtThread | null> {
  try {
    const res = await apiFetch(`/api/doubts/threads/${encodeURIComponent(threadId)}`);
    const ct = res.headers.get('content-type') ?? '';
    if (res.ok && ct.includes('application/json')) {
      const raw = (await res.json()) as RawBackendThread;
      const mapped = mapRawThread(raw);
      upsertSessionThread(mapped);
      return mapped;
    }
  } catch {
    // Thread unavailable or network error.
  }
  return null;
}

export async function fetchDoubtThreads(
  highlightedThreadId?: string | null,
): Promise<DoubtThreadsFetchResult> {
  if (highlightedThreadId) {
    await fetchDoubtThreadById(highlightedThreadId);
  }
  try {
    const res = await apiFetch('/api/doubts/threads');
    if (res.status === 401 || res.status === 403) {
      return {
        threads: [],
        fromBackend: false,
        status: 'unauthenticated',
        error: 'Sign in with your RVCE Google account to load Doubt Hub threads.',
      };
    }
    if (res.status === 404 || res.status === 501) {
      return {
        threads: [],
        fromBackend: false,
        status: 'unavailable',
        error:
          'Thread list feed endpoint (GET /api/doubts/threads) is not yet deployed on apps/api. You can post new threads or open an existing thread directly by ID.',
      };
    }
    const ct = res.headers.get('content-type') ?? '';
    if (res.ok && ct.includes('application/json')) {
      const payload = (await res.json()) as
        | { threads?: RawBackendThread[] }
        | RawBackendThread[];
      const rawList = Array.isArray(payload) ? payload : (payload.threads ?? []);
      const mapped = rawList.map(mapRawThread);
      sessionThreads = mapped;
      return { threads: mapped, fromBackend: true, status: 'api', error: null };
    }
    return {
      threads: [],
      fromBackend: false,
      status: 'error',
      error: await readApiError(res, `Failed to load doubt threads (${res.status}).`),
    };
  } catch (err) {
    return {
      threads: [],
      fromBackend: false,
      status: 'error',
      error: err instanceof Error ? err.message : 'Unable to reach /api/doubts/threads.',
    };
  }
}

export async function createDoubtThread(params: {
  title: string;
  description: string;
  whereStuck: string;
  unit: number;
  topicId: string;
  isAnonymous: boolean;
  imageDataUrl?: string;
  imageName?: string;
  snapshot?: SimulatorSnapshot | null;
  session: AuthSession | null;
}): Promise<DoubtThread> {
  const cleanTitle = params.title.trim();
  const cleanDesc = params.description.trim();

  let uploadedImageUrl: string | undefined;
  if (params.imageDataUrl) {
    const uploadRes = await apiFetch('/api/doubts/attachments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: params.imageName ?? 'attachment.png',
        data_url: params.imageDataUrl,
      }),
    });
    if (uploadRes.status === 404 || uploadRes.status === 501) {
      throw new Error(
        'Backend image upload endpoint (POST /api/doubts/attachments) is not yet deployed on apps/api. Clear the image attachment to submit your text/snapshot doubt.',
      );
    }
    if (!uploadRes.ok) {
      throw new Error(
        await readApiError(uploadRes, `Failed to upload attachment (${uploadRes.status}).`),
      );
    }
    const uploaded = (await uploadRes.json()) as { url?: string };
    uploadedImageUrl = uploaded.url;
  }

  const res = await apiFetch('/api/doubts/threads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      topic: params.topicId,
      title: cleanTitle,
      what_i_tried: cleanDesc,
      where_stuck: params.whereStuck.trim(),
      is_anonymous: params.isAnonymous,
      simulator_snapshot: params.snapshot ?? null,
    }),
  });

  if (!res.ok) {
    throw new Error(await readApiError(res, `Failed to create doubt thread (${res.status}).`));
  }

  const created = mapRawThread(await res.json());
  upsertSessionThread(created);
  refreshNotifications();
  return created;
}

export async function addDoubtReply(params: {
  threadId: string;
  body: string;
  isAnonymous: boolean;
  session: AuthSession | null;
}): Promise<DoubtThread[]> {
  const res = await apiFetch(
    `/api/doubts/threads/${encodeURIComponent(params.threadId)}/posts`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        body: params.body.trim(),
        is_anonymous: params.isAnonymous,
      }),
    },
  );
  if (!res.ok) {
    throw new Error(await readApiError(res, `Failed to post reply (${res.status}).`));
  }
  await fetchDoubtThreadById(params.threadId);
  refreshNotifications();
  return sessionThreads;
}

export async function toggleThreadReaction(threadId: string): Promise<DoubtThread[]> {
  const res = await apiFetch(`/api/doubts/threads/${encodeURIComponent(threadId)}/react`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: 'helpful' }),
  });
  if (!res.ok) {
    throw new Error(await readApiError(res, `Failed to record reaction (${res.status}).`));
  }
  await fetchDoubtThreadById(threadId);
  return sessionThreads;
}

export async function toggleReplyReaction(
  threadId: string,
  replyId: string,
): Promise<DoubtThread[]> {
  const res = await apiFetch(`/api/doubts/posts/${encodeURIComponent(replyId)}/react`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: 'helpful' }),
  });
  if (!res.ok) {
    throw new Error(await readApiError(res, `Failed to record reply reaction (${res.status}).`));
  }
  await fetchDoubtThreadById(threadId);
  return sessionThreads;
}

export async function markReplyAsSolution(
  threadId: string,
  replyId: string,
): Promise<DoubtThread[]> {
  const res = await apiFetch(
    `/api/doubts/threads/${encodeURIComponent(threadId)}/solve/${encodeURIComponent(replyId)}`,
    { method: 'POST' },
  );
  if (!res.ok) {
    throw new Error(await readApiError(res, `Failed to mark solution (${res.status}).`));
  }
  await fetchDoubtThreadById(threadId);
  refreshNotifications();
  return sessionThreads;
}

export async function toggleVerifyReply(
  threadId: string,
  replyId: string,
  _verifierRole: UserRole,
): Promise<DoubtThread[]> {
  const res = await apiFetch(`/api/doubts/posts/${encodeURIComponent(replyId)}/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  if (!res.ok) {
    throw new Error(await readApiError(res, `Failed to verify reply (${res.status}).`));
  }
  await fetchDoubtThreadById(threadId);
  refreshNotifications();
  return sessionThreads;
}

export async function flagThreadOffTrack(threadId: string): Promise<DoubtThread[]> {
  const res = await apiFetch(`/api/doubts/threads/${encodeURIComponent(threadId)}/react`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ kind: 'off_track' }),
  });
  if (!res.ok) {
    throw new Error(await readApiError(res, `Failed to flag thread (${res.status}).`));
  }
  await fetchDoubtThreadById(threadId);
  return sessionThreads;
}

export async function fetchModerationQueue(): Promise<ModerationQueueItem[]> {
  try {
    const res = await apiFetch('/api/moderation/queue');
    const ct = res.headers.get('content-type') ?? '';
    if (res.ok && ct.includes('application/json')) {
      const data = (await res.json()) as { items?: ModerationQueueItem[] } | ModerationQueueItem[];
      return Array.isArray(data) ? data : (data.items ?? []);
    }
  } catch {
    // Ignore when unauthenticated or endpoint unavailable.
  }
  return [];
}

export async function moderatePost(
  postId: string,
  action: 'hide' | 'restore',
  reason: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await apiFetch(`/api/moderation/posts/${encodeURIComponent(postId)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, reason }),
    });
    if (!res.ok) {
      return {
        ok: false,
        error: await readApiError(res, `Moderation action failed (${res.status}).`),
      };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error.' };
  }
}

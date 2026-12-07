import type {
  AuthSession,
  DoubtReply,
  DoubtThread,
  SimulatorSnapshot,
} from '../types/domain';
import { addLocalNotification } from './notifications';

const DOUBTS_KEY = 'adld_doubt_threads_v1';
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

const ADLD_KEYWORDS = [
  'bit', 'binary', 'hex', 'booth', 'adder', 'carry', '7483', '7447', '7400', '7408',
  '7432', '7476', '74192', 'flip', 'flop', 'latch', 'register', 'counter', 'ring',
  'johnson', 'k-map', 'kmap', 'karnaugh', 'quine', 'mccluskey', 'ieee', '754',
  'subnormal', 'overflow', 'signed', 'complement', 'mux', 'multiplexer', 'decoder',
  'encoder', 'comparator', 'fsm', 'mealy', 'moore', 'state', 'clock', 'cpu', 'isa',
  'alu', 'cache', 'memory', 'rom', 'ram', 'interrupt', 'dma', 'pipelining', 'arm',
  'x86', 'ttl', 'vcc', 'gnd', 'pin', 'truth', 'table', 'verilog', 'logic', 'gate',
  'viva', 'lab', 'experiment', 'cs234ai', 'adld', 'shift', 'division', 'multiply',
];

function readThreads(): DoubtThread[] {
  const raw = localStorage.getItem(DOUBTS_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as DoubtThread[];
  } catch {
    return [];
  }
}

function writeThreads(threads: DoubtThread[]): void {
  localStorage.setItem(DOUBTS_KEY, JSON.stringify(threads));
}

export function detectOffTopicNudge(title: string, description: string): string | null {
  const combined = `${title} ${description}`.trim().toLowerCase();
  if (combined.length < 16) return null;
  const hasDomainTerm = ADLD_KEYWORDS.some((kw) => combined.includes(kw));
  if (!hasDomainTerm) {
    return 'This post may be outside CS234AI (ADLD & Computer Organization). Add the relevant IC, unit, circuit, or topic detail so peers and TAs can help faster.';
  }
  return null;
}

export function findSimilarThreads(
  queryTitle: string,
  threads: DoubtThread[],
): DoubtThread[] {
  const tokens = queryTitle
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3);
  if (tokens.length === 0) return [];

  return threads
    .map((thread) => {
      const haystack = `${thread.title} ${thread.description} ${thread.topicId}`.toLowerCase();
      const hits = tokens.filter((tok) => haystack.includes(tok)).length;
      return { thread, hits };
    })
    .filter((entry) => entry.hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 3)
    .map((entry) => entry.thread);
}

export async function validateImageAttachment(
  file: File,
): Promise<{ dataUrl?: string; name?: string; error?: string }> {
  if (!file.type.startsWith('image/')) {
    return { error: 'Only image files (PNG, JPEG, WebP, GIF) are allowed.' };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { error: 'Image must be 2 MB or smaller.' };
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve({
        dataUrl: typeof reader.result === 'string' ? reader.result : undefined,
        name: file.name,
      });
    reader.onerror = () => resolve({ error: 'Could not read image file.' });
    reader.readAsDataURL(file);
  });
}

export async function fetchDoubtThreads(): Promise<{
  threads: DoubtThread[];
  fromBackend: boolean;
}> {
  try {
    const response = await fetch('/api/doubts', { credentials: 'include' });
    const contentType = response.headers.get('content-type') ?? '';
    if (response.ok && contentType.includes('application/json')) {
      const threads = (await response.json()) as DoubtThread[];
      return { threads, fromBackend: true };
    }
  } catch {
    // Doubt Hub backend endpoints live on Chaitanya's Phase 3 track.
  }

  return { threads: readThreads(), fromBackend: false };
}

export async function createDoubtThread(params: {
  title: string;
  description: string;
  unit: number;
  topicId: string;
  isAnonymous: boolean;
  imageDataUrl?: string;
  imageName?: string;
  snapshot?: SimulatorSnapshot | null;
  session: AuthSession | null;
}): Promise<DoubtThread> {
  const now = new Date().toISOString();
  // Strict privacy: anonymous posts never store or expose author identity in frontend payloads.
  const authorLabel = params.isAnonymous
    ? 'Anonymous Student'
    : params.session?.name || 'Student';
  const authorRole = params.isAnonymous
    ? 'anonymous'
    : params.session?.role ?? 'student';

  try {
    const response = await fetch('/api/doubts', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: params.title.trim(),
        description: params.description.trim(),
        unit: params.unit,
        topic_id: params.topicId,
        anonymous: params.isAnonymous,
        snapshot: params.snapshot ?? null,
      }),
    });
    const contentType = response.headers.get('content-type') ?? '';
    if (response.ok && contentType.includes('application/json')) {
      return (await response.json()) as DoubtThread;
    }
  } catch {
    // Fall back to local persistence while backend is pending.
  }

  const thread: DoubtThread = {
    id: `doubt-${Date.now()}`,
    title: params.title.trim(),
    description: params.description.trim(),
    unit: params.unit,
    topicId: params.topicId,
    authorLabel,
    authorRole,
    isAnonymous: params.isAnonymous,
    createdAt: now,
    updatedAt: now,
    solved: false,
    helpfulCount: 0,
    reactedByMe: false,
    offTrackFlags: 0,
    collapsedAsOffTrack: false,
    imageDataUrl: params.imageDataUrl,
    imageName: params.imageName,
    snapshot: params.snapshot ?? null,
    replies: [],
  };

  writeThreads([thread, ...readThreads()]);
  return thread;
}

export async function addDoubtReply(params: {
  threadId: string;
  body: string;
  isAnonymous: boolean;
  session: AuthSession | null;
}): Promise<DoubtThread[]> {
  const now = new Date().toISOString();
  const isPrivileged =
    !params.isAnonymous &&
    (params.session?.role === 'faculty' ||
      params.session?.role === 'ta' ||
      params.session?.role === 'admin');

  const reply: DoubtReply = {
    id: `reply-${Date.now()}`,
    threadId: params.threadId,
    authorLabel: params.isAnonymous
      ? 'Anonymous Student'
      : params.session?.name || 'Student',
    authorRole: params.isAnonymous ? 'anonymous' : params.session?.role ?? 'student',
    isAnonymous: params.isAnonymous,
    body: params.body.trim(),
    createdAt: now,
    helpfulCount: 0,
    reactedByMe: false,
    isVerified: isPrivileged,
    verifiedByRole:
      isPrivileged && params.session?.role === 'ta'
        ? 'ta'
        : isPrivileged
          ? 'faculty'
          : undefined,
    isSolution: false,
  };

  try {
    await fetch(`/api/doubts/${encodeURIComponent(params.threadId)}/replies`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: reply.body, anonymous: params.isAnonymous }),
    });
  } catch {
    // Local fallback below.
  }

  const next = readThreads().map((thread) =>
    thread.id === params.threadId
      ? { ...thread, updatedAt: now, replies: [...thread.replies, reply] }
      : thread,
  );
  writeThreads(next);

  const target = next.find((t) => t.id === params.threadId);
  if (target) {
    addLocalNotification({
      kind: reply.isVerified ? 'faculty-verified' : 'doubt-reply',
      title: reply.isVerified
        ? 'Verified answer posted'
        : 'New Doubt Hub reply',
      message: `${reply.authorLabel} replied on "${target.title}"`,
      targetRoute: `/doubts?thread=${encodeURIComponent(target.id)}`,
    });
  }

  return next;
}

export function toggleThreadReaction(threadId: string): DoubtThread[] {
  const next = readThreads().map((thread) => {
    if (thread.id !== threadId) return thread;
    const reacted = !thread.reactedByMe;
    return {
      ...thread,
      reactedByMe: reacted,
      helpfulCount: Math.max(0, thread.helpfulCount + (reacted ? 1 : -1)),
    };
  });
  writeThreads(next);
  return next;
}

export function toggleReplyReaction(threadId: string, replyId: string): DoubtThread[] {
  const next = readThreads().map((thread) => {
    if (thread.id !== threadId) return thread;
    return {
      ...thread,
      replies: thread.replies.map((reply) => {
        if (reply.id !== replyId) return reply;
        const reacted = !reply.reactedByMe;
        return {
          ...reply,
          reactedByMe: reacted,
          helpfulCount: Math.max(0, reply.helpfulCount + (reacted ? 1 : -1)),
        };
      }),
    };
  });
  writeThreads(next);
  return next;
}

export function markReplyAsSolution(threadId: string, replyId: string): DoubtThread[] {
  const next = readThreads().map((thread) => {
    if (thread.id !== threadId) return thread;
    const targetReply = thread.replies.find((r) => r.id === replyId);
    const nextSolved = targetReply ? !targetReply.isSolution : true;
    return {
      ...thread,
      solved: nextSolved,
      updatedAt: new Date().toISOString(),
      replies: thread.replies.map((reply) => ({
        ...reply,
        isSolution: reply.id === replyId ? nextSolved : false,
      })),
    };
  });
  writeThreads(next);
  return next;
}

export function toggleVerifyReply(
  threadId: string,
  replyId: string,
  role: 'faculty' | 'ta',
): DoubtThread[] {
  const next = readThreads().map((thread) => {
    if (thread.id !== threadId) return thread;
    return {
      ...thread,
      replies: thread.replies.map((reply) => {
        if (reply.id !== replyId) return reply;
        const nextVerified = !reply.isVerified;
        return {
          ...reply,
          isVerified: nextVerified,
          verifiedByRole: nextVerified ? role : undefined,
        };
      }),
    };
  });
  writeThreads(next);
  const target = next.find((t) => t.id === threadId);
  if (target) {
    addLocalNotification({
      kind: 'faculty-verified',
      title: 'Answer verified',
      message: `A ${role.toUpperCase()} verified a reply on "${target.title}"`,
      targetRoute: `/doubts?thread=${encodeURIComponent(target.id)}`,
    });
  }
  return next;
}

export function flagThreadOffTrack(threadId: string): DoubtThread[] {
  const next = readThreads().map((thread) => {
    if (thread.id !== threadId) return thread;
    const flags = thread.offTrackFlags + 1;
    return {
      ...thread,
      offTrackFlags: flags,
      collapsedAsOffTrack: flags >= 3,
    };
  });
  writeThreads(next);
  return next;
}

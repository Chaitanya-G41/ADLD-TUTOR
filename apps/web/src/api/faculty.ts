import type { VideoChapter, VideoQueueItem } from '../types/domain';

const QUEUE_KEY = 'adld_video_queue_preview_v1';

function readStoredQueue(): VideoQueueItem[] {
  const raw = localStorage.getItem(QUEUE_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as VideoQueueItem[];
  } catch {
    return [];
  }
}

function writeStoredQueue(items: VideoQueueItem[]): void {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
}

export function parseTimestampToSeconds(value: string): number | null {
  const match = value.trim().match(/^(\d{1,2}):([0-5]\d)$/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export async function fetchVideoQueue(): Promise<VideoQueueItem[]> {
  try {
    const response = await fetch('/api/faculty/videos', { credentials: 'include' });
    if (response.ok) {
      return (await response.json()) as VideoQueueItem[];
    }
  } catch {
    // Live RSS queue API is pending backend implementation.
  }
  return readStoredQueue();
}

export function getPublishedVideosForTopic(topicId: string): VideoQueueItem[] {
  return readStoredQueue().filter(
    (item) => item.status === 'published' && item.assignedTopicId === topicId,
  );
}

export function saveQueueItems(items: VideoQueueItem[]): void {
  writeStoredQueue(items);
}

export function createSampleDraftForUiTesting(): VideoQueueItem {
  const chapters: VideoChapter[] = [
    { time: '00:00', seconds: 0, label: 'Register state transition overview' },
    { time: '03:15', seconds: 195, label: 'Ring counter vs Johnson counter feedback' },
    { time: '07:40', seconds: 460, label: 'Unused states and clock-edge trace' },
  ];
  return {
    id: `sample-${Date.now()}`,
    sourceId: 'faculty-badari-nath',
    youtubeVideoId: null,
    title: 'Sample Review Item (UI Preview Only — Not Real RSS Data)',
    publishedAt: new Date().toISOString().slice(0, 10),
    suggestedTopicId: 'U2-REGISTERS',
    assignedTopicId: 'U2-REGISTERS',
    status: 'pending_review',
    chapters,
  };
}

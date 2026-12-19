import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  fetchVideoQueue,
  triggerYouTubeRssSync,
  updateFacultyVideoItem,
  type VideoQueueFetchResult,
} from '../../api/faculty';
import { FacultyRoleGate } from '../../components/faculty/FacultyRoleGate';
import { allTopics, youtubeSources } from '../../content';
import type { AuthSession, VideoQueueItem } from '../../types/domain';

export function YouTubeQueuePage({ session = null }: { session?: AuthSession | null }) {
  const [items, setItems] = useState<VideoQueueItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadStatus, setLoadStatus] = useState<VideoQueueFetchResult['status']>('api');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [newTime, setNewTime] = useState('04:15');
  const [newLabel, setNewLabel] = useState('');
  const [chapterError, setChapterError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function reloadQueue() {
    setLoading(true);
    setLoadError(null);
    const result = await fetchVideoQueue();
    setLoading(false);
    setItems(result.items);
    setLoadStatus(result.status);
    setLoadError(result.error);
    if (result.items.length > 0 && !selectedId) {
      setSelectedId(result.items[0].id);
    }
  }

  useEffect(() => {
    void reloadQueue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selected = items.find((item) => item.id === selectedId) ?? items[0] ?? null;

  async function handleRssSync() {
    setSyncing(true);
    setNotice(null);
    setLoadError(null);
    const res = await triggerYouTubeRssSync();
    setSyncing(false);
    if (!res.ok) {
      setLoadError(res.error ?? 'YouTube RSS sync failed.');
      return;
    }
    setNotice(`YouTube RSS sync completed (${res.imported ?? 0} feed item(s) imported).`);
    await reloadQueue();
  }

  async function persistPatch(
    id: string,
    patch: Partial<Pick<VideoQueueItem, 'assignedTopicId' | 'assignedTopicIds' | 'chapters' | 'status'>>,
    message: string,
  ) {
    setSaving(true);
    setChapterError(null);
    const res = await updateFacultyVideoItem(id, patch);
    setSaving(false);
    if (!res.ok) {
      setChapterError(res.error ?? 'Failed to save video changes to backend.');
      return;
    }
    if (res.item) {
      setItems((prev) => prev.map((item) => (item.id === id ? res.item! : item)));
    }
    setNotice(message);
  }

  function handleAddChapter() {
    if (!selected) return;
    const trimmed = newLabel.trim();
    const match = /^(\d{1,2}):(\d{2})$/.exec(newTime.trim());
    if (!match || Number(match[2]) >= 60 || !trimmed) {
      setChapterError('Enter a mm:ss timestamp and a non-empty chapter label.');
      return;
    }
    const seconds = Number(match[1]) * 60 + Number(match[2]);
    const nextChapters = [...selected.chapters, { time: newTime.trim(), seconds, label: trimmed }];
    setNewLabel('');
    void persistPatch(
      selected.id,
      { chapters: nextChapters },
      `Added chapter ${newTime.trim()} (${trimmed}).`,
    );
  }

  function handleRemoveChapter(index: number) {
    if (!selected) return;
    const nextChapters = selected.chapters.filter((_, idx) => idx !== index);
    void persistPatch(selected.id, { chapters: nextChapters }, 'Chapter removed.');
  }

  function handleUpdateChapterLabel(index: number, label: string) {
    if (!selected) return;
    const nextChapters = selected.chapters.map((ch, idx) => (idx === index ? { ...ch, label } : ch));
    void persistPatch(selected.id, { chapters: nextChapters }, 'Chapter label saved.');
  }

  return (
    <FacultyRoleGate session={session}>
      <div className="topic-meta">
        <span className="role-chip">Faculty Portal</span>
        <span className="badge">YouTube RSS Review Queue</span>
      </div>
      <h1 style={{ marginTop: 10 }}>Video Queue &amp; Topic Review</h1>
      <p>
        Faculty moderation queue for incoming YouTube RSS video drafts. Videos remain hidden from
        students until an instructor verifies the topic mapping and chapter timestamps.
      </p>

      <section className="card">
        <p className="eyebrow">CONFIGURED SEEDED SOURCES (content/seed/youtube-sources.json)</p>
        <div className="table-list">
          {youtubeSources.map((src) => (
            <div className="topic-item" key={src.id}>
              <div>
                <strong>{src.handle}</strong>{' '}
                <span className={`badge ${src.channel_id ? 'success' : 'warn'}`}>
                  {src.channel_id ? `channel_id: ${src.channel_id}` : 'channel_id pending verification'}
                </span>
                <p style={{ margin: '4px 0 0', fontSize: 13 }}>
                  Policy: {src.publication_policy} · Source URL: <span className="mono">{src.url}</span>
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="controls" style={{ marginTop: 14 }}>
          <button type="button" onClick={handleRssSync} disabled={syncing || loading}>
            {syncing ? 'Syncing RSS feeds...' : 'Sync YouTube RSS Feeds'}
          </button>
          <button type="button" className="secondary" onClick={reloadQueue} disabled={loading}>
            {loading ? 'Refreshing...' : 'Refresh Queue'}
          </button>
          <span className="badge neutral">{items.length} item(s) loaded</span>
        </div>

        {loadStatus === 'unavailable' && (
          <div className="notice warn" role="status" style={{ marginTop: 12 }}>
            <p>
              <strong>Backend endpoint not deployed:</strong> {loadError}
            </p>
            <p style={{ marginTop: 6, fontSize: 13 }}>
              Required backend &amp; faculty dependencies: verify official YouTube channel IDs in{' '}
              <code>content/seed/youtube-sources.json</code> and deploy{' '}
              <code>GET /api/faculty/videos</code>, <code>POST /api/faculty/videos/sync</code>,{' '}
              <code>PATCH /api/faculty/videos/&#123;id&#125;</code>, and{' '}
              <code>GET /api/videos?topic=</code> in <code>apps/api</code>.
            </p>
          </div>
        )}

        {loadStatus !== 'unavailable' && loadError && (
          <div className="notice danger" role="alert" style={{ marginTop: 12 }}>
            <p>{loadError}</p>
          </div>
        )}

        {notice && (
          <div className="notice success" role="status" style={{ marginTop: 12 }}>
            <p>{notice}</p>
          </div>
        )}
      </section>

      {loading ? (
        <section className="card">
          <p>Loading YouTube video review queue from backend...</p>
        </section>
      ) : items.length === 0 ? (
        <section className="card">
          <h2>Queue Empty</h2>
          <p>
            {loadStatus === 'api'
              ? 'No YouTube RSS video drafts are currently queued in the backend database.'
              : 'No queue items could be loaded from the backend API. Local preview drafts have been disabled so only real backend records appear here.'}
          </p>
        </section>
      ) : (
        <div className="split-grid">
          <section className="card" style={{ margin: 0 }}>
            <p className="eyebrow">INCOMING &amp; REVIEWED VIDEOS ({items.length})</p>
            <div className="table-list">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`chapter-btn ${selectedId === item.id ? 'active' : ''}`}
                  style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}
                  onClick={() => setSelectedId(item.id)}
                >
                  <div className="topic-meta">
                    <span
                      className={`badge ${
                        item.status === 'published'
                          ? 'success'
                          : item.status === 'rejected'
                            ? 'warn'
                            : 'neutral'
                      }`}
                    >
                      {item.status}
                    </span>
                    <span className="badge neutral">{item.assignedTopicId}</span>
                  </div>
                  <strong>{item.title}</strong>
                  <small>
                    {item.chapters.length} chapters · {item.publishedAt}
                  </small>
                </button>
              ))}
            </div>
          </section>

          {selected && (
            <section className="card" style={{ margin: 0 }}>
              <p className="eyebrow">REVIEW ITEM</p>
              <h2>{selected.title}</h2>

              <div className="table-list">
                <label className="field">
                  Syllabus topics (suggestion: {selected.suggestedTopicId || 'none'}, title match {Math.round(selected.confidence * 100)}%)
                  <select
                    disabled={saving}
                    multiple size={7} value={selected.assignedTopicIds}
                    onChange={(e) =>
                      void persistPatch(
                        selected.id,
                        { assignedTopicIds: Array.from(e.target.selectedOptions, option => option.value) },
                        'Topic mapping updated on backend.',
                      )
                    }
                  >
                    {allTopics.map((topic) => (
                      <option key={topic.id} value={topic.id}>
                        {topic.id} — {topic.title}
                      </option>
                    ))}
                  </select>
                </label>

                <div>
                  <h3 style={{ marginBottom: 8 }}>Chapter Timestamps</h3>
                  <div className="table-list">
                    {selected.chapters.map((chapter, idx) => (
                      <div className="controls" key={`${chapter.time}-${idx}`}>
                        <span className="badge neutral mono">{chapter.time}</span>
                        <input
                          type="text"
                          aria-label={`Chapter ${idx + 1} label`}
                          defaultValue={chapter.label}
                          onBlur={(e) => {
                            if (e.target.value !== chapter.label) {
                              handleUpdateChapterLabel(idx, e.target.value);
                            }
                          }}
                          style={{ flex: 1 }}
                        />
                        <button
                          type="button"
                          className="secondary"
                          disabled={saving}
                          onClick={() => handleRemoveChapter(idx)}
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="controls" style={{ marginTop: 12 }}>
                    <label className="field">
                      Time (mm:ss)
                      <input
                        type="text"
                        value={newTime}
                        onChange={(e) => setNewTime(e.target.value)}
                        style={{ minWidth: 100, width: 110 }}
                      />
                    </label>
                    <label className="field" style={{ flex: 1 }}>
                      Chapter label
                      <input
                        type="text"
                        placeholder="e.g. Booth recoding walkthrough"
                        value={newLabel}
                        onChange={(e) => setNewLabel(e.target.value)}
                      />
                    </label>
                    <button
                      type="button"
                      className="secondary"
                      disabled={saving}
                      onClick={handleAddChapter}
                    >
                      Add chapter
                    </button>
                  </div>

                  {chapterError && (
                    <div className="notice danger" role="alert">
                      <p>{chapterError}</p>
                    </div>
                  )}
                </div>

                <div className="controls" style={{ marginTop: 8 }}>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      void persistPatch(
                        selected.id,
                        { status: 'published' },
                        `Published to ${selected.assignedTopicIds.join(', ')}.`,
                      )
                    }
                  >
                    Approve &amp; Publish
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    disabled={saving}
                    onClick={() =>
                      void persistPatch(
                        selected.id,
                        { status: 'rejected' },
                        'Marked as rejected (hidden from students).',
                      )
                    }
                  >
                    Reject
                  </button>
                  {selected.status === 'published' && (
                    <Link className="button ghost" to={`/topic/${selected.assignedTopicId}?step=learn`}>
                      Preview on Topic Page
                    </Link>
                  )}
                </div>
              </div>
            </section>
          )}
        </div>
      )}
    </FacultyRoleGate>
  );
}

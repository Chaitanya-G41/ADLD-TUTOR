import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  createFacultyVideoItem,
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

  const [manualUrl, setManualUrl] = useState('');
  const [manualTitle, setManualTitle] = useState('');
  const [manualTopicId, setManualTopicId] = useState(allTopics[0]?.id ?? '');
  const [manualPublish, setManualPublish] = useState(true);
  const [addingManual, setAddingManual] = useState(false);

  const [newTime, setNewTime] = useState('04:15');
  const [newLabel, setNewLabel] = useState('');
  const [chapterError, setChapterError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending_review' | 'published'>('all');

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

  const pendingCount = items.filter((item) => item.status === 'pending_review').length;
  const publishedCount = items.filter((item) => item.status === 'published').length;
  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredItems = items.filter((item) => {
    if (statusFilter !== 'all' && item.status !== statusFilter) return false;
    if (!normalizedSearch) return true;
    const topicsText = effectiveTopics(item).join(' ').toLowerCase();
    return (
      item.title.toLowerCase().includes(normalizedSearch) ||
      topicsText.includes(normalizedSearch)
    );
  });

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
    setNotice(`YouTube RSS sync completed (${res.imported ?? 0} new feed item(s) imported).`);
    await reloadQueue();
  }

  async function handleAddManualVideo(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    setLoadError(null);
    setAddingManual(true);
    const res = await createFacultyVideoItem({
      urlOrId: manualUrl.trim(),
      title: manualTitle.trim(),
      assignedTopicIds: manualTopicId ? [manualTopicId] : [],
      publish: manualPublish,
    });
    setAddingManual(false);
    if (!res.ok || !res.item) {
      setLoadError(res.error ?? 'Could not add video.');
      return;
    }
    setManualUrl('');
    setManualTitle('');
    setItems((prev) => [res.item!, ...prev.filter((item) => item.id !== res.item!.id)]);
    setSelectedId(res.item.id);
    setNotice(
      res.item.status === 'published'
        ? `Added & published "${res.item.title}" to ${res.item.assignedTopicId}.`
        : `Added "${res.item.title}" to the review queue.`,
    );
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

  function effectiveTopics(item: VideoQueueItem): string[] {
    if (item.assignedTopicIds.length > 0) return item.assignedTopicIds;
    if (item.assignedTopicId) return [item.assignedTopicId];
    if (item.suggestedTopicId) return [item.suggestedTopicId];
    return [];
  }

  function handleToggleTopic(topicId: string) {
    if (!selected) return;
    const current = effectiveTopics(selected);
    const exists = current.includes(topicId);
    const next = exists ? current.filter((id) => id !== topicId) : [...current, topicId];
    if (next.length === 0) {
      setChapterError('At least one syllabus topic must stay selected.');
      return;
    }
    void persistPatch(selected.id, { assignedTopicIds: next }, 'Topic mapping updated.');
  }

  function handlePrimaryTopicChange(topicId: string) {
    if (!selected || !topicId) return;
    const current = effectiveTopics(selected).filter((id) => id !== topicId);
    const next = [topicId, ...current];
    void persistPatch(selected.id, { assignedTopicIds: next }, `Mapped to ${next.join(', ')}.`);
  }

  function handlePublishSelected() {
    if (!selected) return;
    const topics = effectiveTopics(selected);
    if (topics.length === 0) {
      setChapterError('Select a syllabus topic above before publishing.');
      return;
    }
    void persistPatch(
      selected.id,
      { assignedTopicIds: topics, status: 'published' },
      `Published "${selected.title}" to ${topics.join(', ')}.`,
    );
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
      </div>
      <h1 style={{ marginTop: 10 }}>Video Queue &amp; Topic Review</h1>
      <p>
        Faculty moderation queue for incoming YouTube RSS video drafts and direct lecture links.
        Videos remain hidden from students until an instructor confirms the topic mapping and
        publishes them.
      </p>

      <section className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <p className="eyebrow" style={{ margin: '0 0 6px' }}>YOUTUBE CHANNEL SYNC</p>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {youtubeSources.map((src) => (
                <a
                  key={src.id}
                  href={src.url}
                  target="_blank"
                  rel="noreferrer"
                  style={{ fontWeight: 700, color: 'inherit', textDecoration: 'none' }}
                >
                  {src.handle}
                </a>
              ))}
              <span className="badge neutral">{items.length} item(s) loaded</span>
            </div>
          </div>

          <div className="controls" style={{ margin: 0 }}>
            <button type="button" onClick={handleRssSync} disabled={syncing || loading}>
              {syncing ? 'Syncing RSS feeds...' : 'Sync YouTube RSS Feeds'}
            </button>
            <button type="button" className="secondary" onClick={reloadQueue} disabled={loading}>
              {loading ? 'Refreshing...' : 'Refresh Queue'}
            </button>
          </div>
        </div>

        <hr style={{ margin: '18px 0', border: 0, borderTop: '1px solid var(--border)' }} />

        <form onSubmit={handleAddManualVideo} className="table-list">
          <p className="eyebrow" style={{ margin: 0 }}>ADD ANY YOUTUBE VIDEO DIRECTLY</p>
          <div className="queue-direct-add-grid">
            <label className="field">
              YouTube URL or Video ID
              <input
                type="text"
                required
                placeholder="https://www.youtube.com/watch?v=... or 11-char ID"
                value={manualUrl}
                onChange={(e) => setManualUrl(e.target.value)}
              />
            </label>
            <label className="field">
              Lecture Title
              <input
                type="text"
                required
                placeholder="e.g. Booth Multiplication Walkthrough"
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
              />
            </label>
            <label className="field">
              Syllabus Topic
              <select value={manualTopicId} onChange={(e) => setManualTopicId(e.target.value)}>
                {allTopics.map((topic) => (
                  <option key={topic.id} value={topic.id}>
                    {topic.id} — {topic.title}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" disabled={addingManual}>
              {addingManual ? 'Adding video...' : 'Add Video'}
            </button>
          </div>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={manualPublish}
              onChange={(e) => setManualPublish(e.target.checked)}
            />
            <span>Publish immediately to topic Learn tab</span>
          </label>
        </form>

        {loadStatus === 'unavailable' && (
          <div className="notice warn" role="status" style={{ marginTop: 12 }}>
            <p>
              <strong>Backend endpoint not deployed:</strong> {loadError}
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
            No YouTube RSS video drafts are currently queued. Click <strong>Sync YouTube RSS Feeds</strong>{' '}
            above or paste a YouTube video link in <strong>Add Any YouTube Video Directly</strong>.
          </p>
        </section>
      ) : (
        <div className="queue-split-grid">
          <section className="card" style={{ margin: 0 }}>
            <p className="eyebrow">INCOMING &amp; REVIEWED VIDEOS ({filteredItems.length})</p>

            <div style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
              <input
                type="search"
                aria-label="Search videos by title or topic code"
                placeholder="Search videos by title or topic code..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`filter-pill ${statusFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setStatusFilter('all')}
                >
                  All ({items.length})
                </button>
                <button
                  type="button"
                  className={`filter-pill ${statusFilter === 'pending_review' ? 'active' : ''}`}
                  onClick={() => setStatusFilter('pending_review')}
                >
                  Pending review ({pendingCount})
                </button>
                <button
                  type="button"
                  className={`filter-pill ${statusFilter === 'published' ? 'active' : ''}`}
                  onClick={() => setStatusFilter('published')}
                >
                  Published ({publishedCount})
                </button>
              </div>
            </div>

            {filteredItems.length === 0 ? (
              <p style={{ margin: '8px 0 0', fontSize: 14 }}>
                No videos match the current filter.
              </p>
            ) : (
              <div className="queue-scroll-list">
                {filteredItems.map((item) => {
                  const badgeTopics = effectiveTopics(item);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`chapter-btn queue-item-btn ${selected?.id === item.id ? 'active' : ''}`}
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
                        <span className="badge neutral">
                          {badgeTopics.length > 0 ? badgeTopics.join(', ') : 'Unassigned'}
                        </span>
                      </div>
                      <strong>{item.title}</strong>
                      <small>
                        {item.chapters.length} chapters · {item.publishedAt}
                      </small>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {selected && (
            <section className="card queue-review-sticky" style={{ margin: 0 }}>
              <p className="eyebrow">REVIEW ITEM</p>
              <h2>{selected.title}</h2>

              <div className="table-list">
                <label className="field">
                  Primary syllabus topic (suggestion: {selected.suggestedTopicId || 'none'}, title match{' '}
                  {Math.round(selected.confidence * 100)}%)
                  <select
                    disabled={saving}
                    value={effectiveTopics(selected)[0] ?? ''}
                    onChange={(e) => handlePrimaryTopicChange(e.target.value)}
                  >
                    <option value="">Select a syllabus topic...</option>
                    {allTopics.map((topic) => (
                      <option key={topic.id} value={topic.id}>
                        {topic.id} — {topic.title}
                      </option>
                    ))}
                  </select>
                </label>

                <details>
                  <summary style={{ cursor: 'pointer', fontSize: 14 }}>
                    Assign to additional topics ({effectiveTopics(selected).length} selected)
                  </summary>
                  <div className="controls" style={{ flexWrap: 'wrap', marginTop: 10, gap: 6 }}>
                    {allTopics.map((topic) => {
                      const active = effectiveTopics(selected).includes(topic.id);
                      return (
                        <button
                          key={topic.id}
                          type="button"
                          disabled={saving}
                          className={active ? '' : 'secondary'}
                          style={{ padding: '4px 10px', fontSize: 12 }}
                          onClick={() => handleToggleTopic(topic.id)}
                        >
                          {topic.id}
                        </button>
                      );
                    })}
                  </div>
                </details>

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
                </div>

                {chapterError && (
                  <div className="notice danger" role="alert">
                    <p>{chapterError}</p>
                  </div>
                )}

                <div className="controls" style={{ marginTop: 8 }}>
                  <button type="button" disabled={saving} onClick={handlePublishSelected}>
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
                  {selected.status === 'published' && selected.assignedTopicId && (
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

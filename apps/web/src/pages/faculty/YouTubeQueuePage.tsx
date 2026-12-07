import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  createSampleDraftForUiTesting,
  fetchVideoQueue,
  parseTimestampToSeconds,
  saveQueueItems,
} from '../../api/faculty';
import { allTopics, youtubeSources } from '../../content';
import type { VideoChapter, VideoQueueItem } from '../../types/domain';

export function YouTubeQueuePage() {
  const [items, setItems] = useState<VideoQueueItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newTime, setNewTime] = useState('00:00');
  const [newLabel, setNewLabel] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [chapterError, setChapterError] = useState<string | null>(null);

  useEffect(() => {
    fetchVideoQueue().then((loaded) => {
      setItems(loaded);
      if (loaded.length > 0) {
        setSelectedId(loaded[0].id);
      }
    });
  }, []);

  const selected = items.find((item) => item.id === selectedId) ?? null;

  function persist(next: VideoQueueItem[], message?: string) {
    setItems(next);
    saveQueueItems(next);
    if (message) setStatusMessage(message);
  }

  function handleAddSample() {
    const sample = createSampleDraftForUiTesting();
    const next = [sample, ...items];
    persist(next, 'Added a local UI preview item. Real RSS items will come from the API worker.');
    setSelectedId(sample.id);
  }

  function updateItem(id: string, patch: Partial<VideoQueueItem>, message?: string) {
    const next = items.map((item) => (item.id === id ? { ...item, ...patch } : item));
    persist(next, message);
  }

  function handleAddChapter() {
    if (!selected) return;
    setChapterError(null);
    const seconds = parseTimestampToSeconds(newTime);
    if (seconds === null) {
      setChapterError('Use mm:ss format (for example, 03:15).');
      return;
    }
    if (!newLabel.trim()) {
      setChapterError('Enter a short chapter label.');
      return;
    }

    const updatedChapters: VideoChapter[] = [
      ...selected.chapters,
      { time: newTime.trim(), seconds, label: newLabel.trim() },
    ].sort((a, b) => a.seconds - b.seconds);

    updateItem(selected.id, { chapters: updatedChapters }, 'Chapter timestamp added.');
    setNewTime('00:00');
    setNewLabel('');
  }

  function handleRemoveChapter(index: number) {
    if (!selected) return;
    const updatedChapters = selected.chapters.filter((_, idx) => idx !== index);
    updateItem(selected.id, { chapters: updatedChapters }, 'Chapter timestamp removed.');
  }

  function handleUpdateChapterLabel(index: number, label: string) {
    if (!selected) return;
    const updatedChapters = selected.chapters.map((chapter, idx) =>
      idx === index ? { ...chapter, label } : chapter,
    );
    updateItem(selected.id, { chapters: updatedChapters });
  }

  return (
    <>
      <div className="topic-meta">
        <span className="role-chip">Faculty Portal</span>
        <span className="badge">YouTube Review Queue</span>
      </div>
      <h1 style={{ marginTop: 10 }}>YouTube RSS Review Queue</h1>
      <p>
        Videos from configured channels never publish automatically. Verify the topic mapping
        and chapter timestamps before making a video visible on student Topic Pages.
      </p>

      <section className="card">
        <div className="controls" style={{ justifyContent: 'space-between' }}>
          <div>
            <strong>Source:</strong> {youtubeSources[0]?.handle ?? '@drkbadarinath4636'} (
            {youtubeSources[0]?.status ?? 'pending_verification'})
          </div>
          <button type="button" className="secondary" onClick={handleAddSample}>
            + Load UI sample review item
          </button>
        </div>

        {statusMessage && (
          <div className="notice success" role="status">
            <p>{statusMessage}</p>
          </div>
        )}
      </section>

      {items.length === 0 ? (
        <section className="card">
          <h2>Queue is empty</h2>
          <p>
            No RSS feed items have been synced yet (channel ID resolution and RSS worker live
            on Chaitanya&apos;s backend track). Click{' '}
            <strong>+ Load UI sample review item</strong> above to test topic assignment,
            chapter editing, and publishing into a student Topic Page.
          </p>
        </section>
      ) : (
        <div className="split-grid">
          <section className="card" style={{ margin: 0 }}>
            <p className="eyebrow">INCOMING & REVIEWED VIDEOS ({items.length})</p>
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
                  <small>{item.chapters.length} chapters · {item.publishedAt}</small>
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
                  Assigned Syllabus Topic (suggested: {selected.suggestedTopicId})
                  <select
                    value={selected.assignedTopicId}
                    onChange={(e) =>
                      updateItem(
                        selected.id,
                        { assignedTopicId: e.target.value },
                        'Topic mapping updated.',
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
                          value={chapter.label}
                          onChange={(e) => handleUpdateChapterLabel(idx, e.target.value)}
                          style={{ flex: 1 }}
                        />
                        <button
                          type="button"
                          className="secondary"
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
                    <button type="button" className="secondary" onClick={handleAddChapter}>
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
                    onClick={() =>
                      updateItem(
                        selected.id,
                        { status: 'published' },
                        `Published to ${selected.assignedTopicId}.`,
                      )
                    }
                  >
                    Approve & Publish
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() =>
                      updateItem(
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
    </>
  );
}

import { useEffect, useState, type FormEvent } from 'react';
import { FacultyRoleGate } from '../../components/faculty/FacultyRoleGate';
import { fetchAnnouncements, saveAnnouncement } from '../../services/announcements';
import type {
  AnnouncementItem,
  AnnouncementPriority,
  AuthSession,
} from '../../types/domain';
import {
  formatLocalDateTime,
  localInputToIso,
  parseTimestamp,
  toLocalDateTimeInput,
} from '../../utils/dateTime';

function makeBlankAnnouncement(session: AuthSession | null): AnnouncementItem {
  const now = new Date();
  return {
    id: `ann-${Date.now()}`,
    title: '',
    message: '',
    targetAudience: 'All CS234AI',
    priority: 'normal',
    publishAt: toLocalDateTimeInput(now),
    status: 'published',
    createdBy: session?.name ?? 'Faculty',
    createdAt: now.toISOString(),
  };
}

export function FacultyAnnouncementsPage({ session }: { session: AuthSession | null }) {
  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [draft, setDraft] = useState<AnnouncementItem>(() =>
    makeBlankAnnouncement(session),
  );
  const [publishAtEdited, setPublishAtEdited] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    fetchAnnouncements().then((res) => {
      setItems(res.items);
      if (res.error) setMessage(res.error);
    });
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (!draft.title.trim() || !draft.message.trim()) return;
    const nowIso = new Date().toISOString();
    const publishAtIso =
      draft.status === 'published' && !publishAtEdited
        ? nowIso
        : localInputToIso(draft.publishAt);
    const res = await saveAnnouncement(
      {
        ...draft,
        title: draft.title.trim(),
        message: draft.message.trim(),
        publishAt: publishAtIso,
        createdAt: draft.createdAt || nowIso,
      },
      items,
    );
    if (!res.ok) {
      setMessage(res.error ?? 'Failed to save announcement on backend.');
      return;
    }
    setItems(res.items);
    setMessage(`Announcement "${draft.title}" saved (${draft.status}).`);
    setDraft(makeBlankAnnouncement(session));
    setPublishAtEdited(false);
  }

  return (
    <FacultyRoleGate session={session}>
      <div className="topic-meta">
        <span className="role-chip">Faculty Portal</span>
      </div>
      <h1 style={{ marginTop: 10 }}>Announcements Manager</h1>
      <p>
        Publish course updates immediately or schedule them for specific departments or
        lab batches. Published announcements notify students via the header Notification
        Bell.
      </p>

      <div className="split-grid">
        <section className="card" style={{ margin: 0 }}>
          <p className="eyebrow">COMPOSE ANNOUNCEMENT</p>
          <form onSubmit={handleSubmit} className="table-list">
            <label className="field">
              Title
              <input
                type="text"
                required
                placeholder="e.g. Lab 6 Pre-Lab Passport due Friday"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
            </label>

            <label className="field">
              Message
              <textarea
                rows={4}
                required
                placeholder="Write clear instructions for students..."
                value={draft.message}
                onChange={(e) => setDraft({ ...draft, message: e.target.value })}
              />
            </label>

            <div className="controls">
              <label className="field">
                Target Audience
                <select
                  value={draft.targetAudience}
                  onChange={(e) =>
                    setDraft({ ...draft, targetAudience: e.target.value })
                  }
                >
                  <option value="All CS234AI">All CS234AI</option>
                  <option value="CSE">CSE</option>
                  <option value="CD">CD</option>
                  <option value="CY">CY</option>
                  <option value="AIML">AIML</option>
                  <option value="EL Project Batches">EL Project Batches</option>
                </select>
              </label>

              <label className="field">
                Priority
                <select
                  value={draft.priority}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      priority: e.target.value as AnnouncementPriority,
                    })
                  }
                >
                  <option value="normal">Normal</option>
                  <option value="important">Important</option>
                  <option value="urgent">Urgent</option>
                </select>
              </label>
            </div>

            <div className="controls">
              <label className="field">
                Publish Time
                <input
                  type="datetime-local"
                  value={draft.publishAt}
                  onChange={(e) => {
                    setPublishAtEdited(true);
                    setDraft({ ...draft, publishAt: e.target.value });
                  }}
                />
              </label>

              <label className="field">
                Action
                <select
                  value={draft.status}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      status: e.target.value as AnnouncementItem['status'],
                    })
                  }
                >
                  <option value="published">Publish immediately</option>
                  <option value="scheduled">Schedule for publish time</option>
                  <option value="archived">Archive</option>
                </select>
              </label>
            </div>

            {message && (
              <div className="notice success" role="status">
                <p>{message}</p>
              </div>
            )}

            <div className="controls">
              <button type="submit">Save announcement</button>
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setPublishAtEdited(false);
                  setDraft(makeBlankAnnouncement(session));
                }}
              >
                Reset
              </button>
            </div>
          </form>
        </section>

        <section className="card" style={{ margin: 0 }}>
          <p className="eyebrow">ALL ANNOUNCEMENTS ({items.length})</p>
          {items.length === 0 ? (
            <p style={{ margin: 0 }}>No announcements created yet.</p>
          ) : (
            <div className="table-list">
              {items.map((item) => (
                <div key={item.id} className="topic-item">
                  <div className="controls" style={{ justifyContent: 'space-between' }}>
                    <div className="topic-meta">
                      <span
                        className={`badge ${
                          item.priority === 'urgent'
                            ? 'warn'
                            : item.priority === 'important'
                              ? ''
                              : 'neutral'
                        }`}
                      >
                        {item.priority}
                      </span>
                      <span className="badge neutral">{item.status}</span>
                      <span className="badge neutral">{item.targetAudience}</span>
                    </div>
                    <small>{formatLocalDateTime(item.publishAt, item.createdAt)}</small>
                  </div>
                  <strong style={{ marginTop: 6 }}>{item.title}</strong>
                  <p style={{ margin: '4px 0 8px' }}>{item.message}</p>
                  <div className="controls">
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => {
                        setPublishAtEdited(true);
                        const parsed = parseTimestamp(item.publishAt, item.createdAt);
                        setDraft({
                          ...item,
                          publishAt: toLocalDateTimeInput(parsed ?? item.publishAt),
                        });
                      }}
                    >
                      Edit
                    </button>
                    {item.status !== 'archived' && (
                      <button
                        type="button"
                        className="ghost"
                        onClick={async () => {
                          const res = await saveAnnouncement(
                            { ...item, status: 'archived' },
                            items,
                          );
                          if (!res.ok) {
                            setMessage(
                              res.error ?? 'Failed to archive announcement on backend.',
                            );
                            return;
                          }
                          setItems(res.items);
                        }}
                      >
                        Archive
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </FacultyRoleGate>
  );
}

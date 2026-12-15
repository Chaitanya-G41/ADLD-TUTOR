import { useEffect, useState } from 'react';
import {
  fetchAnnouncements,
  markAnnouncementRead,
} from '../services/announcements';
import type { AnnouncementItem } from '../types/domain';

export function StudentAnnouncementsPage() {
  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchAnnouncements().then((res) => {
      const now = Date.now();
      const visible = res.items.filter(
        (a) =>
          a.status === 'published' ||
          (a.status === 'scheduled' && new Date(a.publishAt).getTime() <= now),
      );
      setItems(visible);
      if (res.error) setError(res.error);
      setLoading(false);
    });
  }, []);

  async function handleMarkRead(id: string) {
    setError(null);
    const res = await markAnnouncementRead(id);
    if (!res.ok) {
      setError(res.error ?? 'Failed to acknowledge announcement on backend.');
      return;
    }
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, readByMe: true } : item)),
    );
  }

  return (
    <>
      <p className="eyebrow">COURSE UPDATES · ANNOUNCEMENTS</p>
      <h1>Announcements</h1>
      <p>Class updates, lab schedule notices, and assignment deadlines from CS234AI faculty.</p>

      {error && (
        <div className="notice warn" role="status">
          <p>{error}</p>
        </div>
      )}

      {loading ? (
        <section className="card">
          <p style={{ margin: 0 }}>Loading announcements...</p>
        </section>
      ) : items.length === 0 ? (
        <section className="card">
          <h2>No announcements yet</h2>
          <p style={{ margin: 0 }}>
            Faculty announcements published from the Faculty Portal appear here and in
            your Notification Bell.
          </p>
        </section>
      ) : (
        <div className="table-list">
          {items.map((item) => (
            <article key={item.id} className="card">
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
                  <span className="badge neutral">{item.targetAudience}</span>
                  <span className={`badge ${item.readByMe ? 'neutral' : 'success'}`}>
                    {item.readByMe ? 'Read' : 'Unread'}
                  </span>
                </div>
                <small>{new Date(item.publishAt).toLocaleString()}</small>
              </div>
              <h2 style={{ marginTop: 10 }}>{item.title}</h2>
              <p style={{ whiteSpace: 'pre-wrap' }}>{item.message}</p>
              {!item.readByMe && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => handleMarkRead(item.id)}
                >
                  Mark as read
                </button>
              )}
            </article>
          ))}
        </div>
      )}
    </>
  );
}

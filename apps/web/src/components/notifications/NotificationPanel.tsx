import { useNavigate } from 'react-router-dom';
import type { AppNotification, NotificationKind } from '../../types/domain';

interface NotificationPanelProps {
  items: AppNotification[];
  fromBackend: boolean;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onClose: () => void;
}

const KIND_LABELS: Record<NotificationKind, string> = {
  announcement: 'Announcement',
  'doubt-reply': 'Doubt reply',
  'faculty-verified': 'Verified',
  'question-published': 'Question',
  'lab-update': 'Lab update',
  assignment: 'Assignment',
  'ai-tutor': 'AI Tutor',
};

function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function NotificationPanel({
  items,
  fromBackend,
  onMarkRead,
  onMarkAllRead,
  onClose,
}: NotificationPanelProps) {
  const navigate = useNavigate();
  const unreadCount = items.filter((item) => !item.read).length;

  function handleSelect(item: AppNotification) {
    if (!item.read) {
      onMarkRead(item.id);
    }
    onClose();
    navigate(item.targetRoute);
  }

  return (
    <div
      className="notif-panel"
      role="dialog"
      aria-label="Notifications"
    >
      <div className="controls" style={{ justifyContent: 'space-between', marginBottom: 10 }}>
        <div>
          <strong>Notifications</strong>
          {!fromBackend && (
            <>
              {' '}
              <span className="badge neutral">Unavailable</span>
            </>
          )}
        </div>
        <div className="controls" style={{ gap: 6 }}>
          {unreadCount > 0 && (
            <button type="button" className="ghost" onClick={onMarkAllRead}>
              Mark all read
            </button>
          )}
          <button type="button" className="secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13 }}>
          No notifications yet. Announcements, Doubt Hub replies, verified answers, question
          releases, and lab updates appear here.
        </p>
      ) : (
        <div className="table-list" style={{ gap: 8 }}>
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`notif-item ${item.read ? 'read' : 'unread'}`}
              onClick={() => handleSelect(item)}
            >
              <div className="controls" style={{ justifyContent: 'space-between', width: '100%' }}>
                <span className={`badge ${item.read ? 'neutral' : ''}`}>
                  {KIND_LABELS[item.kind] ?? 'Update'}
                </span>
                <small>{formatTime(item.createdAt)}</small>
              </div>
              <strong>{item.title}</strong>
              <span>{item.message}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeNotifications,
} from '../../services/notifications';
import type { AppNotification } from '../../types/domain';
import { NotificationPanel } from './NotificationPanel';

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [fromBackend, setFromBackend] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  async function refresh() {
    const res = await fetchNotifications();
    setItems(res.items);
    setFromBackend(res.fromBackend);
  }

  useEffect(() => {
    refresh();
    const onFocus = () => {
      void refresh();
    };
    window.addEventListener('focus', onFocus);
    const unsubscribe = subscribeNotifications(() => {
      refresh();
    });
    return () => {
      window.removeEventListener('focus', onFocus);
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    function onClickOutside(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onClickOutside);
    };
  }, [open]);

  const unreadCount = items.filter((item) => !item.read).length;

  async function handleMarkRead(id: string) {
    const updated = await markNotificationRead(id);
    setItems(updated);
  }

  async function handleMarkAllRead() {
    const updated = await markAllNotificationsRead();
    setItems(updated);
  }

  return (
    <div className="notif-wrapper" ref={wrapperRef}>
      <button
        type="button"
        className="secondary notif-bell-btn"
        aria-label={`Notifications (${unreadCount} unread)`}
        aria-expanded={open}
        onClick={() => {
          setOpen((prev) => {
            const next = !prev;
            if (next) void refresh();
            return next;
          });
        }}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unreadCount > 0 && (
          <span className="notif-count">{unreadCount > 99 ? '99+' : unreadCount}</span>
        )}
      </button>

      {open && (
        <NotificationPanel
          items={items}
          fromBackend={fromBackend}
          onMarkRead={handleMarkRead}
          onMarkAllRead={handleMarkAllRead}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  );
}

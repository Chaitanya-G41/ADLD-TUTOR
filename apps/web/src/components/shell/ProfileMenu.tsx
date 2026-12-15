import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { AuthSession } from '../../types/domain';

interface ProfileMenuProps {
  session: AuthSession | null;
  isFacultyRoute: boolean;
  onSignOut: () => Promise<void>;
}

function getInitials(name: string, email: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  if (parts.length === 1 && parts[0].length > 0) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return email.slice(0, 2).toUpperCase() || 'RV';
}

export function ProfileMenu({
  session,
  isFacultyRoute,
  onSignOut,
}: ProfileMenuProps) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  if (!session) {
    return (
      <Link
        className="icon-btn profile-signin-btn"
        to="/login"
        aria-label="Sign in with RVCE"
        title="Sign in with RVCE"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      </Link>
    );
  }

  const initials = getInitials(session.name, session.email);
  const roleLabel = `${session.role}${
    session.section
      ? ` · Sec ${session.section}`
      : session.needsOnboarding
        ? ' · Section pending'
        : ''
  }`;

  return (
    <div className="profile-menu-wrapper" ref={wrapperRef}>
      <button
        type="button"
        className="avatar-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${session.name}`}
        title={session.name}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span aria-hidden="true">{initials}</span>
      </button>

      {open && (
        <div
          className="profile-menu-popover"
          role="menu"
          aria-label="User account"
        >
          <div className="profile-menu-header">
            <strong>{session.name}</strong>
            <span className="profile-menu-email">{session.email}</span>
            <div className="profile-menu-roles">
              <span className="role-chip">{roleLabel}</span>
              {isFacultyRoute && <span className="role-chip">Faculty Portal</span>}
            </div>
          </div>

          <div className="profile-menu-actions" style={{ display: 'grid', gap: 8 }}>
            <Link
              role="menuitem"
              className="button secondary profile-signout-btn"
              to="/account"
              onClick={() => setOpen(false)}
            >
              Account &amp; DPDP data
            </Link>
            <button
              type="button"
              role="menuitem"
              className="secondary profile-signout-btn"
              onClick={async () => {
                setOpen(false);
                await onSignOut();
              }}
            >
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

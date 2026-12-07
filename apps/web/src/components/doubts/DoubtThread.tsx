import { useState, type FormEvent } from 'react';
import type { AuthSession, DoubtThread as DoubtThreadModel } from '../../types/domain';

interface DoubtThreadProps {
  thread: DoubtThreadModel;
  session: AuthSession | null;
  highlighted?: boolean;
  onToggleThreadReaction: (threadId: string) => void;
  onFlagOffTrack: (threadId: string) => void;
  onAddReply: (params: {
    threadId: string;
    body: string;
    isAnonymous: boolean;
    session: AuthSession | null;
  }) => Promise<void>;
  onToggleReplyReaction: (threadId: string, replyId: string) => void;
  onMarkSolution: (threadId: string, replyId: string) => void;
  onToggleVerifyReply: (
    threadId: string,
    replyId: string,
    role: 'faculty' | 'ta',
  ) => void;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
}

export function DoubtThread({
  thread,
  session,
  highlighted = false,
  onToggleThreadReaction,
  onFlagOffTrack,
  onAddReply,
  onToggleReplyReaction,
  onMarkSolution,
  onToggleVerifyReply,
}: DoubtThreadProps) {
  const [replyBody, setReplyBody] = useState('');
  const [replyAnonymous, setReplyAnonymous] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showCollapsed, setShowCollapsed] = useState(false);

  const canVerify =
    session?.role === 'faculty' ||
    session?.role === 'ta' ||
    session?.role === 'admin';
  const verifyRole: 'faculty' | 'ta' = session?.role === 'ta' ? 'ta' : 'faculty';

  async function handleReplySubmit(e: FormEvent) {
    e.preventDefault();
    if (!replyBody.trim()) return;
    setSubmitting(true);
    await onAddReply({
      threadId: thread.id,
      body: replyBody,
      isAnonymous: replyAnonymous,
      session,
    });
    setSubmitting(false);
    setReplyBody('');
  }

  if (thread.collapsedAsOffTrack && !showCollapsed) {
    return (
      <article
        id={`thread-${thread.id}`}
        className="card"
        style={{ borderColor: 'var(--warn-border)' }}
      >
        <div className="controls" style={{ justifyContent: 'space-between' }}>
          <div>
            <span className="badge warn">Collapsed · {thread.offTrackFlags} off-track flags</span>{' '}
            <strong>{thread.title}</strong>
          </div>
          <button
            type="button"
            className="secondary"
            onClick={() => setShowCollapsed(true)}
          >
            Show anyway
          </button>
        </div>
      </article>
    );
  }

  return (
    <article
      id={`thread-${thread.id}`}
      className="card"
      style={highlighted ? { borderColor: 'var(--accent)', borderWidth: 2 } : undefined}
    >
      <div className="controls" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
        <div className="topic-meta">
          <span className={`badge ${thread.solved ? 'success' : 'neutral'}`}>
            {thread.solved ? 'Solved' : 'Open'}
          </span>
          <span className="badge neutral">Unit {thread.unit}</span>
          <span className="badge">{thread.topicId}</span>
          {thread.isAnonymous ? (
            <span className="badge neutral">Anonymous Student</span>
          ) : (
            <span className="badge neutral">
              {thread.authorLabel} ({thread.authorRole})
            </span>
          )}
        </div>
        <small style={{ color: 'var(--text-muted)' }}>
          {formatDate(thread.createdAt)}
        </small>
      </div>

      <h3 style={{ marginTop: 4 }}>{thread.title}</h3>
      <p style={{ whiteSpace: 'pre-wrap' }}>{thread.description}</p>

      {thread.snapshot && (
        <details className="topic-item" style={{ marginBottom: 12 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
            Attached Simulator Snapshot · {thread.snapshot.simulatorTitle} (
            {thread.snapshot.stateSummary})
          </summary>
          <pre className="example-box mono" style={{ marginTop: 8 }}>
            {JSON.stringify(thread.snapshot.payload, null, 2)}
          </pre>
        </details>
      )}

      {thread.imageDataUrl && (
        <div style={{ marginBottom: 12 }}>
          <img
            src={thread.imageDataUrl}
            alt={thread.imageName ?? 'Attached diagram'}
            style={{ maxWidth: '100%', maxHeight: 280, borderRadius: 6, border: '1px solid var(--border)' }}
          />
        </div>
      )}

      <div className="controls" style={{ marginBottom: 16 }}>
        <button
          type="button"
          className={thread.reactedByMe ? '' : 'secondary'}
          onClick={() => onToggleThreadReaction(thread.id)}
        >
          Helpful ({thread.helpfulCount})
        </button>
        <button
          type="button"
          className="ghost"
          onClick={() => onFlagOffTrack(thread.id)}
        >
          Flag Off-track ({thread.offTrackFlags}/3)
        </button>
      </div>

      <div className="table-list" style={{ borderTop: '1px solid var(--border)', paddingTop: 14 }}>
        <strong style={{ fontSize: 14 }}>
          Replies ({thread.replies.length})
        </strong>

        {thread.replies.map((reply) => (
          <div
            key={reply.id}
            className="topic-item"
            style={
              reply.isSolution
                ? { borderColor: 'var(--success-border)', background: 'var(--success-bg)' }
                : undefined
            }
          >
            <div className="controls" style={{ justifyContent: 'space-between' }}>
              <div className="topic-meta">
                <strong>
                  {reply.isAnonymous ? 'Anonymous Student' : reply.authorLabel}
                </strong>
                {reply.isVerified && (
                  <span className="badge success">
                    ✔ Verified ({reply.verifiedByRole?.toUpperCase() ?? 'FACULTY'})
                  </span>
                )}
                {reply.isSolution && (
                  <span className="badge success">This solved it</span>
                )}
              </div>
              <small style={{ color: 'var(--text-muted)' }}>
                {formatDate(reply.createdAt)}
              </small>
            </div>

            <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{reply.body}</p>

            <div className="controls">
              <button
                type="button"
                className={reply.reactedByMe ? '' : 'secondary'}
                onClick={() => onToggleReplyReaction(thread.id, reply.id)}
              >
                Helpful ({reply.helpfulCount})
              </button>
              <button
                type="button"
                className={reply.isSolution ? 'secondary' : 'ghost'}
                onClick={() => onMarkSolution(thread.id, reply.id)}
              >
                {reply.isSolution ? 'Unmark solution' : 'This solved it'}
              </button>
              {canVerify && (
                <button
                  type="button"
                  className="ghost"
                  onClick={() => onToggleVerifyReply(thread.id, reply.id, verifyRole)}
                >
                  {reply.isVerified ? 'Remove Verified' : 'Mark ✔ Verified'}
                </button>
              )}
            </div>
          </div>
        ))}

        <form onSubmit={handleReplySubmit} className="table-list" style={{ gap: 8 }}>
          <label className="field">
            Add a reply
            <textarea
              rows={2}
              placeholder="Explain the step or share a counter-example..."
              value={replyBody}
              onChange={(e) => setReplyBody(e.target.value)}
            />
          </label>
          <div className="controls" style={{ justifyContent: 'space-between' }}>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={replyAnonymous}
                onChange={(e) => setReplyAnonymous(e.target.checked)}
              />
              <span>Reply anonymously</span>
            </label>
            <button type="submit" disabled={submitting || !replyBody.trim()}>
              {submitting ? 'Sending...' : 'Post reply'}
            </button>
          </div>
        </form>
      </div>
    </article>
  );
}

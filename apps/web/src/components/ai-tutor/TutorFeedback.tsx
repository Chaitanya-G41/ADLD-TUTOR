import { useState } from 'react';

interface TutorFeedbackProps {
  messageId: string;
  feedback?: 'up' | 'down' | null;
  feedbackNote?: string;
  onRate: (messageId: string, rating: 'up' | 'down', note?: string) => void;
}

export function TutorFeedback({
  messageId,
  feedback,
  feedbackNote,
  onRate,
}: TutorFeedbackProps) {
  const [showNote, setShowNote] = useState(false);
  const [note, setNote] = useState(feedbackNote ?? '');

  function handlePick(rating: 'up' | 'down') {
    onRate(messageId, rating, note);
    if (rating === 'down') setShowNote(true);
  }

  return (
    <div style={{ marginTop: 8 }}>
      <div className="controls" style={{ gap: 8 }}>
        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Was this helpful?</span>
        <button
          type="button"
          className={feedback === 'up' ? '' : 'secondary'}
          style={{ padding: '4px 10px', fontSize: 12 }}
          aria-pressed={feedback === 'up'}
          onClick={() => handlePick('up')}
        >
          👍 Helpful
        </button>
        <button
          type="button"
          className={feedback === 'down' ? '' : 'secondary'}
          style={{ padding: '4px 10px', fontSize: 12 }}
          aria-pressed={feedback === 'down'}
          onClick={() => handlePick('down')}
        >
          👎 Needs work
        </button>
        {!showNote && (
          <button
            type="button"
            className="ghost"
            style={{ padding: '4px 8px', fontSize: 12 }}
            onClick={() => setShowNote(true)}
          >
            Add note
          </button>
        )}
      </div>

      {showNote && (
        <div className="controls" style={{ marginTop: 8 }}>
          <input
            type="text"
            placeholder="Optional feedback (e.g. unclear step, wrong formula)..."
            value={note}
            onChange={(e) => setNote(e.target.value)}
            style={{ flex: 1 }}
          />
          <button
            type="button"
            className="secondary"
            onClick={() => {
              onRate(messageId, feedback ?? 'down', note);
              setShowNote(false);
            }}
          >
            Save note
          </button>
        </div>
      )}
    </div>
  );
}

import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import type { MisconceptionCard } from '../../types/domain';

interface MisconceptionModalProps {
  card: MisconceptionCard | null;
  onClose: () => void;
}

export function MisconceptionModal({ card, onClose }: MisconceptionModalProps) {
  useEffect(() => {
    if (!card) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [card, onClose]);

  if (!card) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="misconception-title"
      onClick={onClose}
    >
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="controls" style={{ justifyContent: 'space-between' }}>
          <span className="badge warn">MISCONCEPTION CHECK · {card.id}</span>
          <button type="button" className="secondary" onClick={onClose}>
            Close
          </button>
        </div>

        <h2 id="misconception-title" style={{ marginTop: 12 }}>
          {card.title}
        </h2>

        <div className="notice warn">
          <p>
            <strong>Common pitfall:</strong> {card.symptom}
          </p>
        </div>

        <h3>Why this happens</h3>
        <p>{card.explanation}</p>

        <h3>Rule to remember</h3>
        <p>{card.fixRule}</p>

        <h3>Worked example</h3>
        <pre className="example-box mono">{card.example}</pre>

        <div className="controls" style={{ marginTop: 16 }}>
          <Link className="button" to={`/topic/${card.topicId}?step=learn`} onClick={onClose}>
            Review {card.topicId}
          </Link>
          {card.simulatorId && (
            <Link className="button secondary" to={`/lab/${card.simulatorId}`} onClick={onClose}>
              Test in virtual lab
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

import type { SimilarDoubtMatch } from '../../services/doubts';
import type { DoubtThread } from '../../types/domain';

interface DuplicateSuggestionsProps {
  suggestions: Array<DoubtThread | SimilarDoubtMatch>;
  onSelectThread: (threadId: string) => void;
}

export function DuplicateSuggestions({
  suggestions,
  onSelectThread,
}: DuplicateSuggestionsProps) {
  if (suggestions.length === 0) return null;

  return (
    <div className="notice warn" role="region" aria-label="Possible duplicate threads">
      <p style={{ marginBottom: 8 }}>
        <strong>Similar threads already exist — check if one answers your question:</strong>
      </p>
      <div className="table-list" style={{ gap: 6 }}>
        {suggestions.map((thread) => (
          <button
            key={thread.id}
            type="button"
            className="chapter-btn"
            onClick={() => onSelectThread(thread.id)}
          >
            <span className={`badge ${thread.solved ? 'success' : 'neutral'}`}>
              {thread.solved ? 'Solved' : 'Open'}
            </span>
            <span className="mono">{thread.topicId}</span>
            <span>{thread.title}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

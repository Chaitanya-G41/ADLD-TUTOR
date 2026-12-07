import type { TutorChatMessage } from '../../types/domain';
import { SourceCitations } from './SourceCitations';
import { TutorFeedback } from './TutorFeedback';

interface TutorMessageProps {
  message: TutorChatMessage;
  onRetry?: () => void;
  onRate: (messageId: string, rating: 'up' | 'down', note?: string) => void;
}

export function TutorMessage({ message, onRetry, onRate }: TutorMessageProps) {
  if (message.role === 'system-error') {
    return (
      <div className="notice danger" role="alert">
        <p>
          <strong>AI Tutor Unavailable:</strong> {message.content}
        </p>
        {onRetry && (
          <button
            type="button"
            className="secondary"
            style={{ marginTop: 8 }}
            onClick={onRetry}
          >
            Retry request
          </button>
        )}
      </div>
    );
  }

  if (message.role === 'user') {
    return (
      <div className="tutor-msg tutor-msg-user">
        <span className="badge neutral">You</span>
        <p style={{ margin: '4px 0 0', color: 'var(--text)' }}>{message.content}</p>
      </div>
    );
  }

  return (
    <div className="tutor-msg tutor-msg-assistant">
      <div className="topic-meta">
        <span className="badge">AI Tutor</span>
        {message.isAIGenerated !== false && (
          <span className="badge warn">AI-generated explanation</span>
        )}
      </div>
      <p style={{ margin: '8px 0 0', color: 'var(--text)', whiteSpace: 'pre-wrap' }}>
        {message.content}
      </p>
      <SourceCitations citations={message.citations} />
      <TutorFeedback
        messageId={message.id}
        feedback={message.feedback}
        feedbackNote={message.feedbackNote}
        onRate={onRate}
      />
    </div>
  );
}

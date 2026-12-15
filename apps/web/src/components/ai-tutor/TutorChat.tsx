import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { askTutor, submitTutorFeedback } from '../../services/tutor';
import type { TutorChatMessage, TutorContext } from '../../types/domain';
import { TutorMessage } from './TutorMessage';

interface TutorChatProps {
  context: TutorContext;
}

export function TutorChat({ context }: TutorChatProps) {
  const navigate = useNavigate();
  const [messages, setMessages] = useState<TutorChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [lastPrompt, setLastPrompt] = useState<string | null>(null);
  const [quotaRemaining, setQuotaRemaining] = useState<number | null>(null);
  const [suggestEscalate, setSuggestEscalate] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  async function sendPrompt(promptText: string, appendUser: boolean) {
    const clean = promptText.trim();
    if (!clean) return;

    setLastPrompt(clean);
    setSuggestEscalate(false);
    let nextHistory = messages;
    if (appendUser) {
      const userMsg: TutorChatMessage = {
        id: `user-${Date.now()}`,
        role: 'user',
        content: clean,
        createdAt: new Date().toISOString(),
      };
      nextHistory = [...messages, userMsg];
      setMessages(nextHistory);
      setInput('');
    }

    setLoading(true);
    const result = await askTutor({
      message: clean,
      context,
      history: nextHistory,
    });
    setLoading(false);

    if (result.quotaRemaining !== undefined) {
      setQuotaRemaining(result.quotaRemaining);
    }

    if (!result.ok || !result.answer) {
      const errMsg: TutorChatMessage = {
        id: `err-${Date.now()}`,
        role: 'system-error',
        content:
          result.error ??
          'AI Tutor service did not return a response. Try again or escalate to Doubt Hub.',
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, errMsg]);
      return;
    }

    if (result.escalateToDoubtHub) {
      setSuggestEscalate(true);
    }

    const aiMsg: TutorChatMessage = {
      id: result.messageId ?? `ai-${Date.now()}`,
      role: 'assistant',
      content: result.answer,
      citations: result.citations,
      createdAt: new Date().toISOString(),
      feedback: null,
      isAIGenerated: result.isAIGenerated ?? result.mode !== 'retrieval-only',
    };
    setMessages((prev) => [...prev, aiMsg]);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    sendPrompt(input, true);
  }

  async function handleRate(messageId: string, rating: 'up' | 'down', note?: string) {
    setFeedbackError(null);
    const res = await submitTutorFeedback({ messageId, rating, note });
    if (!res.ok) {
      setFeedbackError(res.error ?? 'Could not record feedback on server.');
      return;
    }
    setMessages((prev) =>
      prev.map((m) =>
        m.id === messageId ? { ...m, feedback: rating, feedbackNote: note } : m,
      ),
    );
  }

  function handleEscalateToDoubtHub() {
    const transcript = messages
      .filter((m) => m.role !== 'system-error')
      .map((m) => `${m.role === 'user' ? 'Student' : 'AI Tutor'}: ${m.content}`)
      .join('\n\n');

    const titleSeed =
      messages.find((m) => m.role === 'user')?.content.slice(0, 90) ||
      (context.topicId ? `Question on ${context.topicId}` : 'CS234AI Doubt');

    const descriptionSeed = [
      context.questionId ? `Question ID: ${context.questionId}` : '',
      context.questionStem ? `Prompt: ${context.questionStem}` : '',
      transcript ? `Context from AI Tutor:\n${transcript}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    navigate('/doubts', {
      state: {
        topicId: context.topicId,
        title: titleSeed,
        description: descriptionSeed,
        snapshot: context.snapshot ?? null,
      },
    });
  }

  return (
    <div className="table-list">
      {quotaRemaining !== null && (
        <span className="badge neutral">Daily quota remaining: {quotaRemaining}</span>
      )}

      {messages.length === 0 ? (
        <p style={{ margin: 0, fontSize: 14 }}>
          Ask a question about {context.topicTitle ?? context.topicId ?? 'this topic'}.
          Responses cite approved syllabus sources when the backend tutor service is active.
        </p>
      ) : (
        <div className="table-list" style={{ gap: 10 }}>
          {messages.map((msg) => (
            <TutorMessage
              key={msg.id}
              message={msg}
              onRetry={
                msg.role === 'system-error' && lastPrompt
                  ? () => sendPrompt(lastPrompt, false)
                  : undefined
              }
              onRate={handleRate}
            />
          ))}
        </div>
      )}

      {loading && (
        <p className="mono" style={{ margin: 0, fontSize: 13 }} aria-live="polite">
          Consulting course sources &amp; tutor service...
        </p>
      )}

      {suggestEscalate && (
        <div className="notice warn" role="status">
          <p>
            Low retrieval confidence from verified course notes. Use{' '}
            <strong>Take this to Doubt Hub →</strong> below to share your attempt with TAs
            and faculty.
          </p>
        </div>
      )}

      {feedbackError && (
        <div className="notice danger" role="alert">
          <p>{feedbackError}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="table-list" style={{ gap: 10 }}>
        <label className="field">
          Ask AI Tutor
          <textarea
            rows={2}
            placeholder="e.g. Why is arithmetic right shift required in Booth's algorithm?"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={loading}
          />
        </label>

        <div className="controls" style={{ justifyContent: 'space-between' }}>
          <div className="controls" style={{ gap: 8 }}>
            <button type="submit" disabled={loading || !input.trim()}>
              {loading ? 'Sending...' : 'Send'}
            </button>
            <button
              type="button"
              className="secondary"
              disabled={messages.length === 0 || loading}
              onClick={() => {
                setMessages([]);
                setLastPrompt(null);
              }}
            >
              Clear conversation
            </button>
          </div>

          <button
            type="button"
            className="ghost"
            onClick={handleEscalateToDoubtHub}
          >
            Take this to Doubt Hub →
          </button>
        </div>
      </form>
    </div>
  );
}

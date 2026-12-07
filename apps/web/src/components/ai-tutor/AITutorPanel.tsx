import type { TutorContext } from '../../types/domain';
import { AINotice } from '../AINotice';
import { TutorChat } from './TutorChat';

interface AITutorPanelProps {
  context: TutorContext;
}

export function AITutorPanel({ context }: AITutorPanelProps) {
  return (
    <section className="card" aria-label="AI Tutor context panel">
      <p className="eyebrow">AI TUTOR · CONTEXT-AWARE ASSISTANT</p>
      <h3 style={{ marginBottom: 8 }}>Ask about this step</h3>

      <div className="topic-meta" style={{ marginBottom: 10 }}>
        {context.unit && <span className="badge neutral">Unit {context.unit}</span>}
        {context.topicId && <span className="badge">{context.topicId}</span>}
        {context.step && <span className="badge neutral">Step: {context.step}</span>}
        {context.questionId && (
          <span className="badge neutral">Question: {context.questionId}</span>
        )}
        {context.snapshot && (
          <span className="badge success">
            Snapshot: {context.snapshot.simulatorId}
          </span>
        )}
      </div>

      <AINotice compact mode="ai-assisted" />
      <TutorChat context={context} />
    </section>
  );
}

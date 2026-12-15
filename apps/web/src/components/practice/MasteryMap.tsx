import { units } from '../../content';
import type { DueReviewItem } from '../../types/domain';

interface MasteryMapProps {
  masteryScores: Record<string, number>;
  dueReviews: DueReviewItem[];
  selectedTopicId: string;
  onSelectTopic: (topicId: string) => void;
}

export function MasteryMap({
  masteryScores,
  dueReviews,
  selectedTopicId,
  onSelectTopic,
}: MasteryMapProps) {
  const dueByTopic = new Map(dueReviews.map((d) => [d.topic, d]));

  return (
    <section className="card">
      <p className="eyebrow">SYLLABUS MASTERY &amp; SPACED REPETITION</p>
      <h2>Mastery Map</h2>
      <p>
        Server-computed mastery (decay-adjusted) and spaced-repetition intervals (2, 5,
        and 10 days). Click any topic to filter practice questions.
      </p>

      <div className="controls" style={{ marginBottom: 14 }}>
        <button
          type="button"
          className={selectedTopicId === 'ALL' ? '' : 'secondary'}
          onClick={() => onSelectTopic('ALL')}
        >
          All topics
        </button>
      </div>

      <div className="table-list">
        {units.map((unit) => {
          const practicedScores = unit.topics
            .map((t) => masteryScores[t.id])
            .filter((v): v is number => typeof v === 'number');
          const avgScore =
            practicedScores.length > 0
              ? Math.round(
                  practicedScores.reduce((sum, score) => sum + score, 0) /
                    practicedScores.length,
                )
              : 0;

          return (
            <div key={unit.unit} className="topic-item">
              <div className="controls" style={{ justifyContent: 'space-between' }}>
                <strong>
                  Unit {unit.unit}: {unit.title} ({unit.co})
                </strong>
                <span className="badge neutral">
                  {practicedScores.length}/{unit.topics.length} practiced · Avg{' '}
                  {avgScore}%
                </span>
              </div>

              <div className="mastery-grid">
                {unit.topics.map((topic) => {
                  const score = masteryScores[topic.id];
                  const due = dueByTopic.get(topic.id);
                  const active = selectedTopicId === topic.id;
                  return (
                    <button
                      key={topic.id}
                      type="button"
                      className={`mastery-pill ${active ? 'active' : ''}`}
                      onClick={() => onSelectTopic(topic.id)}
                    >
                      <span className="mono">{topic.id}</span>
                      <span>{topic.title}</span>
                      <small>
                        {typeof score === 'number'
                          ? `${Math.round(score)}% mastery · ${
                              due
                                ? `Due now (${due.interval_days}d)`
                                : 'Scheduled'
                            }`
                          : 'Not practiced yet'}
                      </small>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

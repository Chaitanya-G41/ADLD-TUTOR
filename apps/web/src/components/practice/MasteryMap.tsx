import { units } from '../../content';
import type { TopicMasteryRecord } from '../../types/domain';

interface MasteryMapProps {
  masteryMap: Record<string, TopicMasteryRecord>;
  selectedTopicId: string;
  onSelectTopic: (topicId: string) => void;
}

export function MasteryMap({
  masteryMap,
  selectedTopicId,
  onSelectTopic,
}: MasteryMapProps) {
  const now = Date.now();

  return (
    <section className="card">
      <p className="eyebrow">SYLLABUS MASTERY &amp; SPACED REPETITION</p>
      <h2>Mastery Map</h2>
      <p>
        Tracks topic accuracy and spaced-repetition intervals (2, 5, and 10 days). Click
        any topic to filter practice questions.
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
          const records = unit.topics
            .map((t) => masteryMap[t.id])
            .filter(Boolean);
          const avgScore =
            records.length > 0
              ? Math.round(
                  records.reduce((sum, rec) => sum + rec.score, 0) / records.length,
                )
              : 0;

          return (
            <div key={unit.unit} className="topic-item">
              <div className="controls" style={{ justifyContent: 'space-between' }}>
                <strong>
                  Unit {unit.unit}: {unit.title} ({unit.co})
                </strong>
                <span className="badge neutral">
                  {records.length}/{unit.topics.length} practiced · Avg {avgScore}%
                </span>
              </div>

              <div className="mastery-grid">
                {unit.topics.map((topic) => {
                  const rec = masteryMap[topic.id];
                  const isDue = rec ? new Date(rec.nextReviewAt).getTime() <= now : false;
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
                        {rec
                          ? `${rec.score}% (${rec.correct}/${rec.attempts}) · ${
                              isDue ? 'Due now' : `Review in ${rec.intervalDays}d`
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

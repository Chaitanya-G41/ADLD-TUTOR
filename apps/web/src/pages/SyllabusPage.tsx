import { Link } from 'react-router-dom';
import { SyllabusMap } from '../components/syllabus/SyllabusMap';
import { syllabus, units } from '../content';

export function SyllabusPage() {
  return (
    <>
      <p className="eyebrow">CS234AI / SEMESTER III</p>
      <h1>Your learning map</h1>
      <p>
        Five units mapped to CO1–CO5 ({syllabus.lectureHours ?? 45} lecture hours +{' '}
        {syllabus.labHours ?? 30} lab hours). Open any topic to follow its 5-step rail:
        Learn, Try, Predict, Practice, and Doubts.
      </p>
      {syllabus.hoursNote && (
        <p style={{ fontSize: 13 }}>{syllabus.hoursNote}</p>
      )}

      <SyllabusMap />

      {units.map((unit) => (
        <section className="card" id={`unit-${unit.unit}`} key={unit.unit}>
          <div className="topic-meta">
            <span className="eyebrow" style={{ margin: 0 }}>
              UNIT {unit.unit}
            </span>
            <span className="badge">{unit.co}</span>
            <span className="badge neutral">
              {unit.hours !== null ? `${unit.hours} hrs` : 'Hours: pending syllabus'}
            </span>
          </div>
          <h2 style={{ marginTop: 10 }}>{unit.title}</h2>

          <div className="topics-grid">
            {unit.topics.map((topic) => (
              <div className="topic-item" key={topic.id}>
                <div>
                  <div className="topic-meta" style={{ marginBottom: 6 }}>
                    <span className="badge neutral">{topic.id}</span>
                    {topic.readingsStatus === 'verified' && (
                      <span className="badge success">Readings linked</span>
                    )}
                    {topic.simulatorId && <span className="badge">Interactive lab</span>}
                  </div>
                  <strong>{topic.title}</strong>
                </div>

                <div className="controls">
                  <Link className="button" to={`/topic/${topic.id}`}>
                    Open topic
                  </Link>
                  {topic.simulatorId && (
                    <Link className="button ghost" to={`/topic/${topic.id}?step=try`}>
                      Try bench
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

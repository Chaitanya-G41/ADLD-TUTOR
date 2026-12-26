import { Link } from 'react-router-dom';
import { useOverview } from '../api/overview';
import { allTopics, findTopic, units } from '../content';
import type { AuthSession, SyllabusTopic } from '../types/domain';

const queues: Record<string, [string, string]> = {
  questions: ['Draft questions', '/faculty/questions'],
  videos: ['Videos to review', '/faculty/videos'],
  moderation: ['Flagged replies', '/doubts'],
  unanswered: ['Unanswered doubts', '/doubts'],
};

export function OverviewPage({ session }: { session: AuthSession | null }) {
  const result = useOverview(session);
  if (!session) return (
    <section className="card">
      <p className="eyebrow">RVCE / CS234AI</p>
      <h1>Applied Digital Logic Design and Computer Organization</h1>
      <p>Follow the five units, step through circuit and processor states, and practise before lab.</p>
      <div className="controls">
        <Link className="button" to="/login">Sign in with RVCE</Link>
        <Link to="/syllabus">Explore the syllabus</Link>
      </div>
    </section>
  );
  if (result?.error) return (
    <section className="card">
      <h1>Course overview</h1>
      <p role="alert">{result.error}</p>
    </section>
  );
  const data = result?.data;
  if (!data) return (
    <section className="card">
      <h1>Course overview</h1>
      <p role="status">Loading your course data...</p>
    </section>
  );
  if (data.health) return (
    <section className="card">
      <h1>System health</h1>
      <p>Email OTP SMTP {data.health.smtpConfigured ? 'configured' : 'dev console mode (no SMTP_HOST set)'}</p>
      <p>PostgreSQL {data.health.postgres ? 'connected' : 'unavailable'}</p>
      <p>Redis {data.health.redis ? 'connected' : 'unavailable'}</p>
      <Link to="/faculty/admin">Manage access</Link>
    </section>
  );
  if (data.queues) return (
    <>
      <p className="eyebrow">CS234AI / {session.role}</p>
      <h1>Course reviews</h1>
      <div className="cards">
        {Object.entries(data.queues).map(([key, count]) => (
          <Link className="card" key={key} to={queues[key][1]}>{queues[key][0]} ({count})</Link>
        ))}
      </div>
      <h2>Class activity</h2>
      {session.role === 'faculty' && (data.sections?.length ?
        <p>Assigned sections {data.sections.join(', ')}. <Link to="/faculty/insights">Open class insights</Link></p> :
        <p>No sections assigned yet.</p>)}
      <Link to="/faculty">Open faculty workspace</Link>
    </>
  );

  const byMastery = (a: SyllabusTopic, b: SyllabusTopic) =>
    (data.mastery[a.id] ?? 0) - (data.mastery[b.id] ?? 0);
  const next = (topics: SyllabusTopic[]) =>
    topics.filter(t => data.status[t.id] !== 'Mastered').sort(byMastery)[0];
  const recommended = next(allTopics);
  const weak = allTopics.filter(t => t.id in data.mastery).sort(byMastery);
  const last = data.resume && findTopic(data.resume.topic)?.topic;
  const upcoming = data.assignments.filter(a => Date.parse(a.deadline) >= Date.now())
    .sort((a,b) => Date.parse(a.deadline) - Date.parse(b.deadline));
  return (
    <>
      <p className="eyebrow">CS234AI / Overview</p>
      <h1>Welcome, {session.name}</h1>
      <section className="card">
        {last && <Link className="button" to={'/topics/' + last.id + '?step=' + data.resume?.step}>
          Continue {last.title}
        </Link>}
        {recommended && <p>Next topic <Link to={'/topics/' + recommended.id}>{recommended.title}</Link></p>}
        <h2>Reviews due</h2>
        {!data.due.length && <p>No reviews due.</p>}
        {data.due.map(row => <p key={row.topic}><Link to={'/topics/' + row.topic + '?step=practice'}>
          {findTopic(row.topic)?.topic.title ?? row.topic}
        </Link></p>)}
      </section>
      <h2>Course units</h2>
      <div className="cards">
        {units.map(unit => {
          const topic = next(unit.topics);
          const scored = unit.topics.filter(t => t.id in data.mastery);
          const mean = scored.reduce((sum,t) => sum + data.mastery[t.id], 0) / scored.length;
          return <section key={unit.unit} className="card">
            <p className="eyebrow">Unit {unit.unit}</p>
            <h3><Link to={'/syllabus?unit=U' + unit.unit}>{unit.title}</Link></h3>
            <p>{unit.topics.length} topics {unit.hours != null && ' / ' + unit.hours + ' hours'}</p>
            <p>{scored.length ? Math.round(mean) + '% mastery across practised topics' : 'No practice recorded'}</p>
            {topic && <Link to={'/topics/' + topic.id}>Next: {topic.title}</Link>}
          </section>;
        })}
      </div>
      <div className="cards">
        <section className="card"><h2>Upcoming deadlines</h2>
          {!upcoming.length && <p>No upcoming deadlines.</p>}
          {upcoming.map(a => <p key={a.id}><Link to="/assignments">{a.title}</Link> {new Date(a.deadline).toLocaleString()}</p>)}
        </section>
        <section className="card"><h2>Announcements</h2>
          {!data.announcements.length && <p>No announcements yet.</p>}
          {data.announcements.map(a => <p key={a.id}><Link to="/announcements">{a.title}</Link></p>)}
        </section>
        <section className="card"><h2>Lab progress</h2>
          <p><Link to="/prelab">Pre-labs submitted</Link> {data.prelabs.length} of 12</p>
          <p><Link to="/lab-notebook">Experiments recorded</Link> {data.notebook.length}</p>
        </section>
        <section className="card"><h2>Lowest mastery</h2>
          {!weak.length && <p>Practise a topic to see your results here.</p>}
          {weak.slice(0, 3).map(t => <p key={t.id}><Link to={'/topics/' + t.id}>{t.title}</Link> {data.mastery[t.id]}%</p>)}
        </section>
      </div>
    </>
  );
}

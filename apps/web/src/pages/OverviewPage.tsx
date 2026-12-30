import { Link } from 'react-router-dom';
import { useOverview } from '../api/overview';
import { AINotice } from '../components/AINotice';
import { allTopics, findTopic, units } from '../content';
import type { AuthSession, SyllabusTopic } from '../types/domain';

const queues: Record<string, [string, string]> = {
  questions: ['Draft questions', '/faculty/questions'],
  videos: ['Videos to review', '/faculty/videos'],
  moderation: ['Flagged replies', '/doubts'],
  unanswered: ['Unanswered doubts', '/doubts'],
};

function HeroBanner() {
  return (
    <>
      <p className="eyebrow">YOUR ENGINEERING NOTEBOOK</p>
      <h1>
        Make every bit
        <br />
        make sense.
      </h1>
      <p>Connect CS234AI theory to what happens on the next clock edge.</p>
    </>
  );
}

function VirtualLabFeatureCard() {
  return (
    <section className="card feature">
      <div>
        <span className="eyebrow">EXPLORE THE VIRTUAL LAB</span>
        <h2>
          A small register.
          <br />
          A clearer understanding.
        </h2>
        <p>Step forward, rewind, and compare ring and Johnson counters.</p>
        <div className="controls">
          <Link className="button" to="/lab/register">
            Open the register bench
          </Link>
          <Link className="button secondary" to="/topic/U2-REGISTERS">
            Start Shift Registers topic
          </Link>
        </div>
      </div>
      <div className="diagram" aria-hidden="true">
        0001
        <br />
        0010
        <br />
        0100
        <br />
        1000
      </div>
    </section>
  );
}

function UnitDirectoryCards() {
  return (
    <>
      <h2>Course workspace</h2>
      <div className="cards">
        {units.map((unit) => (
          <Link to={`/syllabus?unit=U${unit.unit}`} key={unit.unit}>
            <span className="eyebrow">
              UNIT {unit.unit} · {unit.co}
            </span>
            <h3>{unit.title}</h3>
            <p>{unit.topics.length} core topics</p>
          </Link>
        ))}
      </div>
    </>
  );
}

export function OverviewPage({ session }: { session: AuthSession | null }) {
  const result = useOverview(session);

  if (!session) {
    return (
      <>
        <HeroBanner />
        <div className="notice">
          <p>
            <strong>RVCE Access:</strong> Sign in with your <code>@rvce.edu.in</code> account
            to select your section and unlock personalized progress.{' '}
            <Link to="/login">Sign in</Link>
          </p>
        </div>
        <VirtualLabFeatureCard />
        <UnitDirectoryCards />
        <AINotice />
      </>
    );
  }

  if (result?.error) {
    return (
      <>
        <HeroBanner />
        <section className="card">
          <p role="alert">{result.error}</p>
        </section>
        <VirtualLabFeatureCard />
        <UnitDirectoryCards />
      </>
    );
  }

  const data = result?.data;
  if (!data) {
    return (
      <>
        <HeroBanner />
        <section className="card">
          <p role="status">Loading your course data...</p>
        </section>
      </>
    );
  }

  if (data.health) {
    return (
      <>
        <HeroBanner />
        <VirtualLabFeatureCard />
        <UnitDirectoryCards />
        <section className="card">
          <p className="eyebrow">ADMIN · SYSTEM HEALTH</p>
          <h2>Platform status</h2>
          <p>Email OTP delivery {data.health.smtpConfigured ? 'configured' : 'dev console mode'}</p>
          <p>PostgreSQL {data.health.postgres ? 'connected' : 'unavailable'}</p>
          <p>Redis {data.health.redis ? 'connected' : 'unavailable'}</p>
          <div className="controls">
            {session?.email.trim().toLowerCase() === 'asnemitha.cd25@rvce.edu.in' && (
              <Link className="button" to="/faculty/admin">Manage access</Link>
            )}
            <Link className="button secondary" to="/faculty">Open faculty workspace</Link>
          </div>
        </section>
        <AINotice />
      </>
    );
  }

  if (data.queues) {
    return (
      <>
        <HeroBanner />
        <section className="card">
          <p className="eyebrow">CS234AI / {session.role}</p>
          <h2>Course reviews</h2>
          <div className="cards">
            {Object.entries(data.queues).map(([key, count]) => (
              <Link className="card" key={key} to={queues[key][1]}>
                {queues[key][0]} ({count})
              </Link>
            ))}
          </div>
          {session.role === 'faculty' && (data.sections?.length ? (
            <p>Assigned sections {data.sections.join(', ')}. <Link to="/faculty/insights">Open class insights</Link></p>
          ) : (
            <p>No sections assigned yet.</p>
          ))}
          <Link className="button" to="/faculty">Open faculty workspace</Link>
        </section>
        <VirtualLabFeatureCard />
        <UnitDirectoryCards />
        <AINotice />
      </>
    );
  }

  const byMastery = (a: SyllabusTopic, b: SyllabusTopic) =>
    (data.mastery[a.id] ?? 0) - (data.mastery[b.id] ?? 0);
  const next = (topics: SyllabusTopic[]) =>
    topics.filter((t) => data.status[t.id] !== 'Mastered').sort(byMastery)[0];
  const recommended = next(allTopics);
  const weak = allTopics.filter((t) => t.id in data.mastery).sort(byMastery);
  const last = data.resume && findTopic(data.resume.topic)?.topic;
  const upcoming = data.assignments
    .filter((a) => Date.parse(a.deadline) >= Date.now())
    .sort((a, b) => Date.parse(a.deadline) - Date.parse(b.deadline));

  return (
    <>
      <HeroBanner />
      <VirtualLabFeatureCard />
      <section className="card">
        <p className="eyebrow">WELCOME, {session.name.toUpperCase()}</p>
        <div className="controls">
          {last && (
            <Link className="button" to={'/topics/' + last.id + '?step=' + data.resume?.step}>
              Continue {last.title}
            </Link>
          )}
          {recommended && (
            <Link className="button secondary" to={'/topics/' + recommended.id}>
              Next topic: {recommended.title}
            </Link>
          )}
        </div>
        <h2>Reviews due</h2>
        {!data.due.length && <p>No reviews due.</p>}
        {data.due.map((row) => (
          <p key={row.topic}>
            <Link to={'/topics/' + row.topic + '?step=practice'}>
              {findTopic(row.topic)?.topic.title ?? row.topic}
            </Link>
          </p>
        ))}
      </section>
      <h2>Course workspace</h2>
      <div className="cards">
        {units.map((unit) => {
          const topic = next(unit.topics);
          const scored = unit.topics.filter((t) => t.id in data.mastery);
          const mean = scored.reduce((sum, t) => sum + data.mastery[t.id], 0) / scored.length;
          return (
            <section key={unit.unit} className="card">
              <p className="eyebrow">UNIT {unit.unit} · {unit.co}</p>
              <h3><Link to={'/syllabus?unit=U' + unit.unit}>{unit.title}</Link></h3>
              <p>{unit.topics.length} topics {unit.hours != null && ' / ' + unit.hours + ' hours'}</p>
              <p>{scored.length ? Math.round(mean) + '% mastery across practised topics' : 'No practice recorded'}</p>
              {topic && <Link to={'/topics/' + topic.id}>Next: {topic.title}</Link>}
            </section>
          );
        })}
      </div>
      <div className="cards">
        <section className="card">
          <h2>Upcoming deadlines</h2>
          {!upcoming.length && <p>No upcoming deadlines.</p>}
          {upcoming.map((a) => (
            <p key={a.id}><Link to="/assignments">{a.title}</Link> {new Date(a.deadline).toLocaleString()}</p>
          ))}
        </section>
        <section className="card">
          <h2>Announcements</h2>
          {!data.announcements.length && <p>No announcements yet.</p>}
          {data.announcements.map((a) => (
            <p key={a.id}><Link to="/announcements">{a.title}</Link></p>
          ))}
        </section>
        <section className="card">
          <h2>Lab progress</h2>
          <p><Link to="/prelab">Lab preparation submitted</Link> {data.prelabs.length} of 8</p>
          <p><Link to="/lab-notebook">Experiments recorded</Link> {data.notebook.length}</p>
        </section>
        <section className="card">
          <h2>Lowest mastery</h2>
          {!weak.length && <p>Practise a topic to see your results here.</p>}
          {weak.slice(0, 3).map((t) => (
            <p key={t.id}><Link to={'/topics/' + t.id}>{t.title}</Link> {data.mastery[t.id]}%</p>
          ))}
        </section>
      </div>
      <AINotice />
    </>
  );
}

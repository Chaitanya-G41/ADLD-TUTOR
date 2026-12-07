import { Link } from 'react-router-dom';
import { AINotice } from '../components/AINotice';
import { units } from '../content';
import type { AuthSession } from '../types/domain';

interface OverviewPageProps {
  session: AuthSession | null;
}

export function OverviewPage({ session }: OverviewPageProps) {
  return (
    <>
      <p className="eyebrow">YOUR ENGINEERING NOTEBOOK</p>
      <h1>
        Make every bit
        <br />
        make sense.
      </h1>
      <p>Connect CS234AI theory to what happens on the next clock edge.</p>

      {!session && (
        <div className="notice">
          <p>
            <strong>RVCE Access:</strong> Sign in with your <code>@rvce.edu.in</code> account
            to select your section and unlock personalized progress.{' '}
            <Link to="/login">Sign in</Link>
          </p>
        </div>
      )}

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

      <h2>Course workspace</h2>
      <div className="cards">
        {units.map((unit) => (
          <Link to={`/syllabus#unit-${unit.unit}`} key={unit.unit}>
            <span className="eyebrow">
              UNIT {unit.unit} · {unit.co}
            </span>
            <h3>{unit.title}</h3>
            <p>{unit.topics.length} core topics</p>
          </Link>
        ))}
      </div>

      <AINotice />

      <section className="card">
        <h2>Content status</h2>
        <p>
          This development workspace uses the structured CS234AI syllabus with stable topic
          IDs and verified Givone reading pointers. Faculty videos from{' '}
          <code>@drkbadarinath4636</code> enter the Faculty Review Queue before appearing on
          topic pages.
        </p>
      </section>
    </>
  );
}

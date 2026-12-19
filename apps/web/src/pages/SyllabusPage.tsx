import { UnitMaterials } from '../components/UnitMaterials';
import { Link, useSearchParams } from 'react-router-dom';
import { SyllabusMap } from '../components/syllabus/SyllabusMap';
import { units } from '../content';

import { useOverview } from '../api/overview';
import type { AuthSession } from '../types/domain';

export function SyllabusPage({ session }: { session: AuthSession | null }) {
  const progress = useOverview(session?.role === 'student' ? session : null);
  const status = progress?.data?.status;
  const [params] = useSearchParams();
  const unit = units.find(u => 'U' + u.unit === params.get('unit'));
  return (
    <>
      <p className="eyebrow">CS234AI / SEMESTER III</p>
      <h1>Your learning map</h1>
      <p>Choose a unit, then a topic to start learning.</p>
      {progress?.error && <p role="alert">{progress.error}</p>}
      <SyllabusMap status={status} />
      {unit && session && <UnitMaterials key={session.userId + unit.unit} session={session} unit={unit.unit} />}
      <details className="card">
        <summary>Outline view</summary>
        {units.map(unit => (
          <section key={unit.unit}>
            <h2><Link to={'/syllabus?unit=U' + unit.unit}>Unit {unit.unit} &middot; {unit.title}</Link></h2>
            <ul>{unit.topics.map(topic => (
              <li key={topic.id}><Link to={`/topics/${topic.id}`}>{topic.title}</Link> {status?.[topic.id]}</li>
            ))}</ul>
          </section>
        ))}
      </details>
    </>
  );
}

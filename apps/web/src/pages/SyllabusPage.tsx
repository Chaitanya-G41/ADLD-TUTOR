import { Link } from 'react-router-dom';
import { SyllabusMap } from '../components/syllabus/SyllabusMap';
import { units } from '../content';

export function SyllabusPage() {
  return (
    <>
      <p className="eyebrow">CS234AI / SEMESTER III</p>
      <h1>Your learning map</h1>
      <p>Choose a unit, then a topic to start learning.</p>
      <SyllabusMap />
      <details className="card">
        <summary>Outline view</summary>
        {units.map(unit => (
          <section key={unit.unit}>
            <h2>Unit {unit.unit} &middot; {unit.title}</h2>
            <ul>{unit.topics.map(topic => (
              <li key={topic.id}><Link to={`/topics/${topic.id}`}>{topic.title}</Link></li>
            ))}</ul>
          </section>
        ))}
      </details>
    </>
  );
}

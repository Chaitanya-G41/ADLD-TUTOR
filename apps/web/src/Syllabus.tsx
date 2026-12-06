import { Link } from 'react-router-dom';
import { units } from './content';

export function Syllabus() {
  return (
    <>
      <p className="eyebrow">CS234AI / SEMESTER III</p>
      <h1>Your learning map</h1>
      <p>Five units. Build understanding one concept at a time.</p>
      {units.map((unit, index) => (
        <section key={unit.id}>
          <span className="eyebrow">UNIT {index + 1}</span>
          <h2>{unit.title}</h2>
          <div className="topics">
            {unit.topics.map((topic) => (
              <div key={topic}>
                {topic}
                {topic.toLowerCase().includes('register') && (
                  <Link to="/lab/register">Open register bench</Link>
                )}
              </div>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

import { Link, Route, Routes, useParams } from 'react-router-dom';
import { findSimulator, simulators } from './registry';
import './shared/shared.css';

function LabIndex() {
  return (
    <>
      <h1>Virtual lab</h1>
      <p>Pick a simulator. Each one runs a circuit or an algorithm one step at a time, so you can see what changes and why.</p>
      {simulators.length === 0 ? (
        <section>
          <h2>No simulators yet</h2>
          <p>Simulators appear here as soon as they are added to the project.</p>
        </section>
      ) : (
        <div className="cards lab-cards">
          {simulators.map((sim) => (
            <Link to={`/lab/${sim.id}`} key={sim.id}>
              <h3>{sim.title}</h3>
              <p>{sim.summary}</p>
              <p className="sim-meta">
                Unit {sim.unit}
                {sim.experiments?.length
                  ? `, lab experiment${sim.experiments.length > 1 ? 's' : ''} ${sim.experiments.join(', ')}`
                  : ''}
              </p>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

function LabSimulator() {
  const { id } = useParams();
  const sim = findSimulator(id);
  if (!sim) {
    return (
      <>
        <h1>That simulator is not in the lab</h1>
        <p>There is no simulator called “{id}”. Choose one from the lab page.</p>
        <Link to="/lab">Back to all simulators</Link>
      </>
    );
  }
  const Component = sim.component;
  return (
    <div className="sim-host">
      <Link className="sim-back" to="/lab">
        All simulators
      </Link>
      <Component />
    </div>
  );
}

export function LabRoutes() {
  return (
    <Routes>
      <Route index element={<LabIndex />} />
      <Route path=":id" element={<LabSimulator />} />
    </Routes>
  );
}

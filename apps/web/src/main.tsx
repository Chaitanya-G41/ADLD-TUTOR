import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Route, Routes } from 'react-router-dom';
import { useState } from 'react';
import { LabRoutes } from './simulators/LabRoutes';
import { Syllabus } from './Syllabus';
import { units } from './content';
import './style.css';

function Placeholder({ title, message }: { title: string; message: string }) {
  return (
    <>
      <p className="eyebrow">COURSE WORKSPACE</p>
      <h1>{title}</h1>
      <section>
        <h2>Coming after course setup</h2>
        <p>{message}</p>
        <Link to="/lab/register">Explore the register bench</Link>
      </section>
    </>
  );
}

function Home() {
  return (
    <>
      <p className="eyebrow">YOUR ENGINEERING NOTEBOOK</p>
      <h1>
        Make every bit
        <br />
        make sense.
      </h1>
      <p>Connect theory to what happens on the next clock edge.</p>
      <section className="feature">
        <div>
          <span className="eyebrow">EXPLORE THE VIRTUAL LAB</span>
          <h2>
            A small register.
            <br />A clearer understanding.
          </h2>
          <p>Step forward, rewind, and compare ring and Johnson counters.</p>
          <Link className="button" to="/lab/register">
            Open the register bench
          </Link>
        </div>
        <div className="diagram">
          1000
          <br />
          0100
          <br />
          0010
          <br />
          0001
        </div>
      </section>
      <h2>Course workspace</h2>
      <div className="cards">
        {units.map((unit, index) => (
          <Link to="/syllabus" key={unit.id}>
            <span className="eyebrow">UNIT {index + 1}</span>
            <h3>{unit.title}</h3>
            <p>{unit.topics.length} topic groups</p>
          </Link>
        ))}
      </div>
    </>
  );
}

const NAV_ITEMS: [string, string][] = [
  ['/', 'Overview'],
  ['/syllabus', 'Syllabus'],
  ['/lab', 'Virtual lab'],
  ['/practice', 'Practice'],
  ['/doubts', 'Doubt Hub'],
];

function Shell() {
  const [dark, setDark] = useState(false);

  return (
    <div data-theme={dark ? 'dark' : 'light'}>
      <header>
        <strong>
          ▥ ADLD<span> / tutor &amp; virtual lab</span>
        </strong>
        <button onClick={() => setDark(!dark)}>
          {dark ? 'Light' : 'Dark'} theme
        </button>
      </header>
      <aside>
        <p className="eyebrow">RVCE · CS234AI</p>
        {NAV_ITEMS.map(([path, title]) => (
          <NavLink end={path === '/'} to={path} key={path}>
            {title}
          </NavLink>
        ))}
      </aside>
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/syllabus" element={<Syllabus />} />
          <Route path="/lab/*" element={<LabRoutes />} />
          <Route
            path="/practice"
            element={
              <Placeholder
                title="Practice"
                message="Approved questions will appear after faculty content import."
              />
            }
          />
          <Route
            path="/doubts"
            element={
              <Placeholder
                title="Doubt Hub"
                message="College sign-in and server moderation are required before posting."
              />
            }
          />
        </Routes>
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <Shell />
  </BrowserRouter>,
);

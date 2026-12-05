import { Link } from 'react-router-dom';
import { units } from './content';
export function Syllabus() { return <><p className="eyebrow">CS234AI / SEMESTER III</p><h1>Your learning map</h1><p>Five units. Build understanding one concept at a time.</p>{units.map((u, i) => <section key={u.title}><span className="eyebrow">UNIT {i + 1}</span><h2>{u.title}</h2><div className="topics">{u.topics.map(t => <div key={t}>{t}{t.toLowerCase().includes('register') && <Link to="/lab">Open register bench</Link>}</div>)}</div></section>)}</>; }

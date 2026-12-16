/**
 * Explainer component.
 *
 * Renders the per-simulator explanation sentences (from
 * simulators/<id>/explain.ts) as a readable, card-based list. Used in the
 * TopicPage "Learn" step so students get a text-based explainer alongside
 * lecture videos and textbook pointers — no simulator interaction required.
 */
import { useMemo, useState } from 'react';
import { getExplainForSimulator } from '../../explain/explainer';

interface ExplainerProps {
  simulatorId: string | null;
  topicTitle: string;
  collapsedByDefault?: boolean;
}

export function Explainer({
  simulatorId,
  topicTitle,
  collapsedByDefault = false,
}: ExplainerProps) {
  const explain = useMemo(
    () => getExplainForSimulator(simulatorId ?? ''),
    [simulatorId],
  );
  const entries = useMemo(
    () => Object.entries(explain).sort(([a], [b]) => a.localeCompare(b)),
    [explain],
  );

  const [open, setOpen] = useState<boolean>(!collapsedByDefault);

  if (entries.length === 0) {
    return null;
  }

  return (
    <section className="card" style={{ margin: 20, padding: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>How {topicTitle} works</h2>
        <button
          type="button"
          className="secondary"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
        >
          {open ? 'Collapse explainer' : 'Show explainer'}
        </button>
      </div>
      {!open ? null : (
        <>
          <p className="eyebrow" style={{ marginTop: 0 }}>
            Concept-by-concept walkthrough
          </p>
          <ul style={{ paddingLeft: 20, margin: 0, lineHeight: 1.7 }}>
            {entries.map(([key, sentence]) => (
              <li key={key} style={{ marginBottom: 8 }}>
                <code style={{ fontSize: '0.85em', color: 'var(--text-muted)' }}>{key}</code>{' '}
                {sentence}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

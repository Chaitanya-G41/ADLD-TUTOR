import { useEffect, useRef } from 'react';
import type { TraceStep } from '../../../../../packages/engines-ts/trace';
import './shared.css';

export interface StateColumn {
  key: string;
  label: string;
}

interface StateTableProps {
  steps: TraceStep[];
  columns: StateColumn[];
  current: number;
  onSelect: (step: number) => void;
  caption: string;
}

const show = (value: unknown) => (value === null || value === undefined ? '\u2013' : Array.isArray(value) ? value.join(', ') : String(value));
const shorten = (text: string) => (text.length > 36 ? `${text.slice(0, 33)}\u2026` : text);

/** The textbook-style table of every step. The current row is marked and any row can be clicked to jump to it. */
export function StateTable({ steps, columns, current, onSelect, caption }: StateTableProps) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = box.current;
    const row = container?.querySelector<HTMLElement>('tr.now');
    if (!container || !row) return;
    if (current === 0) {
      container.scrollTop = 0;
      return;
    }
    const header = container.querySelector('thead')?.getBoundingClientRect().height ?? 0;
    const top = row.offsetTop - header;
    const bottom = row.offsetTop + row.offsetHeight;
    if (top < container.scrollTop) container.scrollTop = top;
    else if (bottom > container.scrollTop + container.clientHeight) container.scrollTop = bottom - container.clientHeight;
  }, [current]);
  return (
    <div className="statetable" ref={box}>
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Step</th>
            {columns.map((c) => (
              <th scope="col" key={c.key}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {steps.map((step) => (
            <tr key={step.index} aria-current={step.index === current ? 'step' : undefined} className={step.index === current ? 'now' : ''}>
              <th scope="row">
                <button type="button" onClick={() => onSelect(step.index)}>
                  {step.label}
                </button>
              </th>
              {columns.map((c) => (
                <td key={c.key} className={step.changed.includes(c.key) ? 'changed' : ''} title={show(step.state[c.key]).length > 36 ? show(step.state[c.key]) : undefined}>
                  {shorten(show(step.state[c.key]))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

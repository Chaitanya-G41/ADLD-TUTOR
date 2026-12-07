import type { TutorCitation } from '../../types/domain';

interface SourceCitationsProps {
  citations?: TutorCitation[];
}

export function SourceCitations({ citations }: SourceCitationsProps) {
  if (!citations || citations.length === 0) {
    return (
      <p style={{ margin: '6px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
        No retrieved course citations returned for this reply.
      </p>
    );
  }

  return (
    <div className="topic-item" style={{ marginTop: 8, padding: 10 }}>
      <span className="eyebrow" style={{ marginBottom: 4 }}>
        RETRIEVED COURSE SOURCES
      </span>
      <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
        {citations.map((cit, idx) => (
          <li key={`${cit.title}-${idx}`}>
            <strong>{cit.title}</strong>
            {cit.section ? ` · §${cit.section}` : ''}
            {cit.page ? ` · p. ${cit.page}` : ''}{' '}
            <span className="badge neutral">{cit.sourceType}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

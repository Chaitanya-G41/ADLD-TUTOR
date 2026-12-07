interface AINoticeProps {
  compact?: boolean;
  mode?: 'retrieval-only' | 'ai-assisted' | 'disabled';
}

export function AINotice({ compact = false, mode = 'disabled' }: AINoticeProps) {
  const label =
    mode === 'ai-assisted'
      ? 'AI-assisted preview'
      : mode === 'retrieval-only'
        ? 'Retrieval-only mode (no generative model active)'
        : 'AI features are disabled until college configuration is complete';

  return (
    <aside className="notice" role="note" aria-label="AI usage notice">
      <p>
        <strong>{label}.</strong>{' '}
        {compact
          ? 'Verify circuit values and formulas against your lab manual and faculty notes.'
          : 'Responses are grounded in approved CS234AI syllabus materials and never replace faculty instruction. Do not share personal secrets or assessment keys.'}
      </p>
    </aside>
  );
}

interface HintLadderProps {
  hints?: [string, string, string, string];
  attempts: number;
  highestUnlocked: 0 | 1 | 2 | 3 | 4;
  viewedLevel3: boolean;
  examMode: boolean;
  onRequestHint: (level: 1 | 2 | 3 | 4) => void;
}

const LEVEL_TITLES = [
  'Level 1 · Concept nudge',
  'Level 2 · Formula / rule',
  'Level 3 · Intermediate step',
  'Level 4 · Full worked solution',
] as const;

export function HintLadder({
  hints,
  attempts,
  highestUnlocked,
  viewedLevel3,
  examMode,
  onRequestHint,
}: HintLadderProps) {
  if (examMode) {
    return (
      <section className="card">
        <p className="eyebrow">HINT LADDER · EXAM MODE</p>
        <p style={{ margin: 0 }}>
          Hints are disabled while Exam Mode is active. Switch back to Study Mode to
          unlock progressive hints.
        </p>
      </section>
    );
  }

  const level4Eligible = attempts >= 2 && viewedLevel3;

  return (
    <section className="card">
      <div className="controls" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <div>
          <p className="eyebrow">4-LEVEL HINT LADDER</p>
          <h3 style={{ margin: 0 }}>Progressive Guidance</h3>
        </div>
        <span className="badge neutral">Attempts: {attempts}</span>
      </div>

      <div className="table-list">
        {LEVEL_TITLES.map((title, idx) => {
          const level = (idx + 1) as 1 | 2 | 3 | 4;
          const unlocked = highestUnlocked >= level;
          const previousDone = level === 1 || highestUnlocked >= level - 1;
          const canUnlock =
            level < 4 ? previousDone : previousDone && level4Eligible;

          const hintText = hints?.[idx];

          return (
            <div
              key={level}
              className={`hint-step ${unlocked ? 'unlocked' : 'locked'}`}
            >
              <div className="controls" style={{ justifyContent: 'space-between' }}>
                <strong>{title}</strong>
                {unlocked ? (
                  <span className="badge success">Unlocked</span>
                ) : (
                  <button
                    type="button"
                    className="secondary"
                    disabled={!canUnlock}
                    onClick={() => onRequestHint(level)}
                  >
                    Reveal Level {level}
                  </button>
                )}
              </div>

              {unlocked ? (
                <p style={{ margin: '8px 0 0' }}>
                  {hintText ??
                    'Hint text is stored on the server and revealed progressively when connected.'}
                </p>
              ) : level === 4 && !level4Eligible ? (
                <p style={{ margin: '8px 0 0', fontSize: 13 }}>
                  Locked until you submit at least <strong>2 real attempts</strong> (
                  {Math.min(attempts, 2)}/2) and view <strong>Level 3</strong>.
                </p>
              ) : !previousDone ? (
                <p style={{ margin: '8px 0 0', fontSize: 13 }}>
                  Unlock Level {level - 1} first.
                </p>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}

interface HintLadderProps {
  unlockedHints: Partial<Record<1 | 2 | 3 | 4, string>>;
  attempts: number;
  viewedLevel3: boolean;
  examMode: boolean;
  loadingLevel: number | null;
  hintError: string | null;
  onRequestHint: (level: 1 | 2 | 3 | 4) => void;
}

const LEVEL_TITLES = [
  'Level 1 · Concept nudge',
  'Level 2 · Formula / rule',
  'Level 3 · Intermediate step',
  'Level 4 · Full worked solution',
] as const;

export function HintLadder({
  unlockedHints,
  attempts,
  viewedLevel3,
  examMode,
  loadingLevel,
  hintError,
  onRequestHint,
}: HintLadderProps) {
  if (examMode) {
    return (
      <section className="card">
        <p className="eyebrow">HINT LADDER · EXAM MODE</p>
        <p style={{ margin: 0 }}>
          Hints are disabled on the server while Exam Mode is active. Submit your exam or
          switch back to Study Mode to unlock progressive hints.
        </p>
      </section>
    );
  }

  const level4Eligible = attempts >= 2 && viewedLevel3;
  const highestUnlocked = ([4, 3, 2, 1] as const).find(
    (lvl) => unlockedHints[lvl] !== undefined,
  ) ?? 0;

  return (
    <section className="card">
      <div className="controls" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <div>
          <p className="eyebrow">4-LEVEL HINT LADDER (SERVER-ENFORCED)</p>
          <h3 style={{ margin: 0 }}>Progressive Guidance</h3>
        </div>
        <span className="badge neutral">Attempts: {attempts}</span>
      </div>

      {hintError && (
        <div className="notice danger" role="alert" style={{ marginBottom: 12 }}>
          <p>{hintError}</p>
        </div>
      )}

      <div className="table-list">
        {LEVEL_TITLES.map((title, idx) => {
          const level = (idx + 1) as 1 | 2 | 3 | 4;
          const hintText = unlockedHints[level];
          const unlocked = hintText !== undefined;
          const previousDone = level === 1 || highestUnlocked >= level - 1;
          const canUnlock =
            level < 4 ? previousDone : previousDone && level4Eligible;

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
                    disabled={!canUnlock || loadingLevel === level}
                    onClick={() => onRequestHint(level)}
                  >
                    {loadingLevel === level ? 'Unlocking...' : `Reveal Level ${level}`}
                  </button>
                )}
              </div>

              {unlocked ? (
                <p style={{ margin: '8px 0 0' }}>{hintText}</p>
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

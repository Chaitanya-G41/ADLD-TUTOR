import { useEffect, useState, type FormEvent } from 'react';
import { allTopics, units } from '../../content';
import {
  detectOffTopicNudge,
  findSimilarThreads,
  searchSimilarDoubts,
  validateImageAttachment,
  type SimilarDoubtMatch,
} from '../../services/doubts';
import { getActiveSnapshot } from '../../services/snapshot';
import type {
  AuthSession,
  DoubtThread,
  SimulatorSnapshot,
} from '../../types/domain';
import { DuplicateSuggestions } from './DuplicateSuggestions';
import { ThreadEtiquette } from './ThreadEtiquette';

interface DoubtComposerProps {
  session: AuthSession | null;
  existingThreads: DoubtThread[];
  defaultTopicId?: string;
  initialTitle?: string;
  initialDescription?: string;
  initialSnapshot?: SimulatorSnapshot | null;
  onCreated: (thread: DoubtThread) => void;
  onJumpToThread: (threadId: string) => void;
  onSubmitThread: (params: {
    title: string;
    description: string;
    whereStuck: string;
    unit: number;
    topicId: string;
    isAnonymous: boolean;
    imageDataUrl?: string;
    imageName?: string;
    snapshot?: SimulatorSnapshot | null;
    session: AuthSession | null;
  }) => Promise<DoubtThread>;
}

export function DoubtComposer({
  session,
  existingThreads,
  defaultTopicId,
  initialTitle = '',
  initialDescription = '',
  initialSnapshot,
  onCreated,
  onJumpToThread,
  onSubmitThread,
}: DoubtComposerProps) {
  const initialTopic =
    allTopics.find((t) => t.id === defaultTopicId) ?? allTopics[0];
  const initialUnit =
    units.find((u) => u.topics.some((t) => t.id === initialTopic?.id))?.unit ?? 1;

  const [title, setTitle] = useState(initialTitle);
  const [whereStuck, setWhereStuck] = useState('');
  const [description, setDescription] = useState(initialDescription);
  const [unit, setUnit] = useState(initialUnit);
  const [topicId, setTopicId] = useState(initialTopic?.id ?? 'U1-SIGNED');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [imageDataUrl, setImageDataUrl] = useState<string | undefined>(undefined);
  const [imageName, setImageName] = useState<string | undefined>(undefined);
  const [imageError, setImageError] = useState<string | null>(null);
  const [attachedSnapshot, setAttachedSnapshot] = useState<SimulatorSnapshot | null>(
    () => initialSnapshot ?? getActiveSnapshot(),
  );
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [remoteSimilar, setRemoteSimilar] = useState<SimilarDoubtMatch[]>([]);

  useEffect(() => {
    if (initialTitle) setTitle(initialTitle);
  }, [initialTitle]);

  useEffect(() => {
    if (initialDescription) setDescription(initialDescription);
  }, [initialDescription]);

  useEffect(() => {
    if (initialSnapshot) setAttachedSnapshot(initialSnapshot);
  }, [initialSnapshot]);

  useEffect(() => {
    const clean = title.trim();
    if (clean.length < 3) {
      setRemoteSimilar([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const matches = await searchSimilarDoubts(clean, topicId);
      if (!cancelled) {
        setRemoteSimilar(matches);
      }
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [title, topicId]);

  const unitTopics =
    units.find((u) => u.unit === unit)?.topics ?? allTopics;
  const localDuplicates = findSimilarThreads(title, existingThreads);
  const seenDuplicateIds = new Set(localDuplicates.map((d) => d.id));
  const duplicates: Array<DoubtThread | SimilarDoubtMatch> = [
    ...localDuplicates,
    ...remoteSimilar.filter((m) => !seenDuplicateIds.has(m.id)),
  ].slice(0, 5);
  const offTopicNudge = detectOffTopicNudge(title, description);

  function handleUnitChange(nextUnit: number) {
    setUnit(nextUnit);
    const firstTopic = units.find((u) => u.unit === nextUnit)?.topics[0];
    if (firstTopic) setTopicId(firstTopic.id);
  }

  async function handleFileChange(file: File | undefined) {
    setImageError(null);
    if (!file) {
      setImageDataUrl(undefined);
      setImageName(undefined);
      return;
    }
    const res = await validateImageAttachment(file);
    if (res.error) {
      setImageError(res.error);
      return;
    }
    setImageDataUrl(res.dataUrl);
    setImageName(res.name);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    if (title.trim().length < 5) {
      setFormError('Please provide a descriptive title (at least 5 characters).');
      return;
    }
    if (description.trim().length < 10) {
      setFormError('Please describe what you tried and where you got stuck.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await onSubmitThread({
        title,
        description,
        whereStuck,
        unit,
        topicId,
        isAnonymous,
        imageDataUrl,
        imageName,
        snapshot: attachedSnapshot,
        session,
      });
      setTitle('');
      setDescription('');
      setWhereStuck('');
      setImageDataUrl(undefined);
      setImageName(undefined);
      onCreated(created);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Could not post doubt right now.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="card">
      <p className="eyebrow">ASK A STRUCTURED DOUBT</p>
      <h2>Post to Doubt Hub</h2>
      <ThreadEtiquette />

      <form onSubmit={handleSubmit} className="table-list">
        <div className="controls">
          <label className="field">
            Unit
            <select
              value={unit}
              onChange={(e) => handleUnitChange(Number(e.target.value))}
            >
              {units.map((u) => (
                <option key={u.unit} value={u.unit}>
                  Unit {u.unit}: {u.title}
                </option>
              ))}
            </select>
          </label>

          <label className="field" style={{ flex: 1 }}>
            Topic
            <select
              value={topicId}
              onChange={(e) => setTopicId(e.target.value)}
            >
              {unitTopics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.id} — {t.title}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="field">
          Doubt title
          <input
            type="text"
            required
            placeholder="e.g. Why does 7483 Cout = 0 when computing 4 - 6?"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>

        <DuplicateSuggestions
          suggestions={duplicates}
          onSelectThread={onJumpToThread}
        />

        <label className="field">
          What I tried
          <textarea
            rows={4}
            required
            placeholder="Share your inputs, expected bits/waveforms, observed result, and where your reasoning diverged..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>

        <label className="field">Where I got stuck
          <textarea required maxLength={4000} value={whereStuck} onChange={e => setWhereStuck(e.target.value)} />
        </label>

        {offTopicNudge && (
          <div className="notice warn" role="status">
            <p>
              <strong>Topic check:</strong> {offTopicNudge}
            </p>
          </div>
        )}

        <div className="topic-item">
          <div className="controls" style={{ justifyContent: 'space-between' }}>
            <strong>Simulator Snapshot Attachment</strong>
            <div className="controls" style={{ gap: 8 }}>
              <button
                type="button"
                className="secondary"
                onClick={() => setAttachedSnapshot(getActiveSnapshot())}
              >
                Pull latest simulator snapshot
              </button>
              {attachedSnapshot && (
                <button
                  type="button"
                  className="ghost"
                  onClick={() => setAttachedSnapshot(null)}
                >
                  Remove snapshot
                </button>
              )}
            </div>
          </div>

          {attachedSnapshot ? (
            <div style={{ marginTop: 8 }}>
              <div className="topic-meta">
                <span className="badge success">Attached</span>
                <span className="badge neutral">{attachedSnapshot.simulatorTitle}</span>
                <span className="mono" style={{ fontSize: 12 }}>
                  {attachedSnapshot.stateSummary}
                </span>
              </div>
              <pre className="example-box mono" style={{ marginTop: 8 }}>
                {JSON.stringify(attachedSnapshot.payload, null, 2)}
              </pre>
            </div>
          ) : (
            <p style={{ margin: '6px 0 0', fontSize: 13 }}>
              No simulator snapshot captured yet. Use <strong>Capture snapshot</strong> on
              any Virtual Lab or Topic Try bench to attach it automatically.
            </p>
          )}
        </div>

        <div className="controls" style={{ justifyContent: 'space-between' }}>
          <label className="field">
            Optional image attachment (PNG/JPG/WebP, max 2 MB)
            <input
              type="file"
              accept="image/*"
              onChange={(e) => handleFileChange(e.target.files?.[0])}
            />
          </label>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={isAnonymous}
              onChange={(e) => setIsAnonymous(e.target.checked)}
            />
            <span>
              Post anonymously. Only admins can reveal your identity with a recorded reason. Keep identifying details out of your text and snapshot.
            </span>
          </label>
        </div>

        {imageError && (
          <div className="notice danger" role="alert">
            <p>{imageError}</p>
          </div>
        )}

        {imageDataUrl && (
          <div className="topic-item">
            <div className="controls" style={{ justifyContent: 'space-between' }}>
              <span className="badge neutral">Image: {imageName}</span>
              <button
                type="button"
                className="ghost"
                onClick={() => {
                  setImageDataUrl(undefined);
                  setImageName(undefined);
                }}
              >
                Remove image
              </button>
            </div>
            <img
              src={imageDataUrl}
              alt="Doubt attachment preview"
              style={{ maxWidth: 280, maxHeight: 180, borderRadius: 6, marginTop: 8 }}
            />
          </div>
        )}

        {formError && (
          <div className="notice danger" role="alert">
            <p>{formError}</p>
          </div>
        )}

        <div className="controls">
          <button type="submit" disabled={submitting}>
            {submitting ? 'Posting...' : 'Post doubt'}
          </button>
        </div>
      </form>
    </section>
  );
}

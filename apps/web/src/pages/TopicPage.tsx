import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../api/http';
import { fetchPublishedVideosForTopic } from '../api/faculty';
import { AITutorPanel } from '../components/ai-tutor/AITutorPanel';
import { Explainer } from '../components/explainer/Explainer';
import { findTopic } from '../content';
import { captureSnapshotFromDom, getActiveSnapshot } from '../services/snapshot';
import { findSimulator } from '../simulators/registry';
import '../simulators/shared/shared.css';
import type { AuthSession, TopicStep, VideoQueueItem } from '../types/domain';
import { DoubtHubWorkspace } from './DoubtHubPage';
import { PracticeWorkspace } from './PracticePage';

const STEPS: { id: TopicStep; num: number; label: string; summary: string }[] = [
  { id: 'learn', num: 1, label: 'Learn', summary: 'Video chapters & textbook pointers' },
  { id: 'try', num: 2, label: 'Try', summary: 'Interactive virtual bench' },
  { id: 'predict', num: 3, label: 'Predict', summary: 'Check intuition before stepping' },
  { id: 'practice', num: 4, label: 'Practice', summary: 'Auto-checked problems & hints' },
  { id: 'doubts', num: 5, label: 'Doubts', summary: 'Structured peer & TA Q&A' },
];

function isTopicStep(value: string | null): value is TopicStep {
  return value === 'learn' || value === 'try' || value === 'predict' || value === 'practice' || value === 'doubts';
}

export function TopicPage({ session = null }: { session?: AuthSession | null }) {
  const { topicId } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const found = findTopic(topicId);
  const rawStep = searchParams.get('step');
  const activeStep: TopicStep = isTopicStep(rawStep) ? rawStep : 'learn';

  const [publishedVideos, setPublishedVideos] = useState<VideoQueueItem[]>([]);
  const [activeVideoIndex, setActiveVideoIndex] = useState(0);
  const [progressMessage, setProgressMessage] = useState('');
  useEffect(() => {
    setProgressMessage('');
    if (!found || session?.role !== 'student') return;
    let active = true;
    apiFetch('/api/learning/' + found.topic.id + '/' + activeStep, {method: 'POST'})
      .then(r => { if (!r.ok) throw Error(); })
      .catch(() => { if (active) setProgressMessage('Could not save your place.'); });
    return () => { active = false; };
  }, [found?.topic.id, activeStep, session?.userId, session?.role]);
  const [openedLearn, setOpenedLearn] = useState<string>();
  useEffect(() => {
    if (activeStep === 'learn') setOpenedLearn(topicId);
  }, [activeStep, topicId]);
  const [activeChapterSeconds, setActiveChapterSeconds] = useState(0);
  const [predictionNote, setPredictionNote] = useState('');
  const [snapshotNotice, setSnapshotNotice] = useState<string | null>(null);
  const simHostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!found) return;
    setPublishedVideos([]);
    setActiveVideoIndex(0);
    setActiveChapterSeconds(0);
    let cancelled = false;
    fetchPublishedVideosForTopic(found.topic.id).then((res) => {
      if (!cancelled) setPublishedVideos(res.videos);
    });
    return () => {
      cancelled = true;
    };
  }, [found?.topic.id]);

  if (!found) {
    return (
      <section className="card">
        <p className="eyebrow">TOPIC NOT FOUND</p>
        <h1>Unknown topic ID</h1>
        <p>The topic you requested does not exist in the CS234AI syllabus.</p>
        <Link className="button" to="/syllabus">
          Back to syllabus
        </Link>
      </section>
    );
  }

  const { unit, topic } = found;
  const activeVideo = publishedVideos[activeVideoIndex] ?? null;

  function selectStep(step: TopicStep) {
    setSearchParams({ step });
  }

  return (
    <>
      <div className="topic-meta">
        <Link to={'/syllabus?unit=U' + unit.unit}>Syllabus</Link>
        <span>/</span>
        <span>Unit {unit.unit}</span>
        <span className="badge">{topic.id}</span>
        <span className="badge neutral">{topic.co}</span>
      </div>

      <h1 style={{ marginTop: 10 }}>{topic.title}</h1>
      <p>
        Unit {unit.unit}: {unit.title}
      </p>

      <nav className="step-rail" aria-label="Topic 5-step learning rail">
        {STEPS.map((step) => (
          <button
            key={step.id}
            type="button"
            className={`step-tab ${activeStep === step.id ? 'active' : ''}`}
            aria-current={activeStep === step.id ? 'step' : undefined}
            onClick={() => selectStep(step.id)}
          >
            <small>STEP {step.num}</small>
            <strong>{step.label}</strong>
            <span>{step.summary}</span>
          </button>
        ))}
      </nav>

      {session?.role === 'student' && activeStep === 'learn' &&
        <button className="secondary" onClick={async () => {
          try {
            const res = await apiFetch('/api/learning/' + topic.id + '/learned', {method: 'POST'});
            if (!res.ok) throw Error();
            setProgressMessage('Learning recorded.');
          } catch { setProgressMessage('Could not save progress. Please retry.'); }
        }}>Mark learned</button>}
      {progressMessage && <p role="status">{progressMessage}</p>}
      {activeStep === 'try' && openedLearn !== topic.id && (
        <p className="notice">New to this topic? <Link to="?step=learn">Start with Learn</Link> before trying the bench.</p>
      )}
      {activeStep === 'learn' && publishedVideos.length > 1 && (
        <label>Lecture
          <select value={activeVideoIndex} onChange={event => {
            setActiveVideoIndex(Number(event.target.value));
            setActiveChapterSeconds(0);
          }}>
            {publishedVideos.map((video, index) => (
              <option key={video.youtubeVideoId ?? index} value={index}>{video.title}</option>
            ))}
          </select>
        </label>
      )}
      {activeStep === 'learn' && (
        <div className="split-grid">
          <div className="table-list">
            <section className="card" style={{ margin: 0 }}>
              <p className="eyebrow">LECTURE VIDEO & CHAPTERS</p>
            {activeVideo ? (
              <>
                <h2>{activeVideo.title}</h2>
                {activeVideo.youtubeVideoId ? (
                  <div className="video-stage" style={{ padding: 0, overflow: 'hidden' }}>
                    <iframe
                      title={activeVideo.title}
                      width="100%"
                      height="100%"
                      style={{ border: 0 }}
                      src={`https://www.youtube-nocookie.com/embed/${activeVideo.youtubeVideoId}?start=${activeChapterSeconds}`}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                ) : (
                  <div className="video-stage">
                    <p className="mono" style={{ marginBottom: 8 }}>
                      CHAPTER SEEK: {Math.floor(activeChapterSeconds / 60)}:
                      {String(activeChapterSeconds % 60).padStart(2, '0')}
                    </p>
                    <strong>{activeVideo.title}</strong>
                    <p style={{ marginTop: 8 }}>
                      Published via Faculty Review Queue preview. Live YouTube playback embeds
                      once a verified video ID is attached in the faculty video queue.
                    </p>
                  </div>
                )}

                <h3 style={{ marginTop: 18 }}>Chapter timestamps</h3>
                <div className="chapter-list">
                  {activeVideo.chapters.map((chapter, idx) => (
                    <button
                      key={`${chapter.time}-${idx}`}
                      type="button"
                      className={`chapter-btn ${activeChapterSeconds === chapter.seconds ? 'active' : ''}`}
                      onClick={() => setActiveChapterSeconds(chapter.seconds)}
                    >
                      <span className="mono">{chapter.time}</span>
                      <span>{chapter.label}</span>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <h2>Awaiting faculty-approved video</h2>
                <div className="video-stage">
                  <strong>No published lecture video linked to {topic.id} yet</strong>
                  <p style={{ marginTop: 10 }}>
                    Videos from <code>@drkbadarinath4636</code> enter the Faculty Review Queue
                    first so topic tags and chapter timestamps are verified before students see
                    them.
                  </p>
                </div>
                <p style={{ marginTop: 14 }}>
                  Faculty can review and publish videos in the{' '}
                  <Link to="/faculty/videos">YouTube RSS Review Queue</Link>.
                </p>
              </>
            )}
            </section>

            <Explainer
              simulatorId={topic.simulatorId}
              topicTitle={topic.title}
              collapsedByDefault
            />
          </div>

          <div className="table-list">
            <section className="card" style={{ margin: 0 }}>
              <p className="eyebrow">TEXTBOOK READING POINTERS</p>
              <h2>Givone & Hamacher</h2>
              {topic.readings.length > 0 ? (
                <div className="table-list">
                  {topic.readings.map((reading) => (
                    <div className="topic-item" key={`${reading.book}-${reading.section}`}>
                      <span className="badge success">Verified pointer</span>
                      <strong>
                        {reading.book} §{reading.section} — {reading.label}
                      </strong>
                      <p style={{ margin: 0, fontSize: 13 }}>
                        Bibliographic pointer only; refer to your textbook copy or library
                        edition.
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="notice warn">
                  <p>
                    <strong>
                      Primary reference:{' '}
                      {topic.primaryBook === 'Hamacher'
                        ? 'Hamacher et al., Computer Organization and Embedded Systems'
                        : 'Givone, Digital Principles and Design'}
                      .
                    </strong>{' '}
                    Exact chapter/section numbers for {topic.id} await verification from
                    the official syllabus/textbook files.
                  </p>
                </div>
              )}
            </section>

            <AITutorPanel
              context={{
                unit: unit.unit,
                topicId: topic.id,
                topicTitle: topic.title,
                step: activeStep,
                snapshot: getActiveSnapshot(),
              }}
            />
          </div>
        </div>
      )}

      {activeStep === 'try' && (() => {
        const simulator = topic.simulatorId ? findSimulator(topic.simulatorId) : undefined;
        const SimComponent = simulator?.component;
        return (
          <div className="table-list">
            <div className="sim-host" ref={simHostRef}>
              {SimComponent ? (
                <>
                  <div className="controls" style={{ justifyContent: 'space-between' }}>
                    <p className="eyebrow" style={{ margin: 0 }}>
                      STEP 2 · INTERACTIVE BENCH ({simulator.title.toUpperCase()})
                    </p>
                    <div className="controls" style={{ gap: 8 }}>
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => {
                          const snap = captureSnapshotFromDom({
                            simulatorId: simulator.id,
                            simulatorTitle: simulator.title,
                            topicId: topic.id,
                            route: `/topic/${topic.id}?step=try`,
                            container: simHostRef.current,
                          });
                          setSnapshotNotice(`Captured snapshot: ${snap.stateSummary}`);
                        }}
                      >
                        Capture snapshot
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const snap = captureSnapshotFromDom({
                            simulatorId: simulator.id,
                            simulatorTitle: simulator.title,
                            topicId: topic.id,
                            route: `/topic/${topic.id}?step=try`,
                            container: simHostRef.current,
                          });
                          navigate('/doubts', {
                            state: {
                              topicId: topic.id,
                              title: `Help with ${simulator.title} (${topic.id})`,
                              snapshot: snap,
                            },
                          });
                        }}
                      >
                        Ask Doubt with snapshot
                      </button>
                    </div>
                  </div>
                  {snapshotNotice && (
                    <div className="notice success" role="status">
                      <p>{snapshotNotice}</p>
                    </div>
                  )}
                  <SimComponent />
                </>
              ) : (
                <section className="card">
                  <p className="eyebrow">STEP 2 · INTERACTIVE BENCH</p>
                  <h2>Interactive simulator slot ({topic.id})</h2>
                  <p>
                    This slot automatically mounts the topic simulator from{' '}
                    <code>src/simulators/</code> once its simulator module is merged.
                  </p>
                  <Link className="button" to="/lab">
                    Browse available lab simulators
                  </Link>
                </section>
              )}
            </div>

            <AITutorPanel
              context={{
                unit: unit.unit,
                topicId: topic.id,
                topicTitle: topic.title,
                step: activeStep,
                snapshot: getActiveSnapshot(),
              }}
            />
          </div>
        );
      })()}

      {activeStep === 'predict' && (
        <section className="card">
          <p className="eyebrow">STEP 3 · PREDICT BEFORE RUNNING</p>
          <h2>Form your hypothesis first</h2>
          <p>
            Before stepping the simulator in <strong>Try</strong>, write down the next two
            states or output bits you expect for <strong>{topic.title}</strong>.
          </p>
          <label className="field">
            Your prediction notes (local scratchpad)
            <textarea
              rows={4}
              placeholder="Example: Starting from 0001 in Johnson mode, next edge shifts in ~Q3 = 1 -> 0011..."
              value={predictionNote}
              onChange={(e) => setPredictionNote(e.target.value)}
            />
          </label>
          <div className="controls" style={{ marginTop: 14 }}>
            <button type="button" onClick={() => selectStep('try')}>
              Verify in Try bench
            </button>
            <button type="button" className="secondary" onClick={() => selectStep('practice')}>
              Continue to Practice
            </button>
          </div>
        </section>
      )}

      {activeStep === 'practice' && (
        <PracticeWorkspace initialTopicId={topic.id} compactHeader />
      )}

      {activeStep === 'doubts' && (
        <DoubtHubWorkspace
          session={session}
          initialTopicId={topic.id}
          compactHeader
        />
      )}
    </>
  );
}

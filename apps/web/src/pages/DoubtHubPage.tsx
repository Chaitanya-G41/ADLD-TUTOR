import { useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { DoubtComposer } from '../components/doubts/DoubtComposer';
import { DoubtFeed } from '../components/doubts/DoubtFeed';
import {
  addDoubtReply,
  createDoubtThread,
  fetchDoubtThreadById,
  fetchDoubtThreads,
  fetchModerationQueue,
  flagThreadOffTrack,
  markReplyAsSolution,
  moderatePost,
  toggleReplyReaction,
  toggleThreadReaction,
  toggleVerifyReply,
  type ModerationQueueItem,
} from '../services/doubts';
import type {
  AuthSession,
  DoubtThread,
  SimulatorSnapshot,
} from '../types/domain';

interface DoubtEscalationState {
  topicId?: string;
  title?: string;
  description?: string;
  snapshot?: SimulatorSnapshot | null;
  escalatedTopicId?: string;
  escalatedTitle?: string;
  escalatedDescription?: string;
  escalatedSnapshot?: SimulatorSnapshot | null;
}

interface DoubtHubWorkspaceProps {
  session: AuthSession | null;
  initialTopicId?: string;
  compactHeader?: boolean;
}

export function DoubtHubWorkspace({
  session,
  initialTopicId = 'ALL',
  compactHeader = false,
}: DoubtHubWorkspaceProps) {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const escalated = (location.state as DoubtEscalationState | null) ?? null;

  const [threads, setThreads] = useState<DoubtThread[]>([]);
  const [fromBackend, setFromBackend] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [filterUnit, setFilterUnit] = useState<number | 'ALL'>('ALL');
  const [filterTopic, setFilterTopic] = useState<string>(initialTopicId);
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'solved' | 'unsolved'>('ALL');
  const [sortBy, setSortBy] = useState<'recent' | 'helpful'>('recent');
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedThreadId, setHighlightedThreadId] = useState<string | null>(
    searchParams.get('thread'),
  );
  const [threadLookupId, setThreadLookupId] = useState('');
  const [modQueue, setModQueue] = useState<ModerationQueueItem[]>([]);
  const [modReason, setModReason] = useState('');
  const [modFeedback, setModFeedback] = useState<string | null>(null);

  const isModerator =
    session?.role === 'faculty' ||
    session?.role === 'ta' ||
    session?.role === 'admin';

  useEffect(() => {
    setFilterTopic(initialTopicId);
  }, [initialTopicId]);

  useEffect(() => {
    const paramThread = searchParams.get('thread');
    if (paramThread) {
      setHighlightedThreadId(paramThread);
    }
  }, [searchParams]);

  async function load() {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetchDoubtThreads(highlightedThreadId);
      setThreads(res.threads);
      setFromBackend(res.fromBackend);
      if (res.error) setLoadError(res.error);
      if (isModerator) {
        setModQueue(await fetchModerationQueue());
      }
    } catch {
      setLoadError('Could not load doubt threads.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [isModerator]);

  async function handleJumpToThread(threadId: string) {
    const cleanId = threadId.trim();
    if (!cleanId) return;
    setLoadError(null);
    if (!threads.some((t) => t.id === cleanId)) {
      const loaded = await fetchDoubtThreadById(cleanId);
      if (!loaded) {
        setLoadError(`Could not find doubt thread "${cleanId}" on /api/doubts/threads/{id}.`);
        return;
      }
      setThreads((prev) =>
        prev.some((t) => t.id === loaded.id) ? prev : [loaded, ...prev],
      );
    }
    setHighlightedThreadId(cleanId);
    setFilterUnit('ALL');
    setFilterTopic('ALL');
    setFilterStatus('ALL');
    setSearchQuery('');
  }

  async function handleModerationAction(postId: string, action: 'restore' | 'hide') {
    const reason = modReason.trim() || `Moderator ${action}`;
    const res = await moderatePost(postId, action, reason);
    if (!res.ok) {
      setModFeedback(res.error ?? 'Moderation action failed.');
      return;
    }
    setModFeedback(`Post ${action === 'restore' ? 'restored' : 'hidden'}.`);
    setModReason('');
    setModQueue(await fetchModerationQueue());
  }

  return (
    <>
      {!compactHeader && (
        <>
          <p className="eyebrow">COMMUNITY &amp; PEER Q&amp;A · PHASE 3</p>
          <div className="controls" style={{ justifyContent: 'space-between' }}>
            <div>
              <h1>Doubt Hub</h1>
              <p>
                Ask structured ADLD questions, attach simulator snapshots, and review
                TA/faculty-verified solutions.
              </p>
            </div>
            <span className={`badge ${fromBackend ? 'success' : 'warn'}`}>
              {fromBackend
                ? 'Backend /api/doubts connected'
                : 'Feed list unavailable (thread API active)'}
            </span>
          </div>
        </>
      )}

      <DoubtComposer
        session={session}
        existingThreads={threads}
        defaultTopicId={
          escalated?.escalatedTopicId ??
          escalated?.topicId ??
          (initialTopicId !== 'ALL' ? initialTopicId : undefined)
        }
        initialTitle={escalated?.escalatedTitle ?? escalated?.title}
        initialDescription={escalated?.escalatedDescription ?? escalated?.description}
        initialSnapshot={escalated?.escalatedSnapshot ?? escalated?.snapshot}
        onSubmitThread={createDoubtThread}
        onCreated={(created) => {
          setThreads((prev) => [created, ...prev]);
          setHighlightedThreadId(created.id);
        }}
        onJumpToThread={handleJumpToThread}
      />

      {loadError && (
        <section className="notice warn" role="status">
          <div className="controls" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <p style={{ margin: 0 }}>{loadError}</p>
            <div className="controls" style={{ gap: 8 }}>
              <input
                type="text"
                aria-label="Open doubt thread by ID"
                placeholder="Thread ID (e.g. from notification link)"
                value={threadLookupId}
                onChange={(e) => setThreadLookupId(e.target.value)}
                style={{ minWidth: 210 }}
              />
              <button
                type="button"
                className="secondary"
                onClick={() => void handleJumpToThread(threadLookupId)}
              >
                Load Thread
              </button>
              <button type="button" className="ghost" onClick={load}>
                Retry Feed
              </button>
            </div>
          </div>
        </section>
      )}

      {loading ? (
        <section className="card">
          <p style={{ margin: 0 }}>Loading Doubt Hub threads...</p>
        </section>
      ) : (
        <DoubtFeed
          threads={threads}
          session={session}
          filterUnit={filterUnit}
          filterTopic={filterTopic}
          filterStatus={filterStatus}
          sortBy={sortBy}
          searchQuery={searchQuery}
          highlightedThreadId={highlightedThreadId}
          onFilterUnit={setFilterUnit}
          onFilterTopic={setFilterTopic}
          onFilterStatus={setFilterStatus}
          onSortBy={setSortBy}
          onSearchQuery={setSearchQuery}
          onToggleThreadReaction={async (id) => {
            try {
              setLoadError(null);
              setThreads(await toggleThreadReaction(id));
            } catch (err) {
              setLoadError(err instanceof Error ? err.message : 'Failed to react to thread.');
            }
          }}
          onFlagOffTrack={async (id) => {
            try {
              setLoadError(null);
              setThreads(await flagThreadOffTrack(id));
            } catch (err) {
              setLoadError(err instanceof Error ? err.message : 'Failed to flag thread.');
            }
          }}
          onAddReply={async (params) => {
            setLoadError(null);
            const next = await addDoubtReply(params);
            setThreads(next);
          }}
          onToggleReplyReaction={async (tid, rid) => {
            try {
              setLoadError(null);
              setThreads(await toggleReplyReaction(tid, rid));
            } catch (err) {
              setLoadError(err instanceof Error ? err.message : 'Failed to react to reply.');
            }
          }}
          onMarkSolution={async (tid, rid) => {
            try {
              setLoadError(null);
              setThreads(await markReplyAsSolution(tid, rid));
            } catch (err) {
              setLoadError(err instanceof Error ? err.message : 'Failed to mark solution.');
            }
          }}
          onToggleVerifyReply={async (tid, rid, role) => {
            try {
              setLoadError(null);
              setThreads(await toggleVerifyReply(tid, rid, role));
            } catch (err) {
              setLoadError(err instanceof Error ? err.message : 'Failed to verify reply.');
            }
          }}
        />
      )}

      {isModerator && (
        <section className="card" aria-label="Moderation queue">
          <div className="controls" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
            <div>
              <p className="eyebrow">TA &amp; FACULTY MODERATION</p>
              <h2 style={{ margin: 0 }}>Flagged Posts Queue ({modQueue.length})</h2>
            </div>
            <button
              type="button"
              className="secondary"
              onClick={async () => setModQueue(await fetchModerationQueue())}
            >
              Refresh queue
            </button>
          </div>
          {modFeedback && (
            <div className="notice success" role="status">
              <p>{modFeedback}</p>
            </div>
          )}
          {modQueue.length === 0 ? (
            <p style={{ margin: 0, fontSize: 14 }}>
              No flagged or hidden posts in the moderation queue.
            </p>
          ) : (
            <div className="table-list">
              <label className="field">
                Moderation audit reason
                <input
                  type="text"
                  placeholder="Reason recorded in audit log..."
                  value={modReason}
                  onChange={(e) => setModReason(e.target.value)}
                />
              </label>
              {modQueue.map((item) => (
                <div key={item.post_id} className="topic-item">
                  <div className="topic-meta">
                    <span className="badge warn">
                      Off-track flags: {item.off_track_count}
                    </span>
                    {item.hidden && <span className="badge danger">Hidden</span>}
                    <span className="mono" style={{ fontSize: 12 }}>
                      Thread {item.thread_id}
                    </span>
                  </div>
                  <p style={{ margin: '6px 0' }}>{item.body}</p>
                  <div className="controls">
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => handleModerationAction(item.post_id, 'restore')}
                    >
                      Restore post
                    </button>
                    <button
                      type="button"
                      className="ghost"
                      onClick={() => handleModerationAction(item.post_id, 'hide')}
                    >
                      Hide post
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </>
  );
}

export function DoubtHubPage({ session }: { session: AuthSession | null }) {
  return <DoubtHubWorkspace session={session} />;
}

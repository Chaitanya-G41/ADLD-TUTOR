import { useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { DoubtComposer } from '../components/doubts/DoubtComposer';
import { DoubtFeed } from '../components/doubts/DoubtFeed';
import {
  addDoubtReply,
  createDoubtThread,
  fetchDoubtThreads,
  flagThreadOffTrack,
  markReplyAsSolution,
  toggleReplyReaction,
  toggleThreadReaction,
  toggleVerifyReply,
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
      const res = await fetchDoubtThreads();
      setThreads(res.threads);
      setFromBackend(res.fromBackend);
    } catch {
      setLoadError('Could not load doubt threads.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function handleJumpToThread(threadId: string) {
    setHighlightedThreadId(threadId);
    setFilterUnit('ALL');
    setFilterTopic('ALL');
    setFilterStatus('ALL');
    setSearchQuery('');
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
            <span className={`badge ${fromBackend ? 'success' : 'neutral'}`}>
              {fromBackend ? 'Backend /api/doubts connected' : 'Local preview store'}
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

      {loading ? (
        <section className="card">
          <p style={{ margin: 0 }}>Loading Doubt Hub threads...</p>
        </section>
      ) : loadError ? (
        <section className="card">
          <div className="notice danger" role="alert">
            <p>{loadError}</p>
          </div>
          <button type="button" className="secondary" onClick={load}>
            Retry
          </button>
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
          onToggleThreadReaction={(id) => setThreads(toggleThreadReaction(id))}
          onFlagOffTrack={(id) => setThreads(flagThreadOffTrack(id))}
          onAddReply={async (params) => {
            const next = await addDoubtReply(params);
            setThreads(next);
          }}
          onToggleReplyReaction={(tid, rid) =>
            setThreads(toggleReplyReaction(tid, rid))
          }
          onMarkSolution={(tid, rid) => setThreads(markReplyAsSolution(tid, rid))}
          onToggleVerifyReply={(tid, rid, role) =>
            setThreads(toggleVerifyReply(tid, rid, role))
          }
        />
      )}
    </>
  );
}

export function DoubtHubPage({ session }: { session: AuthSession | null }) {
  return <DoubtHubWorkspace session={session} />;
}

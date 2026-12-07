import { allTopics, units } from '../../content';
import type { AuthSession, DoubtThread as DoubtThreadModel } from '../../types/domain';
import { DoubtThread } from './DoubtThread';

interface DoubtFeedProps {
  threads: DoubtThreadModel[];
  session: AuthSession | null;
  filterUnit: number | 'ALL';
  filterTopic: string;
  filterStatus: 'ALL' | 'solved' | 'unsolved';
  sortBy: 'recent' | 'helpful';
  searchQuery: string;
  highlightedThreadId: string | null;
  onFilterUnit: (unit: number | 'ALL') => void;
  onFilterTopic: (topicId: string) => void;
  onFilterStatus: (status: 'ALL' | 'solved' | 'unsolved') => void;
  onSortBy: (sort: 'recent' | 'helpful') => void;
  onSearchQuery: (q: string) => void;
  onToggleThreadReaction: (threadId: string) => void;
  onFlagOffTrack: (threadId: string) => void;
  onAddReply: (params: {
    threadId: string;
    body: string;
    isAnonymous: boolean;
    session: AuthSession | null;
  }) => Promise<void>;
  onToggleReplyReaction: (threadId: string, replyId: string) => void;
  onMarkSolution: (threadId: string, replyId: string) => void;
  onToggleVerifyReply: (
    threadId: string,
    replyId: string,
    role: 'faculty' | 'ta',
  ) => void;
}

export function DoubtFeed(props: DoubtFeedProps) {
  const {
    threads,
    session,
    filterUnit,
    filterTopic,
    filterStatus,
    sortBy,
    searchQuery,
    highlightedThreadId,
    onFilterUnit,
    onFilterTopic,
    onFilterStatus,
    onSortBy,
    onSearchQuery,
  } = props;

  const filtered = threads
    .filter((t) => (filterUnit === 'ALL' ? true : t.unit === filterUnit))
    .filter((t) => (filterTopic === 'ALL' ? true : t.topicId === filterTopic))
    .filter((t) =>
      filterStatus === 'ALL'
        ? true
        : filterStatus === 'solved'
          ? t.solved
          : !t.solved,
    )
    .filter((t) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.trim().toLowerCase();
      return (
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.topicId.toLowerCase().includes(q)
      );
    })
    .sort((a, b) =>
      sortBy === 'helpful'
        ? b.helpfulCount - a.helpfulCount
        : b.updatedAt.localeCompare(a.updatedAt),
    );

  return (
    <div className="table-list">
      <section className="card">
        <p className="eyebrow">FILTER &amp; SEARCH THREADS</p>
        <div className="controls">
          <label className="field" style={{ flex: 1 }}>
            Search doubts
            <input
              type="search"
              placeholder="Search keywords, IC number, topic..."
              value={searchQuery}
              onChange={(e) => onSearchQuery(e.target.value)}
            />
          </label>

          <label className="field">
            Unit
            <select
              value={filterUnit}
              onChange={(e) =>
                onFilterUnit(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))
              }
            >
              <option value="ALL">All units</option>
              {units.map((u) => (
                <option key={u.unit} value={u.unit}>
                  Unit {u.unit}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            Topic
            <select
              value={filterTopic}
              onChange={(e) => onFilterTopic(e.target.value)}
            >
              <option value="ALL">All topics</option>
              {allTopics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.id}
                </option>
              ))}
            </select>
          </label>

          <label className="field">
            Status
            <select
              value={filterStatus}
              onChange={(e) =>
                onFilterStatus(e.target.value as 'ALL' | 'solved' | 'unsolved')
              }
            >
              <option value="ALL">All</option>
              <option value="unsolved">Unsolved</option>
              <option value="solved">Solved</option>
            </select>
          </label>

          <label className="field">
            Sort
            <select
              value={sortBy}
              onChange={(e) => onSortBy(e.target.value as 'recent' | 'helpful')}
            >
              <option value="recent">Recent activity</option>
              <option value="helpful">Most helpful</option>
            </select>
          </label>
        </div>
      </section>

      {filtered.length === 0 ? (
        <section className="card">
          <h3>No matching doubt threads</h3>
          <p style={{ margin: 0 }}>
            Post the first question for this filter using the form above, or clear filters
            to view all threads.
          </p>
        </section>
      ) : (
        filtered.map((thread) => (
          <DoubtThread
            key={thread.id}
            thread={thread}
            session={session}
            highlighted={highlightedThreadId === thread.id}
            onToggleThreadReaction={props.onToggleThreadReaction}
            onFlagOffTrack={props.onFlagOffTrack}
            onAddReply={props.onAddReply}
            onToggleReplyReaction={props.onToggleReplyReaction}
            onMarkSolution={props.onMarkSolution}
            onToggleVerifyReply={props.onToggleVerifyReply}
          />
        ))
      )}
    </div>
  );
}

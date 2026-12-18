import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchProjects, type ProjectItem } from '../api.js';
import { ProjectCard } from '../components/ProjectCard.js';
import { Button } from '../components/ui/Button.js';
import { GridIcon, PlusIcon } from '../components/ui/icons.js';
import { EmptyState, SegmentedControl, Skeleton } from '../components/ui/Primitives.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';

const PAGE_SIZE = 24;

const STATUS_CHIPS: Array<{ key: string; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'generating', label: 'Generating' },
  { key: 'ready_for_review', label: 'Ready for review' },
  { key: 'approved', label: 'Approved' },
  { key: 'failed', label: 'Failed' },
];

export function ProjectsPage() {
  useDocumentTitle('My Projects');

  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'recent' | 'name'>('recent');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    try {
      return globalThis.localStorage?.getItem('gf_projects_view') === 'list' ? 'list' : 'grid';
    } catch {
      return 'grid';
    }
  });

  const loadPage = useCallback(async (offset: number, append: boolean) => {
    try {
      const res = await fetchProjects(PAGE_SIZE, offset);
      setTotal(res.total);
      setProjects((prev) => (append ? [...prev, ...res.items] : res.items));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load projects');
    }
  }, []);

  useEffect(() => {
    let active = true;
    void loadPage(0, false).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [loadPage]);

  function handleViewChange(next: 'grid' | 'list') {
    setViewMode(next);
    try {
      globalThis.localStorage?.setItem('gf_projects_view', next);
    } catch {
      // ignore
    }
  }

  async function handleLoadMore() {
    setLoadingMore(true);
    try {
      await loadPage(projects.length, true);
    } finally {
      setLoadingMore(false);
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects
      .filter((p) => {
        if (statusFilter !== 'all' && p.status !== statusFilter) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.prompt.toLowerCase().includes(q) ||
          p.createdBy.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        return (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt);
      });
  }, [projects, search, statusFilter, sortBy]);

  return (
    <section className="panel page-enter">
      <div className="panel-header">
        <div>
          <div className="row-wrap">
            <h1 className="hero-heading" style={{ fontSize: '22px', margin: 0 }}>
              My Game Library
            </h1>
            {!loading && <span className="badge">{total} total</span>}
          </div>
          <p className="panel-subtitle">
            Browse compiled builds, inspect QA reports, compare versions, and export platform ZIPs.
          </p>
        </div>
        <Link to="/create" className="btn">
          <PlusIcon size={15} />
          <span>New Game</span>
        </Link>
      </div>

      <div className="projects-toolbar">
        <div className="row-wrap" style={{ flex: 1 }}>
          <input
            type="search"
            className="studio-input"
            style={{ maxWidth: 280 }}
            placeholder="Search games, prompts, or creators..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search projects"
          />
          <select
            className="studio-select"
            style={{ maxWidth: 165 }}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'recent' | 'name')}
            aria-label="Sort projects"
          >
            <option value="recent">Sort: Most Recent</option>
            <option value="name">Sort: Name (A–Z)</option>
          </select>
        </div>

        <SegmentedControl
          ariaLabel="View mode"
          autoWidth
          value={viewMode}
          onChange={handleViewChange}
          options={[
            { value: 'grid', label: 'Grid' },
            { value: 'list', label: 'List' },
          ]}
        />
      </div>

      <div className="row-wrap" style={{ marginBottom: 16 }} role="group" aria-label="Filter by status">
        {STATUS_CHIPS.map((c) => (
          <button
            key={c.key}
            type="button"
            className={`chip-btn${statusFilter === c.key ? ' active-chip' : ''}`}
            onClick={() => setStatusFilter(c.key)}
          >
            {c.label}
          </button>
        ))}
      </div>

      {loading && (
        <div className="projects-grid">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} height={210} />
          ))}
        </div>
      )}

      {error && (
        <p className="error-banner" role="alert">
          {error}
        </p>
      )}

      {!loading && !error && projects.length === 0 && (
        <EmptyState
          icon={<GridIcon size={24} />}
          title="Your game library is empty"
          description="Launch the Create Studio to turn a prompt or starter template into a playable HTML5 game."
          action={
            <Link to="/create" className="btn">
              <PlusIcon size={15} />
              <span>Create First Game</span>
            </Link>
          }
        />
      )}

      {!loading && !error && projects.length > 0 && filtered.length === 0 && (
        <EmptyState
          icon={<GridIcon size={22} />}
          title="No matching games"
          description="No projects match your current search query or status filter."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
              }}
            >
              Clear filters
            </Button>
          }
        />
      )}

      {filtered.length > 0 && (
        <div className={viewMode === 'grid' ? 'projects-grid' : 'projects-list'}>
          {filtered.map((p) => (
            <ProjectCard key={p.id} project={p} viewMode={viewMode} />
          ))}
        </div>
      )}

      {!loading && projects.length < total && (
        <div className="row-wrap" style={{ justifyContent: 'center', marginTop: 20 }}>
          <Button variant="secondary" loading={loadingMore} onClick={() => void handleLoadMore()}>
            Load more ({projects.length} of {total})
          </Button>
        </div>
      )}
    </section>
  );
}

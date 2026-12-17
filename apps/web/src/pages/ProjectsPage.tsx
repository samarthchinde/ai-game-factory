import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchProjects, type ProjectItem } from '../api.js';
import { ProjectCard } from '../components/ProjectCard.js';

export function ProjectsPage() {
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'recent' | 'name'>('recent');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  useEffect(() => {
    let cancelled = false;
    fetchProjects()
      .then((res) => {
        if (!cancelled) setProjects(res.items);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load projects');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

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
    <section className="panel">
      <div className="panel-header">
        <div>
          <h1 className="panel-title" style={{ fontSize: '20px' }}>
            My Game Library
          </h1>
          <p className="panel-subtitle">
            Browse generated builds, inspect QA reports, and export platform packages.
          </p>
        </div>
        <Link to="/" className="btn">
          + New Game
        </Link>
      </div>

      <div className="projects-toolbar">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', flex: 1 }}>
          <input
            type="search"
            className="studio-input"
            style={{ maxWidth: 280 }}
            placeholder="Search games or prompts..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search projects"
          />
          <select
            className="studio-select"
            style={{ maxWidth: 180 }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
          >
            <option value="all">All statuses</option>
            <option value="ready_for_review">Ready for review</option>
            <option value="approved">Approved</option>
            <option value="generating">Generating</option>
            <option value="failed">Failed</option>
          </select>
          <select
            className="studio-select"
            style={{ maxWidth: 160 }}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'recent' | 'name')}
            aria-label="Sort projects"
          >
            <option value="recent">Sort: Recent</option>
            <option value="name">Sort: Name</option>
          </select>
        </div>

        <div className="segmented" role="group" aria-label="View mode">
          <button
            type="button"
            className={`segmented-btn${viewMode === 'grid' ? ' active' : ''}`}
            onClick={() => setViewMode('grid')}
          >
            Grid
          </button>
          <button
            type="button"
            className={`segmented-btn${viewMode === 'list' ? ' active' : ''}`}
            onClick={() => setViewMode('list')}
          >
            List
          </button>
        </div>
      </div>

      {loading && <p className="muted">Loading game library...</p>}
      {error && (
        <p className="error-banner" role="alert">
          {error}
        </p>
      )}
      {!loading && !error && projects.length === 0 && (
        <div className="panel" style={{ background: 'var(--bg-elevated)', textAlign: 'center', padding: '36px 20px' }}>
          <p className="muted" style={{ marginBottom: 12 }}>
            Your game library is empty. Launch the studio to create your first playable game.
          </p>
          <Link to="/" className="btn">
            Create First Game
          </Link>
        </div>
      )}
      {!loading && !error && projects.length > 0 && filtered.length === 0 && (
        <p className="muted">No games match your current search or filter.</p>
      )}

      {filtered.length > 0 && (
        <div className={viewMode === 'grid' ? 'projects-grid' : 'projects-list'}>
          {filtered.map((p) => (
            <ProjectCard key={p.id} project={p} viewMode={viewMode} />
          ))}
        </div>
      )}
    </section>
  );
}

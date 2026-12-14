import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchProjects, type ProjectItem } from '../api.js';

export function ProjectsPage() {
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <section className="card">
      <div className="section-head">
        <h1>Projects</h1>
        <Link to="/" className="btn">
          + New Game
        </Link>
      </div>

      {loading && <p className="muted">Loading projects...</p>}
      {error && (
        <p className="error-banner" role="alert">
          {error}
        </p>
      )}
      {!loading && !error && projects.length === 0 && (
        <p className="muted">
          No projects yet. <Link to="/">Create your first game</Link> or pick a starter template.
        </p>
      )}

      {projects.length > 0 && (
        <div className="project-list">
          {projects.map((p) => (
            <Link key={p.id} to={`/projects/${p.id}`} className="project-row">
              <div>
                <strong>{p.name}</strong>
                <div className="muted small-text">{p.prompt}</div>
              </div>
              <div className="project-meta">
                <span className={`badge status-${p.status}`}>{p.status}</span>
                <span className="muted small-text">by {p.createdBy}</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}


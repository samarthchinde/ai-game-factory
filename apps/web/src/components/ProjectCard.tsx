import { Link } from 'react-router-dom';
import type { ProjectItem } from '../api.js';

export interface ProjectCardProps {
  project: ProjectItem;
  viewMode: 'grid' | 'list';
}

export function ProjectCard({ project, viewMode }: ProjectCardProps) {
  const updatedLabel = project.updatedAt
    ? new Date(project.updatedAt).toLocaleDateString()
    : 'Recently';

  if (viewMode === 'list') {
    return (
      <Link to={`/projects/${project.id}`} className="project-list-row">
        <div style={{ minWidth: 0 }}>
          <strong style={{ display: 'block' }}>{project.name}</strong>
          <span className="muted small-text" style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '620px' }}>
            {project.prompt}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
          <span className={`badge status-${project.status}`}>{project.status}</span>
          <span className="muted small-text">by {project.createdBy}</span>
          <span className="muted small-text">{updatedLabel}</span>
          <span className="chip-btn">Open</span>
        </div>
      </Link>
    );
  }

  return (
    <Link to={`/projects/${project.id}`} className="project-card">
      <div className="project-card-art">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className={`badge status-${project.status}`}>{project.status}</span>
          <span className="muted small-text">{updatedLabel}</span>
        </div>
        <strong style={{ fontSize: '15px', letterSpacing: '-0.01em' }}>{project.name}</strong>
      </div>
      <div className="project-card-body">
        <p
          className="muted small-text"
          style={{
            margin: 0,
            flex: 1,
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {project.prompt}
        </p>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 6 }}>
          <span className="muted small-text">by {project.createdBy}</span>
          <span className="chip-btn">Open Studio</span>
        </div>
      </div>
    </Link>
  );
}


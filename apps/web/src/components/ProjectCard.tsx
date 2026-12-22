import { Link } from 'react-router-dom';
import type { ProjectItem } from '../api.js';
import { CopyButton } from './ui/Button.js';
import { MECHANIC_GRADIENTS, MechanicArt } from './ui/icons.js';
import { StatusPill } from './ui/StatusPill.js';

export interface ProjectCardProps {
  project: ProjectItem;
  viewMode: 'grid' | 'list';
}

function formatRelativeTime(iso: string | undefined): string {
  if (!iso) return 'Recently';
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return 'Recently';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  const days = Math.floor(diffSec / 86400);
  if (days < 30) return `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}

function guessMechanicFromProject(project: ProjectItem): string {
  const text = `${project.name} ${project.prompt}`.toLowerCase();
  if (text.includes('3d') || text.includes('crystal')) return 'prototype3d';
  if (text.includes('dodge') || text.includes('falling') || text.includes('avoid')) return 'dodge';
  if (text.includes('stack') || text.includes('tower')) return 'stack';
  if (text.includes('match') || text.includes('memory') || text.includes('pair')) return 'match';
  if (text.includes('guess') || text.includes('clue')) return 'guess';
  if (text.includes('draw') || text.includes('sketch')) return 'draw';
  return 'quiz';
}

export function ProjectCard({ project, viewMode }: ProjectCardProps) {
  const updatedLabel = formatRelativeTime(project.updatedAt || project.createdAt);
  const guessedMechanic = guessMechanicFromProject(project);
  const coverGradient = MECHANIC_GRADIENTS[guessedMechanic] ?? MECHANIC_GRADIENTS.quiz;
  const projectHref = `/projects/${project.id}`;
  const fullUrl =
    typeof window !== 'undefined' ? `${window.location.origin}${projectHref}` : projectHref;

  if (viewMode === 'list') {
    return (
      <div className="project-list-row">
        <Link to={projectHref} style={{ minWidth: 0, flex: 1 }}>
          <strong className="truncate" style={{ display: 'block' }}>
            {project.name}
          </strong>
          <span className="muted small-text truncate" style={{ display: 'block' }}>
            {project.prompt}
          </span>
        </Link>
        <div className="row-wrap">
          <StatusPill status={project.status} />
          <span className="caption-text muted">by {project.createdBy}</span>
          <span className="caption-text subtle">{updatedLabel}</span>
          <CopyButton text={fullUrl} label="Link" />
          <Link to={projectHref} className="btn btn-secondary btn-sm">
            Open Studio
          </Link>
        </div>
      </div>
    );
  }

  return (
    <article className="project-card">
      <Link to={projectHref} className="project-card-cover" style={{ background: coverGradient }}>
        <MechanicArt mechanic={guessedMechanic} className="template-art-bg" />
        <div className="project-card-cover-inner">
          <div className="row-between">
            <StatusPill status={project.status} />
            <span className="caption-text muted">{updatedLabel}</span>
          </div>
          <strong className="truncate" style={{ fontSize: '15.5px', letterSpacing: '-0.015em' }}>
            {project.name}
          </strong>
        </div>
      </Link>

      <div className="project-card-body">
        <p className="muted small-text clamp-2" style={{ margin: 0, flex: 1 }}>
          {project.prompt}
        </p>
        <div className="row-between">
          <span className="caption-text subtle">by {project.createdBy}</span>
          <div className="row-wrap">
            <CopyButton text={fullUrl} label="Copy" />
            <Link to={projectHref} className="btn btn-secondary btn-sm">
              Open Studio
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}

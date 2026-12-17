import { useMemo, useState } from 'react';
import type { TemplateSummary } from '../api.js';
import { Button } from './ui/Button.js';
import {
  InfoIcon,
  LayersIcon,
  MECHANIC_GRADIENTS,
  MechanicArt,
  PlayIcon,
} from './ui/icons.js';
import { Modal } from './ui/Modal.js';
import { EmptyState, Skeleton } from './ui/Primitives.js';

export interface TemplateGalleryProps {
  templates: TemplateSummary[];
  loading: boolean;
  submitting: boolean;
  onUseTemplate: (templateId: string) => void;
}

export function TemplateGallery({
  templates,
  loading,
  submitting,
  onUseTemplate,
}: TemplateGalleryProps) {
  const [mechanicFilter, setMechanicFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [previewTpl, setPreviewTpl] = useState<TemplateSummary | null>(null);

  const mechanics = useMemo(() => {
    const set = new Set(templates.map((t) => t.mechanic));
    return ['all', ...Array.from(set)];
  }, [templates]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter((t) => {
      if (mechanicFilter !== 'all' && t.mechanic !== mechanicFilter) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.mechanic.toLowerCase().includes(q)
      );
    });
  }, [templates, mechanicFilter, search]);

  return (
    <section id="templates" className="panel" aria-label="Starter templates">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Starter Templates</h2>
          <p className="panel-subtitle">
            Launch immediately from a verified mechanic blueprint — no LLM wait required.
          </p>
        </div>
        <input
          type="search"
          className="studio-input"
          style={{ maxWidth: 230 }}
          placeholder="Filter templates..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Filter starter templates"
        />
      </div>

      {mechanics.length > 2 && (
        <div className="row-wrap" style={{ marginBottom: 14 }}>
          {mechanics.map((m) => (
            <button
              key={m}
              type="button"
              className={`chip-btn${mechanicFilter === m ? ' active-chip' : ''}`}
              onClick={() => setMechanicFilter(m)}
            >
              {m === 'all' ? `All (${templates.length})` : m}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="template-grid">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} height={210} />
          ))}
        </div>
      ) : templates.length === 0 ? (
        <EmptyState
          icon={<LayersIcon size={22} />}
          title="No templates loaded"
          description="Could not load starter blueprints. Check that the backend API server is running on port 8787."
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<LayersIcon size={22} />}
          title="No matching templates"
          description="Try clearing your search or selecting a different mechanic filter."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSearch('');
                setMechanicFilter('all');
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <div className="template-grid">
          {filtered.map((tpl) => (
            <div key={tpl.id} className="template-card">
              <div
                className="template-thumb"
                style={{
                  background: MECHANIC_GRADIENTS[tpl.mechanic] ?? MECHANIC_GRADIENTS.quiz,
                }}
              >
                <MechanicArt mechanic={tpl.mechanic} className="template-art-bg" />
                <div className="row-between">
                  <span className="badge">{tpl.mechanic}</span>
                  <span className="caption-text muted">{tpl.locales.join(' · ')}</span>
                </div>
              </div>
              <div className="template-body">
                <strong>{tpl.name}</strong>
                <p className="muted small-text clamp-2" style={{ margin: 0, flex: 1 }}>
                  {tpl.description}
                </p>
                <div className="row-wrap">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={submitting}
                    leftIcon={<PlayIcon size={13} />}
                    onClick={() => onUseTemplate(tpl.id)}
                  >
                    Use Template
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    leftIcon={<InfoIcon size={13} />}
                    onClick={() => setPreviewTpl(tpl)}
                  >
                    Preview
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(previewTpl)}
        title={previewTpl?.name ?? 'Template Preview'}
        subtitle={previewTpl ? `Mechanic: ${previewTpl.mechanic} · Locales: ${previewTpl.locales.join(', ')}` : undefined}
        onClose={() => setPreviewTpl(null)}
        footer={
          previewTpl && (
            <>
              <Button variant="secondary" onClick={() => setPreviewTpl(null)}>
                Close
              </Button>
              <Button
                loading={submitting}
                leftIcon={<PlayIcon size={14} />}
                onClick={() => {
                  const id = previewTpl.id;
                  setPreviewTpl(null);
                  onUseTemplate(id);
                }}
              >
                Use This Template
              </Button>
            </>
          )
        }
      >
        {previewTpl && (
          <div className="stack-sm">
            <div
              className="template-thumb"
              style={{
                borderRadius: 12,
                background: MECHANIC_GRADIENTS[previewTpl.mechanic] ?? MECHANIC_GRADIENTS.quiz,
              }}
            >
              <MechanicArt mechanic={previewTpl.mechanic} className="template-art-bg" />
              <span className="badge">{previewTpl.mechanic}</span>
            </div>
            <p className="muted">{previewTpl.description}</p>
            <p className="small-text subtle">
              Template fast-path skips LLM generation and compiles a verified static Phaser 3 /
              Three.js build straight into your Project Studio.
            </p>
          </div>
        )}
      </Modal>
    </section>
  );
}

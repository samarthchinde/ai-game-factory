import type { TemplateSummary } from '../api.js';

const MECHANIC_PALETTES: Record<string, string> = {
  quiz: 'linear-gradient(135deg, rgba(245, 158, 11, 0.28), rgba(17, 20, 26, 0.96))',
  guess: 'linear-gradient(135deg, rgba(59, 130, 246, 0.26), rgba(17, 20, 26, 0.96))',
  match: 'linear-gradient(135deg, rgba(16, 185, 129, 0.26), rgba(17, 20, 26, 0.96))',
  dodge: 'linear-gradient(135deg, rgba(239, 68, 68, 0.26), rgba(17, 20, 26, 0.96))',
  stack: 'linear-gradient(135deg, rgba(234, 88, 12, 0.28), rgba(17, 20, 26, 0.96))',
  draw: 'linear-gradient(135deg, rgba(236, 72, 153, 0.24), rgba(17, 20, 26, 0.96))',
  prototype3d: 'linear-gradient(135deg, rgba(6, 182, 212, 0.28), rgba(17, 20, 26, 0.96))',
};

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
  return (
    <section id="templates" className="panel" aria-label="Starter templates">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Starter Templates</h2>
          <p className="panel-subtitle">
            Launch immediately from a verified mechanic blueprint — no LLM wait required.
          </p>
        </div>
      </div>

      {loading ? (
        <p className="muted">Loading templates...</p>
      ) : templates.length === 0 ? (
        <p className="muted">No templates available (is the API server running?).</p>
      ) : (
        <div className="template-grid">
          {templates.map((tpl) => (
            <div key={tpl.id} className="template-card">
              <div
                className="template-thumb"
                style={{
                  background:
                    MECHANIC_PALETTES[tpl.mechanic] ??
                    'linear-gradient(135deg, rgba(245, 158, 11, 0.2), rgba(17, 20, 26, 0.96))',
                }}
              >
                <span className="badge">{tpl.mechanic}</span>
                <span className="muted small-text">{tpl.locales.join(', ')}</span>
              </div>
              <div className="template-body">
                <strong>{tpl.name}</strong>
                <p className="muted small-text" style={{ margin: 0, flex: 1 }}>
                  {tpl.description}
                </p>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={submitting}
                  onClick={() => onUseTemplate(tpl.id)}
                >
                  Use Template
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}


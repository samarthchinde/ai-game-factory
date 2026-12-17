import type { TemplateSummary } from '../api.js';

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
              <div className={`template-thumb thumb-${tpl.mechanic}`}>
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


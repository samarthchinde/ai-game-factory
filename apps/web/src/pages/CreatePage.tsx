import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { createProject, fetchTemplates, type TemplateSummary } from '../api.js';

const EXAMPLE_PROMPTS = [
  'A two-minute quiz where students guess Indian cities in English and Hindi',
  'Space planets trivia quiz with fun facts for middle schoolers',
  'Guess the mystery fruit or animal from 3 progressive clues',
  'Match famous Indian monuments to their home cities',
  'Cat dodging falling spicy street food items for 60 seconds',
];

export function CreatePage() {
  const navigate = useNavigate();
  const [prompt, setPrompt] = useState('');
  const [mechanic, setMechanic] = useState('auto');
  const [languageMode, setLanguageMode] = useState<'en' | 'hi' | 'both'>('en');
  const [templates, setTemplates] = useState<TemplateSummary[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchTemplates()
      .then((res) => {
        if (!cancelled) setTemplates(res.templates);
      })
      .catch(() => {
        if (!cancelled) setTemplates([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingTemplates(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!prompt.trim()) {
      setError('Please describe your game idea first.');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const locales =
        languageMode === 'both' ? ['en', 'hi'] : languageMode === 'hi' ? ['hi'] : ['en'];
      const res = await createProject({
        prompt: prompt.trim(),
        options: { mechanic, locales },
      });
      navigate(`/projects/${res.project.id}?job=${res.jobId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create project');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUseTemplate(templateId: string) {
    setError(null);
    setSubmitting(true);
    try {
      const res = await createProject({ templateId });
      navigate(`/projects/${res.project.id}?job=${res.jobId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start from template');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="stack-gap">
      <section className="card">
        <h1>Describe your game</h1>
        <p className="muted">
          Type a plain-language game idea. The AI Game Director and specialist agents will design,
          validate, compile, and test a playable HTML5 game.
        </p>

        <form onSubmit={handleSubmit}>
          <label htmlFor="game-prompt" className="field-label">
            Game prompt
          </label>
          <textarea
            id="game-prompt"
            className="prompt-preview"
            placeholder="Example: A two-minute quiz where students guess Indian cities"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            maxLength={2000}
          />

          <div className="chip-row" aria-label="Example prompts">
            {EXAMPLE_PROMPTS.map((ex) => (
              <button
                key={ex}
                type="button"
                className="chip-btn"
                onClick={() => setPrompt(ex)}
              >
                {ex}
              </button>
            ))}
          </div>

          <div className="options-row">
            <label className="option-field">
              <span>Mechanic</span>
              <select value={mechanic} onChange={(e) => setMechanic(e.target.value)}>
                <option value="auto">Auto (Director chooses)</option>
                <option value="quiz">Quiz</option>
                <option value="guess">Guess</option>
                <option value="match">Match</option>
                <option value="dodge">Dodge</option>
                <option value="stack">Stack</option>
                <option value="draw">Draw</option>
              </select>
            </label>

            <label className="option-field">
              <span>Language</span>
              <select
                value={languageMode}
                onChange={(e) => setLanguageMode(e.target.value as 'en' | 'hi' | 'both')}
              >
                <option value="en">English</option>
                <option value="hi">Hindi</option>
                <option value="both">English + Hindi</option>
              </select>
            </label>
          </div>

          {error && (
            <p className="error-banner" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="btn" disabled={submitting}>
            {submitting ? 'Starting...' : 'Create game'}
          </button>
        </form>
      </section>

      <section className="card">
        <h2>Or start from a template</h2>
        {loadingTemplates ? (
          <p className="muted">Loading templates...</p>
        ) : templates.length === 0 ? (
          <p className="muted">No templates available (check server connection).</p>
        ) : (
          <div className="template-grid">
            {templates.map((tpl) => (
              <div key={tpl.id} className="template-card">
                <div className="template-head">
                  <strong>{tpl.name}</strong>
                  <span className="badge">{tpl.mechanic}</span>
                </div>
                <p className="muted small-text">{tpl.description}</p>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={submitting}
                  onClick={() => void handleUseTemplate(tpl.id)}
                >
                  Use template
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}


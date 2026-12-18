import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { createProject, fetchTemplates, type TemplateSummary } from '../api.js';
import { GameConfigPanel } from '../components/GameConfigPanel.js';
import { useModelStatus } from '../components/ModelStatusBar.js';
import { PromptWorkspace } from '../components/PromptWorkspace.js';
import { TemplateGallery } from '../components/TemplateGallery.js';
import { AlertIcon, CloseIcon } from '../components/ui/icons.js';
import { useToast } from '../components/ui/Toast.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';

export function CreatePage() {
  useDocumentTitle('Create Game');
  const navigate = useNavigate();
  const { hash } = useLocation();
  const { notify } = useToast();

  let modelDisconnected = false;
  let modelReason = '';
  try {
    const model = useModelStatus();
    modelDisconnected = model.state.status === 'disconnected';
    modelReason = model.state.status === 'disconnected' ? model.state.reason : '';
  } catch {
    // Allow rendering CreatePage standalone in unit tests without provider
  }

  const [dismissedBanner, setDismissedBanner] = useState(false);
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [mechanic, setMechanic] = useState('auto');
  const [gameType, setGameType] = useState<'auto' | '2d' | '3d-prototype'>('auto');
  const [artStyle, setArtStyle] = useState('cartoon');
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [languageMode, setLanguageMode] = useState<'en' | 'hi' | 'both'>('en');
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [animationEnabled, setAnimationEnabled] = useState(true);
  const [visualPolishEnabled, setVisualPolishEnabled] = useState(true);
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

  useEffect(() => {
    if (hash === '#templates') {
      document.getElementById('templates')?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [hash, loadingTemplates]);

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
        options: {
          title: title.trim() || undefined,
          mechanic: gameType === '3d-prototype' ? 'prototype3d' : mechanic,
          gameType,
          artStyle,
          difficulty,
          locales,
          audioEnabled,
          animationEnabled,
          visualPolishEnabled,
        },
      });
      notify({ title: `Started generating "${res.project.name}"`, tone: 'ok' });
      navigate(`/projects/${res.project.id}?job=${res.jobId}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create project';
      setError(msg);
      notify({ title: 'Could not start generation', description: msg, tone: 'err' });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUseTemplate(templateId: string) {
    setError(null);
    setSubmitting(true);
    try {
      const res = await createProject({ templateId });
      notify({ title: `Created from template: "${res.project.name}"`, tone: 'ok' });
      navigate(`/projects/${res.project.id}?job=${res.jobId}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to start from template';
      setError(msg);
      notify({ title: 'Template launch failed', description: msg, tone: 'err' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="stack-lg page-enter">
      {modelDisconnected && !dismissedBanner && (
        <div className="banner banner-warn" role="status">
          <div className="row-wrap">
            <AlertIcon size={16} />
            <div>
              <strong>Local LLM is offline — Starter Templates still work immediately.</strong>
              <span className="muted small-text" style={{ display: 'block' }}>
                {modelReason || 'Check your LLM configuration in Settings to enable prompt generation.'}{' '}
                <Link to="/settings" style={{ textDecoration: 'underline' }}>
                  Open Diagnostics
                </Link>
              </span>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Dismiss offline model notice"
            onClick={() => setDismissedBanner(true)}
          >
            <CloseIcon size={14} />
          </button>
        </div>
      )}

      <div className="create-studio-grid">
        <PromptWorkspace
          title={title}
          onTitleChange={setTitle}
          prompt={prompt}
          onPromptChange={setPrompt}
          submitting={submitting}
          error={error}
          onSubmit={(e) => void handleSubmit(e)}
        />
        <GameConfigPanel
          gameType={gameType}
          onGameTypeChange={setGameType}
          mechanic={mechanic}
          onMechanicChange={setMechanic}
          artStyle={artStyle}
          onArtStyleChange={setArtStyle}
          difficulty={difficulty}
          onDifficultyChange={setDifficulty}
          languageMode={languageMode}
          onLanguageModeChange={setLanguageMode}
          audioEnabled={audioEnabled}
          onAudioEnabledChange={setAudioEnabled}
          animationEnabled={animationEnabled}
          onAnimationEnabledChange={setAnimationEnabled}
          visualPolishEnabled={visualPolishEnabled}
          onVisualPolishEnabledChange={setVisualPolishEnabled}
        />
      </div>

      <TemplateGallery
        templates={templates}
        loading={loadingTemplates}
        submitting={submitting}
        onUseTemplate={(id) => void handleUseTemplate(id)}
      />
    </div>
  );
}

import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { createProject, fetchTemplates, type TemplateSummary } from '../api.js';
import { GameConfigPanel } from '../components/GameConfigPanel.js';
import { PromptWorkspace } from '../components/PromptWorkspace.js';
import { TemplateGallery } from '../components/TemplateGallery.js';

export function CreatePage() {
  const navigate = useNavigate();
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

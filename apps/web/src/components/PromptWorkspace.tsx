import type { FormEvent } from 'react';

const EXAMPLE_PROMPTS = [
  'A two-minute quiz where students guess Indian cities in English and Hindi',
  'Space planets trivia quiz with fun facts for middle schoolers',
  'Guess the mystery fruit or animal from 3 progressive clues',
  'Match famous Indian monuments to their home cities',
  'Cat dodging falling spicy street food items for 60 seconds',
];

export interface PromptWorkspaceProps {
  title: string;
  onTitleChange: (next: string) => void;
  prompt: string;
  onPromptChange: (next: string) => void;
  submitting: boolean;
  error: string | null;
  onSubmit: (e: FormEvent) => void;
}

export function PromptWorkspace({
  title,
  onTitleChange,
  prompt,
  onPromptChange,
  submitting,
  error,
  onSubmit,
}: PromptWorkspaceProps) {
  return (
    <form className="panel" onSubmit={onSubmit}>
      <h1 className="hero-heading">What are we creating today?</h1>
      <p className="hero-subtitle">
        Turn your imagination into a playable game. The Game Director and three specialist agents
        will design, compile, and test your HTML5 build.
      </p>

      <div className="stack-gap" style={{ gap: '14px' }}>
        <div>
          <label htmlFor="game-title-input" className="field-label">
            Game title (optional)
          </label>
          <input
            id="game-title-input"
            type="text"
            className="studio-input"
            maxLength={80}
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder="e.g. Neon Space Dodge"
          />
        </div>

        <div>
          <label htmlFor="game-prompt-input" className="field-label">
            Game prompt
          </label>
          <textarea
            id="game-prompt-input"
            aria-label="Game prompt"
            className="studio-textarea"
            maxLength={2000}
            value={prompt}
            onChange={(e) => onPromptChange(e.target.value)}
            placeholder="Describe your game world, mechanics, visual vibe, and target players..."
          />
          <div className="prompt-chips" aria-label="Prompt suggestions">
            {EXAMPLE_PROMPTS.map((chip) => (
              <button
                key={chip}
                type="button"
                className="chip-btn"
                onClick={() => onPromptChange(chip)}
              >
                {chip}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <p className="error-banner" role="alert">
            {error}
          </p>
        )}

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <span className="muted small-text">{prompt.length}/2000 characters</span>
          <button type="submit" className="btn" disabled={submitting}>
            {submitting ? 'Starting studio pipeline...' : 'Create game'}
          </button>
        </div>
      </div>
    </form>
  );
}


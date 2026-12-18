import { useRef, type FormEvent, type KeyboardEvent } from 'react';
import { Button } from './ui/Button.js';
import { SparklesIcon } from './ui/icons.js';
import { Kbd } from './ui/Primitives.js';

const EXAMPLE_PROMPTS: Array<{ tag: string; text: string }> = [
  {
    tag: 'Quiz · EN+HI',
    text: 'A two-minute quiz where students guess Indian cities in English and Hindi',
  },
  {
    tag: 'Trivia',
    text: 'Space planets trivia quiz with fun facts for middle schoolers',
  },
  {
    tag: 'Guess',
    text: 'Guess the mystery fruit or animal from 3 progressive clues',
  },
  {
    tag: 'Match',
    text: 'Match famous Indian monuments to their home cities',
  },
  {
    tag: 'Dodge',
    text: 'Cat dodging falling spicy street food items for 60 seconds',
  },
  {
    tag: 'Stack',
    text: 'Neon skyline tower stacker where perfect drops trigger combo sparks',
  },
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
  const formRef = useRef<HTMLFormElement | null>(null);
  const ratio = Math.min(100, Math.round((prompt.length / 2000) * 100));
  const nearLimit = prompt.length > 1750;

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      formRef.current?.requestSubmit();
    }
  }

  function handleInspire() {
    const others = EXAMPLE_PROMPTS.filter((p) => p.text !== prompt);
    const pick = others[Math.floor(Math.random() * others.length)] ?? EXAMPLE_PROMPTS[0]!;
    onPromptChange(pick.text);
  }

  return (
    <form ref={formRef} className="panel" onSubmit={onSubmit}>
      <div className="panel-header">
        <div>
          <h1 className="hero-heading">What are we creating today?</h1>
          <p className="hero-subtitle">
            Turn your idea into a playable game. The Game Director and three specialist agents
            design, compile, and test your HTML5 build.
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          leftIcon={<SparklesIcon size={14} />}
          onClick={handleInspire}
        >
          Inspire me
        </Button>
      </div>

      <div className="stack-gap">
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
            placeholder="e.g. Neon Space Dodge (auto-generated if left blank)"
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
            rows={5}
            value={prompt}
            onChange={(e) => onPromptChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Describe your game world, mechanics, visual vibe, and target players..."
          />

          <div className="prompt-chips-scroll" aria-label="Prompt suggestions">
            {EXAMPLE_PROMPTS.map((chip) => (
              <button
                key={chip.text}
                type="button"
                className="prompt-chip-card"
                onClick={() => onPromptChange(chip.text)}
              >
                <span className="badge">{chip.tag}</span>
                <span className="truncate">{chip.text}</span>
              </button>
            ))}
          </div>
        </div>

        {error && (
          <p className="error-banner" role="alert">
            {error}
          </p>
        )}

        <div className="row-between">
          <div className="char-meter-wrap">
            <div className="char-meter-bar" aria-hidden="true">
              <div
                className={`char-meter-fill${nearLimit ? ' near-limit' : ''}`}
                style={{ width: `${ratio}%` }}
              />
            </div>
            <span className={`caption-text ${nearLimit ? 'text-err' : 'muted'}`}>
              {prompt.length}/2000 chars
            </span>
            <span className="caption-text subtle row-wrap">
              <Kbd>⌘↵</Kbd> to submit
            </span>
          </div>
          <Button
            type="submit"
            loading={submitting}
            leftIcon={<SparklesIcon size={15} />}
          >
            {submitting ? 'Starting studio pipeline...' : 'Create game'}
          </Button>
        </div>
      </div>
    </form>
  );
}

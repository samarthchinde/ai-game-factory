export interface GameConfigPanelProps {
  gameType: 'auto' | '2d' | '3d-prototype';
  onGameTypeChange: (next: 'auto' | '2d' | '3d-prototype') => void;
  mechanic: string;
  onMechanicChange: (next: string) => void;
  artStyle: string;
  onArtStyleChange: (next: string) => void;
  difficulty: 'easy' | 'medium' | 'hard';
  onDifficultyChange: (next: 'easy' | 'medium' | 'hard') => void;
  languageMode: 'en' | 'hi' | 'both';
  onLanguageModeChange: (next: 'en' | 'hi' | 'both') => void;
  audioEnabled: boolean;
  onAudioEnabledChange: (next: boolean) => void;
  animationEnabled: boolean;
  onAnimationEnabledChange: (next: boolean) => void;
  visualPolishEnabled: boolean;
  onVisualPolishEnabledChange: (next: boolean) => void;
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className="toggle-row"
      onClick={() => onChange(!checked)}
    >
      <span className="small-text" style={{ fontWeight: 600 }}>
        {label}
      </span>
      <span className={`toggle-switch${checked ? ' on' : ''}`} aria-hidden="true">
        <span className="toggle-knob" />
      </span>
    </button>
  );
}

export function GameConfigPanel(props: GameConfigPanelProps) {
  return (
    <section className="panel" aria-label="Game configuration">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Studio Configuration</h2>
          <p className="panel-subtitle">Tune engine mode, art direction, and specialist polish.</p>
        </div>
      </div>

      <div className="config-grid">
        <div>
          <span className="field-label">Engine Mode</span>
          <div className="segmented" role="group" aria-label="Game type">
            <button
              type="button"
              className={`segmented-btn${props.gameType === 'auto' ? ' active' : ''}`}
              onClick={() => props.onGameTypeChange('auto')}
            >
              Auto (AI)
            </button>
            <button
              type="button"
              className={`segmented-btn${props.gameType === '2d' ? ' active' : ''}`}
              onClick={() => props.onGameTypeChange('2d')}
            >
              2D Phaser
            </button>
            <button
              type="button"
              className={`segmented-btn${props.gameType === '3d-prototype' ? ' active' : ''}`}
              onClick={() => props.onGameTypeChange('3d-prototype')}
            >
              3D Three.js
            </button>
          </div>
        </div>

        <div>
          <label htmlFor="mechanic-select" className="field-label">
            Genre / Mechanic
          </label>
          <select
            id="mechanic-select"
            className="studio-select"
            value={props.gameType === '3d-prototype' ? 'prototype3d' : props.mechanic}
            disabled={props.gameType === '3d-prototype'}
            onChange={(e) => props.onMechanicChange(e.target.value)}
          >
            <option value="auto">Auto (Game Director chooses)</option>
            <option value="quiz">Quiz — Timed trivia</option>
            <option value="guess">Guess — Progressive clues</option>
            <option value="match">Match — Memory / pairs</option>
            <option value="dodge">Dodge — Arcade reflex</option>
            <option value="race">Arcade Racing — Drift & laps</option>
            <option value="platformer">Platformer — Jump & combat</option>
            <option value="tower-defense">Tower Defense — Waves & towers</option>
            <option value="stack">Stack — Tower timing</option>
            <option value="draw">Draw — Solo sketch</option>
            <option value="prototype3d">3D Prototype — Three.js</option>
          </select>
        </div>

        <div>
          <label htmlFor="art-style-select" className="field-label">
            Art Direction
          </label>
          <select
            id="art-style-select"
            className="studio-select"
            value={props.artStyle}
            onChange={(e) => props.onArtStyleChange(e.target.value)}
          >
            <option value="cartoon">Cartoon</option>
            <option value="pixel">Pixel Art</option>
            <option value="minimalist">Minimalist</option>
            <option value="fantasy">Fantasy</option>
            <option value="futuristic">Futuristic</option>
            <option value="casual">Casual Mobile</option>
          </select>
        </div>

        <div>
          <span className="field-label">Difficulty</span>
          <div className="segmented" role="group" aria-label="Difficulty">
            {(['easy', 'medium', 'hard'] as const).map((d) => (
              <button
                key={d}
                type="button"
                className={`segmented-btn${props.difficulty === d ? ' active' : ''}`}
                onClick={() => props.onDifficultyChange(d)}
              >
                {d.charAt(0).toUpperCase() + d.slice(1)}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="field-label">Language</span>
          <div className="segmented" role="group" aria-label="Language">
            <button
              type="button"
              className={`segmented-btn${props.languageMode === 'en' ? ' active' : ''}`}
              onClick={() => props.onLanguageModeChange('en')}
            >
              English
            </button>
            <button
              type="button"
              className={`segmented-btn${props.languageMode === 'hi' ? ' active' : ''}`}
              onClick={() => props.onLanguageModeChange('hi')}
            >
              Hindi
            </button>
            <button
              type="button"
              className={`segmented-btn${props.languageMode === 'both' ? ' active' : ''}`}
              onClick={() => props.onLanguageModeChange('both')}
            >
              Both
            </button>
          </div>
        </div>

        <div className="stack-gap" style={{ gap: 8 }}>
          <span className="field-label" style={{ marginBottom: 0 }}>
            Specialist Polish
          </span>
          <ToggleRow
            label="Music & Sound Effects"
            checked={props.audioEnabled}
            onChange={props.onAudioEnabledChange}
          />
          <ToggleRow
            label="Animations & Tweens"
            checked={props.animationEnabled}
            onChange={props.onAnimationEnabledChange}
          />
          <ToggleRow
            label="Themed Backdrops & UI Polish"
            checked={props.visualPolishEnabled}
            onChange={props.onVisualPolishEnabledChange}
          />
        </div>
      </div>
    </section>
  );
}

